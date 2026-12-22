import type { PreparedFile } from '../../contracts';
import { parse, vendorUrl, type VendorHttp } from '../http';
import { RANGE, SEED, aspect, flag, line, oneOf, resolution, seedOf, type Ask, type Made, type Model, type Task, type Vendor } from '../model';
import { form, json } from '../wire';

interface Output {
  status: 'IN_QUEUE' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED';
  progress?: number | null;
  outputs?: { url?: string | null }[];
  cost?: number | null;
  error?: unknown;
}

/** Only files uploaded here are accepted, with the address exactly as it was returned. */
async function upload(http: VendorHttp, { path, mime }: PreparedFile) {
  const { url } = parse<{ url: string }>(await http.call('/files', { method: 'POST', body: await form([['file', { path, type: mime }]]), timeoutMs: 1_800_000 }));
  return { source: 'url', url };
}

const make = (model: string, input: (task: Task) => Promise<object>, patch?: Made['patch']) => async (task: Task): Promise<Made> => {
  const { http } = task;
  const { id } = await task.once('job', async (send) => {
    const body = json({ input: await input(task) });
    // Free. It checks the input, so a mistake is found before anything is paid for.
    await http.call(`/models/${model}/estimate`, { method: 'POST', body });
    return { id: parse<{ job_id: string }>(await send(`/models/${model}`, { body, headers: { 'idempotency-key': task.requestKey }, replays: true, timeoutMs: 300_000 })).job_id };
  });
  const done = await task.poll(async () => {
    const { status, progress } = await http.get<Output>(`/jobs/${id}/status`);
    task.progress(progress ?? null, status === 'IN_QUEUE' ? 'Waiting in line at Hedra' : 'Hedra is working on it');
    return status === 'COMPLETED' || status === 'FAILED' ? http.get<Output>(`/jobs/${id}`) : null;
  });
  if (done.status === 'FAILED') throw http.failure(done.error);
  const url = done.outputs?.[0]?.url;
  if (!url) throw http.nothing('file');
  return { media: { url }, patch, ...(done.cost != null && { cost: { usd: done.cost, exact: true } }) };
};

const PICTURE = { maxBytes: 10e6 };

// ---------------------------------------------------------------------------------------------------------------------

const AVATAR_PRICE: Record<string, number> = { '540p': 0.025, '720p': 0.05, '1080p': 0.0625 };
const veoRate = ({ params }: Ask): number => (params.quality === 'fast' ? 0.143 : params.audio ? 0.393 : 0.196);
const VEO_SETTINGS = [
  oneOf('seconds', 'Length (seconds)', 8, [[4, '4'], [6, '6'], [8, '8']]),
  resolution('1080p', ['720p', '1080p']),
  oneOf('quality', 'Quality', 'standard', [['standard', 'Best'], ['fast', 'Fast, less than half the price']]),
  flag('audio', 'With sound', true),
  line('avoid', 'Keep out', '', 'What must not be in the picture.'),
  SEED,
];
const veo = async (task: Task) => {
  const { http, prompt, params, inputs } = task;
  const frame = async (asset: typeof inputs.image) => asset && upload(http, await task.picture(asset, { maxBytes: 20e6 }));
  const [start, end] = [await frame(inputs.image), await frame(inputs.endImage)];
  const images = await Promise.all(inputs.references.map(frame));
  return {
    prompt, aspect_ratio: params.aspect, resolution: params.resolution, duration_ms: Number(params.seconds) * 1000, generate_audio: params.audio, quality: params.quality,
    ...(params.avoid && { negative_prompt: params.avoid }), ...(start && { start_image: start }), ...(end && { end_image: end }), ...(images.length && { images }), ...seedOf(params),
  };
};
const VEO: Pick<Model, 'provider' | 'name' | 'tier' | 'isDefault' | 'needsPrompt' | 'params' | 'price' | 'rate' | 'run'> = {
  provider: 'hedra', name: 'Veo 3.1', tier: 'best', isDefault: true, needsPrompt: true, params: [aspect('9:16', ['9:16', '16:9']), ...VEO_SETTINGS],
  price: { unit: 'second', usd: 0.393, note: 'with sound; $0.196 without, $0.143 for fast' }, rate: veoRate, run: make('veo-31', veo),
};

