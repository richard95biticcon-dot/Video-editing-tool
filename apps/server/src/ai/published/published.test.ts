/** Against the stand-ins, which publish what they take in the forms of the real services. */
import type { Estimate, ModelCheck, ModelFinding, ModelInfo, ProviderId } from '@cutroom/core';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MODELS } from '../catalog';
import { openLab, type Lab } from '../testing';
import { compare } from './compare';
import { rehearseAll } from './rehearse';
import type { Schema } from './schema';
import type { Known } from './services';

let lab: Lab;
beforeAll(async () => void (lab = await openLab()), 60_000);
afterAll(() => lab.close());

const paid = MODELS.filter((m) => m.provider !== 'local' && (m.run ?? m.listen));
const model = (id: string) => MODELS.find((m) => m.id === id)!;
const findingsFor = async (id: string, known: Known) => compare('fal.ai', model(id), await rehearseAll(model(id)), known);

describe('what the models would send', () => {
  it('is played through for every paid model, with every setting, and fits the rules of its service', async () => {
    const wrong: string[] = [];
    for (const m of paid) {
      const all = await rehearseAll(m);
      expect(all[0]?.choice, m.id).toBeUndefined();
      for (const param of m.params.filter((p) => p.type === 'select' || p.type === 'toggle')) expect(all.some((r) => r.choice?.key === param.key) || param.options?.length === 1, `${m.id} ${param.key}`).toBe(true);
      for (const { sending, choice } of all) {
        const { error } = lab.mock.takes(m.provider, sending.path, sending.body)!.safeParse(sending.body);
        if (error) wrong.push(`${m.id}, ${choice?.label ?? 'usual'}: ${error.issues[0]!.path.join('.')} ${error.issues[0]!.message}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it('changes one thing at a time and sends nothing', async () => {
    const before = lab.mock.seen.length;
    const all = await rehearseAll(model('fal/kling-v4-text-to-video'));
    expect(all.map((r) => r.choice?.label ?? 'usual')).toEqual(expect.arrayContaining(['usual', 'Shape: 1:1', 'Resolution: 4k', 'Length (seconds): 30', 'With 10 reference pictures']));
    expect(all.find((r) => r.choice?.label === 'Resolution: 4k')!.sending).toMatchObject({ path: '/kling/v4/text-to-video', type: 'application/json', body: { resolution: '4k' } });
    expect(all.find((r) => r.choice?.label === 'With 10 reference pictures')!.sending.path).toBe('/kling/v4/reference-to-video');
    expect(lab.mock.seen.length).toBe(before);
  });

  it('knows the fields of a form', async () => {
    const [usual, , ...others] = await rehearseAll(model('elevenlabs/scribe_v3'));
    expect(usual!.sending).toMatchObject({ path: '/v1/speech-to-text', type: 'multipart/form-data', body: { model_id: 'scribe_v3', file: '(file)', diarize: 'true' } });
    expect(others.at(-1)!.sending.body.keyterms).toHaveLength(100);
  });
});

describe('what is said about a difference', () => {
  const path = '/kling/v4/text-to-video';
  const takes = (properties: Record<string, Schema>, more: Schema = {}): Known => ({ sheets: new Map([[path, { root: {}, takes: { type: 'object', properties, ...more } }]]) });
  const all = { prompt: {}, duration: {}, aspect_ratio: {}, resolution: {} };
  const said = (found: ModelFinding[]) => found.map(({ level, when, text }) => [level, when.join(' + ') || 'always', text].join(' | '));

  it('names the choices with which it happens', async () => {
    const found = await findingsFor('fal/kling-v4-text-to-video', takes({ ...all, resolution: { enum: ['720p', '1080p'] }, aspect_ratio: { enum: ['9:16', '16:9'] }, duration: { type: 'number', maximum: 15 } }));
    expect(said(found)).toEqual([
      'refused | Shape: 1:1, 4:3, 3:4, 21:9 | fal.ai does not take "1:1", "4:3", "3:4", or "21:9" for "aspect_ratio". It takes 9:16, 16:9.',
      'refused | Length (seconds): 30 | fal.ai takes no more than 15 for "duration", and Cutroom sends 30.',
      'refused | Resolution: 4k | fal.ai does not take "4k" for "resolution". It takes 720p, 1080p.',
    ]);
    expect(found[2]!.where).toEqual({ path, field: 'resolution', sent: '"4k"', wanted: '720p, 1080p' });
  });

  it('says when it always happens, and whether the service refuses it or passes over it', async () => {
    const { resolution: _, ...rest } = all;
    expect(said(await findingsFor('fal/kling-v4-text-to-video', takes(rest)))).toEqual(['look | always | fal.ai does not know "resolution" and passes over it, so this does nothing.']);
    expect(said(await findingsFor('fal/kling-v4-text-to-video', takes(rest, { additionalProperties: false })))).toEqual(['refused | always | fal.ai does not know "resolution" and refuses a request that has it.']);
    expect(said(await findingsFor('fal/kling-v4-text-to-video', takes({ ...all, fps: { type: 'integer' } }, { required: ['fps'] })))).toEqual(['refused | always | fal.ai also wants "fps" (integer), and Cutroom does not send it.']);
    expect(said(await findingsFor('fal/kling-v4-text-to-video', takes({ ...all, duration: { type: 'string' } })))).toEqual([expect.stringMatching(/^refused \| always \| fal\.ai wants "duration" as string, and Cutroom sends 5, 3, or 30\.$/)]);
  });

  it('notices a model that is gone, on its way out, or hands out something else', async () => {
    expect(said(await findingsFor('fal/kling-v4-text-to-video', { sheets: new Map([[path, 'gone']]) }))).toEqual(['refused | always | fal.ai no longer offers this model.']);
    expect(said(await findingsFor('fal/kling-v4-text-to-video', { sheets: new Map([['/kling/v4/reference-to-video', 'gone']]) }))).toEqual(['refused | With a reference picture + With 10 reference pictures | fal.ai no longer offers the model that does this.']);
    expect(said(await findingsFor('fal/kling-v4-text-to-video', { sheets: new Map([[path, { root: {}, leaving: true }]]) }))).toEqual(['look | always | fal.ai calls this model outdated and may switch it off soon.']);
    expect(said(await findingsFor('fal/kling-v4-text-to-video', { sheets: new Map([[path, { root: {}, gives: { type: 'object', properties: { files: {} } } }]]) }))).toEqual(['refused | always | fal.ai hands out the result in a form that Cutroom cannot read, so you would pay and get nothing.']);
    expect(await findingsFor('fal/kling-v4-text-to-video', { sheets: new Map([[path, { root: {}, gives: { type: 'object', properties: { video: {}, seed: {} } } }]]) })).toEqual([]);
  });

  it('compares a price only where both count the same thing', async () => {
    const price = (usd: number, unit: string) => findingsFor('fal/kling-v4-text-to-video', { prices: new Map([[path, { usd, unit }]]) });
    const rate = model('fal/kling-v4-text-to-video').price!.usd;
    expect(await price(rate, 'second')).toEqual([]);
    expect(await price(rate * 5, 'compute unit')).toEqual([]);
    expect(said(await price(9, 'seconds'))).toEqual([expect.stringMatching(/^look \| always \| fal\.ai asks \$9 per second now, and Cutroom reckons with \$[\d.]+ to \$[\d.]+\.$/)]);
  });
});

describe('the comparison', () => {
  const check = (provider?: ProviderId) => lab.api<ModelCheck>('POST', '/ai/models/check', provider ? { provider } : {});
  const service = ({ services }: ModelCheck, id: ProviderId) => services.find((s) => s.id === id)!;
  const modelNow = async (id: string) => (await lab.api<ModelInfo[]>('GET', '/ai/models')).find((m) => m.id === id)!;
  /** The next answer about these models, changed. */
  const answered = async (change: (models: { endpoint_id: string; metadata: { status: string }; openapi: { components: { schemas: { Input: { properties: Record<string, Schema> } } } } }[]) => unknown) => {
    const firstTen = [...new Set((await Promise.all(MODELS.filter((m) => m.provider === 'fal').map(rehearseAll))).flat().map((r) => r.sending.path.slice(1)))].slice(0, 10);
    const answer = (await (await fetch(`${lab.mock.url}/fal/api/models?expand=openapi-3.0&${firstTen.map((id) => `endpoint_id=${id}`).join('&')}`)).json()) as { models: Parameters<typeof change>[0] };
    return lab.mock.fail(/^GET \/fal\/api\/models$/, { body: { models: change(answer.models) } });
  };

  it('goes through all services with keys and finds nothing to complain about', async () => {
    const { services } = await check();
    expect(services.map((s) => [s.id, s.depth, s.findings])).toEqual([['fal', 'whole', []], ['elevenlabs', 'whole', []], ['google', 'names', []], ['openai', 'names', []], ['heygen', 'nothing', []], ['hedra', 'whole', []]]);
    expect(services.reduce((sum, s) => sum + s.requests, 0)).toBeGreaterThan(700);
    expect(await lab.api('GET', '/ai/models/check')).toMatchObject({ services: services.map(({ id }) => ({ id })) });
    // The key is only used where it is needed.
    const asked = lab.mock.seen.filter((s) => s.what === 'GET /fal/api/models');
    expect(asked.length).toBeGreaterThan(3);
    expect(asked.every((s) => !s.headers.has('authorization'))).toBe(true);
  });

  it('no longer picks a model by itself that its service would refuse', async () => {
    const first = await modelNow('fal/kling-v4-text-to-video');
    expect(first.trouble).toBeUndefined();
    await answered((models) => models.filter((m) => m.endpoint_id !== 'kling/v4/text-to-video'));
    const heard = lab.said.length;
    const fal = service(await check('fal'), 'fal');
    expect(fal.findings.map((f) => [f.modelId, f.level, f.text])).toEqual([['fal/kling-v4-text-to-video', 'refused', 'fal.ai no longer offers this model.']]);
    expect((await modelNow('fal/kling-v4-text-to-video')).trouble).toBe('fal.ai no longer offers this model.');
    expect(lab.said.slice(heard).some((line) => line.includes('"type":"settings"'))).toBe(true);
    const quote = (fields: object) => lab.api<Estimate>('POST', '/ai/estimate', { projectId: lab.projectId, capability: 'text-to-video', prompt: 'A pan', ...fields });
    expect((await quote({})).model.id).not.toBe('fal/kling-v4-text-to-video');
    // Whoever wants it anyway can have it, and hears what stands in the way together with the price.
    const wanted = await quote({ modelId: 'fal/kling-v4-text-to-video' });
    expect(wanted.model.trouble).toBe('fal.ai no longer offers this model.');
    expect(wanted.explain).toMatch(/^fal\.ai no longer offers this model\. \S/);
    // The others were not asked again and keep their results.
    expect(service((await lab.api<ModelCheck>('GET', '/ai/models/check')), 'elevenlabs').depth).toBe('whole');
  });

  it('keeps the result over a restart, and drops it when Cutroom itself sends something else', async () => {
    await lab.restart();
    expect((await modelNow('fal/kling-v4-text-to-video')).trouble).toBe('fal.ai no longer offers this model.');
    const file = join(lab.dataDir, 'model-check.json');
    const saved = JSON.parse(readFileSync(file, 'utf8')) as { services: { id: string; of: string }[] };
    writeFileSync(file, JSON.stringify({ ...saved, services: saved.services.map((s) => (s.id === 'fal' ? { ...s, of: 'before the update' } : s)) }));
    await lab.crash();
    expect((await modelNow('fal/kling-v4-text-to-video')).trouble).toBeUndefined();
    expect((await lab.api<ModelCheck>('GET', '/ai/models/check')).services.map((s) => s.id)).toEqual(['elevenlabs', 'google', 'openai', 'heygen', 'hedra']);
  });

  it('asks one by one when one name spoils the question for all', async () => {
    const calm = lab.mock.fail(/^GET \/fal\/api\/models$/, { status: 404, body: { detail: 'Endpoint not found' } }, 2);
    const fal = service(await check('fal'), 'fal');
    calm();
    // The first group is refused, and then the first one alone.
    expect(fal.findings.filter((f) => f.level === 'refused')).toHaveLength(1);
    expect(fal.models).toBe(45);
  });

  it('says nothing about the models when the list as a whole cannot be read', async () => {
    const calm = lab.mock.fail(/^GET \/fal\/api\/models$/, { body: { data: [] } }, 50);
    const fal = service(await check('fal'), 'fal');
    calm();
    expect(fal).toMatchObject({ depth: 'nothing', findings: [], note: 'fal.ai lists none of the models that Cutroom uses. Most likely its list has a new form, so this says nothing about the models.' });
  });

  it('says what is in the way when a service does not answer', async () => {
    const calm = lab.mock.fail(/^GET \/elevenlabs\/openapi/, 'broken', 9);
    const { depth, note } = service(await check('elevenlabs'), 'elevenlabs');
    calm();
    expect(depth).toBe('nothing');
    expect(note).toMatch(/^ElevenLabs cannot be reached at the moment/);
  });

  it('refuses services that have no models', async () => {
    await expect(check('pexels')).rejects.toMatchObject({ code: 'not_found', message: 'This service has no models to compare.' });
    await expect(check('nobody' as ProviderId)).rejects.toMatchObject({ code: 'not_found' });
  });

  // Last, because a second one points everything to its own stand-ins.
  it('starts nothing, needs no key for two of the services, and says so of the others', async () => {
    const without = await openLab({ keys: [] });
    try {
      expect(await without.api('GET', '/ai/models/check')).toBeNull();
      const { services, at } = await without.api<ModelCheck>('POST', '/ai/models/check', {});
      expect(at).toBeGreaterThan(Date.now() - 60_000);
      expect(services.map((s) => [s.name, s.depth, s.models, s.findings.length, s.note])).toEqual([
        ['fal.ai', 'whole', 45, 0, undefined],
        ['ElevenLabs', 'whole', 9, 0, undefined],
        ['Google Gemini', 'nothing', 0, 0, 'It answers this only to somebody with a key.'],
        ['OpenAI', 'nothing', 0, 0, 'It answers this only to somebody with a key.'],
        ['HeyGen', 'nothing', 0, 0, 'It publishes nothing that could be compared.'],
        ['Hedra', 'nothing', 0, 0, 'It answers this only to somebody with a key.'],
      ]);
      expect(without.mock.seen.map((s) => s.what.split(' ')[0])).toEqual(expect.arrayContaining(['GET']));
      expect(without.mock.seen.every((s) => s.what.startsWith('GET '))).toBe(true);
    } finally {
      await without.close();
    }
  });
});
