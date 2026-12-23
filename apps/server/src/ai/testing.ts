/** Shared by the tests: the whole server without its front door, talking to a stand-in for every vendor. */
import type { Asset, Capability, GenerateRequest, GenerateResponse, Job, ProviderId, SpendEntry, SpendSummary } from '@cutroom/core';
import { Hono } from 'hono';
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createAi } from '.';
import type { CreateAi } from '../contracts';
import { toApiError, toServerError } from '../errors';
import { isFinished } from '../jobs';
import { createServices, type MediaServices } from '../services';
import { make, testConfig, until } from '../testing';
import { VENDORS } from './catalog';
import { startMock, type Mock, type MockOptions } from './mock';

/** One for every service. They end in letters that appear nowhere else, so a leak is easy to find. */
export const KEYS: Record<Exclude<ProviderId, 'local'>, string> = {
  anthropic: 'sk-ant-test-0001-QZXJ', fal: 'fal-test-0002:QZXJfalQZXJ', elevenlabs: 'sk_elevenlabs_0003_QZXJ', openai: 'sk-openai-0004-QZXJ', google: 'AIzaGoogle0005QZXJ', heygen: 'sk_heygen_0006_QZXJ', hedra: 'hedra0007:secretQZXJ', pexels: 'pexels0008QZXJpexelsQZXJ', pixabay: '0009-pixabayQZXJ',
};
export const SECRET = /QZXJ/;

/** Nothing on this computer may help the tests along, and nothing of it may be used up. */
export function clearEnvironment(): void {
  for (const name of Object.keys(process.env)) if (/^(ANTHROPIC|CUTROOM)_/.test(name) || VENDORS.some((v) => v.env.includes(name))) delete process.env[name];
}

type AiHalf = Awaited<ReturnType<CreateAi>>;

export interface Lab {
  mock: Mock;
  dataDir: string;
  projectId: string;
  services: MediaServices;
  ai: AiHalf;
  /** Everything the server has said: answers, events and logs. */
  said: string[];
  /** Calls a route. Throws the ApiError when the answer is one. */
  api<T>(method: string, path: string, body?: unknown, headers?: Record<string, string>): Promise<T>;
  request(method: string, path: string, body?: unknown, headers?: Record<string, string>): Promise<Response>;
  /** Puts a file into the library and waits until it can be used. */
  add(path: string, fields: Partial<Asset> & Pick<Asset, 'kind'>): Promise<Asset>;
  generate(request: Omit<GenerateRequest, 'projectId'>): Promise<GenerateResponse>;
  /** Waits for the end of a job, however it ends. */
  ended(jobId: string): Promise<Job>;
  asset(id: string): Promise<Asset>;
  ready(id: string): Promise<Asset>;
  spend(): Promise<SpendSummary & { entries: SpendEntry[] }>;
  /** Paid requests that reached a vendor. */
  sent(match: RegExp): number;
  /** Stops the server the orderly way and starts it again on the same folder. */
  restart(): Promise<void>;
  /** Starts it on what is on disk at this moment, as if the power had failed. */
  crash(): Promise<void>;
  /** Everything on disk, as text. */
  onDisk(except?: RegExp): string;
  close(): Promise<void>;
}