export const hedra: Vendor = {
  id: 'hedra',
  name: 'Hedra',
  unlocks: 'Talking avatars from a photo, Google’s Veo 3.1 videos, and video cut-outs',
  keyUrl: 'https://www.hedra.com/develop',
  keyHint: 'key id:secret',
  dashboard: 'https://www.hedra.com/develop',
  env: ['HEDRA_API_KEY'],
  slots: 3,
  connect: (key) => ({ bases: [vendorUrl('hedra', 'https://api.hedra.com/v3')], headers: { authorization: `Bearer ${key}` } }),
  async test(http) {
    const { balance } = await http.get<{ balance: number }>('/balance');
    return `The key works. $${balance.toFixed(2)} left.`;
  },
  models: [
    {
      id: 'hedra/avatar', provider: 'hedra', capability: 'avatar', name: 'Hedra Avatar', tier: 'standard', isDefault: true, needsPrompt: false, inputs: { required: ['image', 'audio'], optional: [] },
      about: 'A photo speaks your voiceover. Also works with drawn characters and pets, and takes up to ten minutes in one go.',
      params: [aspect('9:16', ['9:16', '3:4', '1:1', '4:3', '16:9', '21:9']), resolution('1080p', ['540p', '720p', '1080p']), ...RANGE],
      price: { unit: 'second', usd: 0.0625, note: 'at 1080p; 720p costs $0.05' }, rate: ({ params }) => AVATAR_PRICE[String(params.resolution)]!, limits: { length: [0.5, 600] },
      run: make('hedra-avatar', async (task) => ({
        prompt: task.prompt || 'A person talks to the camera with natural gestures.', aspect_ratio: task.params.aspect, resolution: task.params.resolution,
        start_image: await upload(task.http, await task.picture(task.inputs.image!, PICTURE)), audio: await upload(task.http, await task.sound()),
      })),
    },
    { ...VEO, id: 'hedra/veo-3.1-text-to-video', capability: 'text-to-video', inputs: { required: [], optional: ['references'], maxReferences: 3 }, about: 'Google’s cinema-like model, strong at light, water and speech. Dear, and at most eight seconds.' },
    { ...VEO, id: 'hedra/veo-3.1-image-to-video', capability: 'image-to-video', inputs: { required: ['image'], optional: ['endImage'] }, about: 'Starts from your picture, with Google’s cinema-like light and movement. Dear, and at most eight seconds.' },
    {
      id: 'hedra/veed-video-cutout', provider: 'hedra', capability: 'remove-video-background', name: 'VEED Video Cut-out', tier: 'standard', isDefault: true, needsPrompt: false, inputs: { required: ['video'], optional: [] },
      about: 'Good for one person in front of a calm background, up to two minutes. Say so when the subject is not a person.',
      params: [...RANGE, flag('person', 'The subject is a person', true)], price: { unit: 'second', usd: 0.0225, note: 'at 30 frames per second' }, rate: ({ inputs }) => (0.0225 * (inputs.video?.fps || 30)) / 30, limits: { length: [0, 120] },
      run: make('veed-video-background-removal', async (task) => ({ source_video: await upload(task.http, await task.clip()), subject_is_person: task.params.person }), { hasAlpha: true }),
    },
    {
      id: 'hedra/topaz-transparent-upscaler', provider: 'hedra', capability: 'upscale-image', name: 'Topaz for cut-outs', tier: 'standard', needsPrompt: false, inputs: { required: ['image'], optional: [] },
      about: 'Enlarges pictures with a see-through background and keeps them see-through. The price is shown only in your Hedra account.',
      params: [], price: null, run: make('topaz-image-upscaler-transparency', async (task) => ({ source_image: await upload(task.http, await task.picture(task.inputs.image!, { maxSide: 8192, maxBytes: 30e6, type: 'png' })) }), { hasAlpha: true }),
    },
  ],
};