export async function openLab({ keys = Object.keys(KEYS) as (keyof typeof KEYS)[], ...options }: MockOptions & { keys?: (keyof typeof KEYS)[] } = {}): Promise<Lab> {
  clearEnvironment();
  const mock = await startMock(options);
  const folders: string[] = [];
  const newFolder = () => folders[folders.push(mkdtempSync(join(tmpdir(), 'cutroom-ai-'))) - 1]!;
  Object.assign(process.env, { CUTROOM_VENDORS_URL: mock.url, CUTROOM_ALLOW_HOSTS: mock.host, ANTHROPIC_CONFIG_DIR: join(newFolder(), 'no-sign-in') });

  let app = new Hono();
  const open = async () => {
    lab.services = await createServices(testConfig(lab.dataDir));
    lab.services.events.subscribe((event) => lab.said.push(JSON.stringify(event)));
    lab.ai = await createAi(lab.services);
    app = new Hono().route('/api', lab.ai.routes);
    app.onError((error, c) => {
      const known = toServerError(error);
      return c.json({ error: toApiError(known) }, known.status);
    });
    await lab.services.open();
  };

  const lab: Lab = {
    mock,
    dataDir: newFolder(),
    projectId: '',
    said: [],
    services: undefined as unknown as MediaServices,
    ai: undefined as unknown as AiHalf,
    request: async (method, path, body, headers) => app.request(`/api${path}`, { method, headers: { ...(body !== undefined && { 'content-type': 'application/json' }), ...headers }, ...(body !== undefined && { body: JSON.stringify(body) }) }),
    async api<T>(method: string, path: string, body?: unknown, headers?: Record<string, string>) {
      const response = await lab.request(method, path, body, headers);
      const text = await response.text();
      lab.said.push(text);
      const answer = JSON.parse(text) as { error?: unknown };
      if (!response.ok) throw answer.error;
      return answer as T;
    },
    async add(path, fields) {
      const { media } = lab.services;
      const { id } = await media.reserve(lab.projectId, { name: path.split('/').at(-1)!, ...fields });
      await media.fulfil(lab.projectId, id, { path });
      return lab.ready(id);
    },
    generate: (request) => lab.api('POST', '/ai/generate', { projectId: lab.projectId, ...request }),
    ended: async (jobId) => {
      await until(() => isFinished(lab.services.jobs.get(jobId)!.status), `the end of ${jobId}`, 90_000);
      return lab.services.jobs.get(jobId)!;
    },
    asset: (id) => lab.services.media.asset(lab.projectId, id),
    async ready(id) {
      return until(async () => {
        const asset = await lab.asset(id);
        if (asset.status === 'error') throw new Error(`${asset.name}: ${asset.error}`);
        return asset.status === 'ready' ? asset : null;
      }, `${id} to be ready`, 60_000);
    },
    spend: () => lab.api('GET', '/spend'),
    sent: (match) => mock.seen.filter((s) => match.test(s.what)).length,
    async restart() {
      await lab.services.close();
      await open();
    },
    async crash() {
      const before = lab.services;
      const copy = newFolder();
      cpSync(lab.dataDir, copy, { recursive: true });
      lab.dataDir = copy;
      await open();
      await before.close();
    },
    onDisk: (except) => readdirSync(lab.dataDir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && !except?.test(f.name)).map((f) => readFileSync(join(f.parentPath, f.name), 'latin1')).join('\n'),
    async close() {
      await lab.services.close();
      await mock.close();
      for (const folder of folders) rmSync(folder, { recursive: true, force: true });
    },
  };
  await open();
  for (const id of keys) await lab.api('PUT', `/settings/keys/${id}`, { key: KEYS[id] });
  lab.projectId = (await lab.services.projects.create({ name: 'Trial', kind: 'ad' })).project.id;
  return lab;
}

/** Small real files to put in. */
export const samples = {
  picture: (folder: string) => make(join(folder, 'pan.png'), '-f', 'lavfi', '-i', 'testsrc2=s=640x800:d=1', '-frames:v', '1'),
  clip: (folder: string, seconds = 4) => make(join(folder, 'cook.mp4'), '-f', 'lavfi', '-i', `testsrc2=s=1280x720:r=12:d=${seconds}`, '-f', 'lavfi', '-i', `sine=frequency=300:duration=${seconds}`, '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac'),
  sound: (folder: string, seconds = 4, name = 'voice.mp3') => make(join(folder, name), '-f', 'lavfi', '-i', `sine=frequency=300:duration=${seconds}`, '-ac', '1', '-b:a', '64k'),
  mask: (folder: string) => make(join(folder, 'mask.png'), '-f', 'lavfi', '-i', "color=black:s=320x400:d=1,format=gray,geq=lum='255*gt(X,160)'", '-frames:v', '1'),
};

/** Settings without which a model does not run. */
export const NEEDED: Record<string, Record<string, string | number | boolean>> = {
  'heygen/presenter': { avatarId: 'look_abigail_kitchen' }, 'heygen/speech': { voiceId: 'voice_mia' }, 'fal/bria-video-eraser-points': { points: '0.5,0.5; -0.1,0.1' },
};
export const PROMPTS: Partial<Record<Capability, string>> = {
  voiceover: 'Stop scrolling. This pan is half the weight, and it never sticks.', 'sound-effect': 'A short whoosh', music: 'Upbeat and warm', avatar: 'Hello, this is my pan.',
};
