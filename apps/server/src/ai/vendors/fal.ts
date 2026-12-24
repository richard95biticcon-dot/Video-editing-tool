import { beyond, clicksIn, withoutOrder, type Asset, type Click } from '@cutroom/core';
import { ServerError, type PreparedFile } from '../../contracts';
import { fromUs } from '../../ffmpeg';
import { parse, readProblem, vendorUrl, type VendorHttp } from '../http';
import { LANGUAGE, NOTHING, RANGE, SEED, amount, aspect, flag, languageName, languageOf, line, oneOf, resolution, seconds, seedOf, type Ask, type Made, type Model, type Part, type Task, type Vendor } from '../model';
import { ASPECTS, FRAME_SIDE, megapixels, pixels, shortSide, sizeFor } from '../sizes';
import { fileBody, json } from '../wire';
import { described } from '../work';
import { readScribe } from './elevenlabs';
import { clock, withoutDirections } from '../words';
import { GEMINI_VOICES, geminiScript } from './google';

type Fields = Record<string, unknown>;

// ---------------------------------------------------------------------------------------------------------------------
// The queue

const REST = () => vendorUrl('fal', 'https://rest.fal.ai', '/rest');
export const API = () => vendorUrl('fal', 'https://api.fal.ai/v1', '/api');

const SINGLE_UPLOAD = 90 * 1024 ** 2;
const PART = 10 * 1024 ** 2;

/** Puts a file where fal's models can fetch it, and returns its address. */
async function upload(http: VendorHttp, { path, mime, sizeBytes }: PreparedFile): Promise<string> {
  const single = sizeBytes <= SINGLE_UPLOAD;
  const { upload_url, file_url } = await http.post<{ upload_url: string; file_url: string }>(`${REST()}/storage/upload/${single ? 'initiate' : 'initiate-multipart'}?storage_type=fal-cdn-v3`, {
    content_type: mime,
    file_name: path.split(/[\\/]/).at(-1),
  });
  if (single) {
    await http.give(upload_url, await fileBody(path, mime));
    return file_url;
  }
  const inside = (part: string) => {
    const url = new URL(upload_url);
    url.pathname += `/${part}`;
    return url.href;
  };
  const parts: { partNumber: number; etag: string }[] = [];
  for (let at = 0; at < sizeBytes; at += PART) {
    const partNumber = parts.length + 1;
    const reply = await http.give(inside(String(partNumber)), await fileBody(path, mime, at, at + PART));
    const etag = reply.headers.get('etag') ?? parse<{ etag: string }>(reply).etag;
    parts.push({ partNumber, etag });
  }
  await http.give(inside('complete'), json({ parts }), {}, 'POST');
  return file_url;
}

interface Ticket {
  status_url: string;
  response_url: string;
  cancel_url: string;
}

/**
 * Runs one endpoint. fal has only three states, and a job that failed or was cancelled is "COMPLETED" too, so `error` is
 * what counts. The addresses come from fal, because the ones for following a job differ from the one that started it.
 */
async function run<T>(task: Task, endpoint: string, input: () => Promise<Fields> | Fields): Promise<T> {
  const { http } = task;
  const ticket = await task.once('job', async (send): Promise<Ticket> => {
    task.progress(null, 'Sending it to fal.ai');
    const { status_url, response_url, cancel_url } = parse<Ticket>(await send(`/${endpoint}`, { body: json(await input()) }));
    return { status_url, response_url, cancel_url };
  });
  // 200 means it was still waiting and will never run. Anything else may be charged.
  task.onStop(async (calm) => (await calm.call(ticket.cancel_url, { method: 'PUT' })).status === 200);
  return task.poll(async () => {
    const now = await http.get<{ status: string; queue_position?: number; error?: string; error_type?: string }>(ticket.status_url);
    if (now.status !== 'COMPLETED') {
      const ahead = now.queue_position ?? 0;
      task.progress(null, now.status !== 'IN_QUEUE' ? 'fal.ai is working on it' : ahead ? `Waiting at fal.ai, ${ahead} ahead` : 'Next in line at fal.ai');
      return null;
    }
    if (now.error || now.error_type) {
      // The full reason is where the result would have been.
      const reason = await http.look(ticket.response_url).then(parse<unknown>).catch(() => null);
      throw http.failure(reason && readProblem(reason).text ? reason : { message: now.error, code: now.error_type });
    }
    const result = await http.get<T & { detail?: unknown }>(ticket.response_url);
    return result.detail === 'Request is still in progress' ? null : result;
  });
}

interface File {
  url: string;
}
interface Result {
  video?: File | File[];
  image?: File;
  images?: File[];
  audio?: File | File[];
  has_nsfw_concepts?: boolean[];
}

const fileOf = (http: VendorHttp, { video, image, images, audio, has_nsfw_concepts: flagged }: Result): string => {
  if (flagged?.[0]) throw http.nothing('usable picture', 'Its content filter blacked it out.');
  const url = [video, image, images, audio].flat().find((file) => file?.url)?.url;
  if (!url) throw http.nothing('file');
  return url;
};

/** For endpoints that return one file. */
const make =
  (endpoint: string | ((task: Task) => string), input: (task: Task) => Promise<Fields> | Fields, patch?: (task: Task) => Made['patch']) =>
  async (task: Task): Promise<Made> => {
    const result = await run<Result>(task, typeof endpoint === 'string' ? endpoint : endpoint(task), () => input(task));
    return { media: { url: fileOf(task.http, result) }, patch: patch?.(task) };
  };

// ---------------------------------------------------------------------------------------------------------------------
// What goes in

const SAFE = { enable_safety_checker: true };
const picture = async (task: Task, asset: Asset, options?: Parameters<Task['picture']>[1]) => upload(task.http, await task.picture(asset, options));
const pictures = (task: Task, assets: Asset[]) => Promise.all(assets.map((asset) => picture(task, asset)));
const clip = async (task: Task, maxSide?: number) => upload(task.http, await task.clip({ maxSide }));
const sound = async (task: Task) => upload(task.http, await task.sound());

/** Models that keep a product recognisable want the pictures to be named in the text. */
const naming = (prompt: string, count: number, name: (n: number) => string): string => {
  const names = Array.from({ length: count }, (_, i) => name(i + 1));
  return names.some((n) => prompt.includes(n)) ? prompt : `${prompt}\nKeep what is shown in ${names.join(', ')} exactly as it looks there.`;
};

function needsShape({ inputs }: Ask): void {
  for (const asset of [inputs.image, inputs.endImage]) {
    if (!asset?.width || !asset.height) continue;
    const ratio = asset.width / asset.height;
    if (Math.min(asset.width, asset.height) < 300) throw new ServerError('invalid', `“${asset.name}” is too small: this model needs at least 300 pixels on each side.`, 'Pick a larger picture, or upscale this one first.', 422);
    if (ratio < 0.4 || ratio > 2.5) throw new ServerError('invalid', `“${asset.name}” is too long and narrow for this model.`, 'Crop it so that one side is at most 2.5 times the other.', 422);
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Video

const rates = (table: Record<string, number>, key = 'resolution') => ({ params }: Ask): number => table[String(params[key])]!;
const VIDEO_ASPECTS = ['9:16', '1:1', '16:9', '4:3', '3:4', '21:9'];
const FRAMES: Model['inputs'] = { required: ['image'], optional: ['endImage'] };

const kling = rates({ '720p': 0.157, '1080p': 0.235, '4k': 0.549 });
const klingEdit = rates({ '720p': 0.094, '1080p': 0.141 });
const h3 = rates({ '480P': 0.05, '768P': 0.08, '1080P': 0.16 });
const h3Turbo = rates({ '480P': 0.025, '768P': 0.04, '1080P': 0.08 });
const wan = rates({ '480p': 0.05, '720p': 0.1, '1080p': 0.2 });

const firstAndLast = async (task: Task, first: string) => ({
  [first]: await picture(task, task.inputs.image!),
  ...(task.inputs.endImage && { end_image_url: await picture(task, task.inputs.endImage) }),
});

const minimax = ({ prompt, params }: Task) => ({ prompt, prompt_expansion_mode: 'balanced', duration: params.seconds, resolution: params.resolution, sync_mode: false, ...SAFE, ...seedOf(params) });
const H3_SIZES = resolution('768P', ['480P', '768P', '1080P']);
const WAN_SETTINGS = [seconds(5, 2, 30), resolution('720p', ['480p', '720p', '1080p']), flag('audio', 'With sound', true), SEED];
const wanFields = ({ prompt, params }: Task) => ({ prompt, duration: params.seconds, resolution: params.resolution, audio: params.audio, enable_prompt_expansion: true, ...SAFE, ...seedOf(params) });

const FILM: Model['inputs'] = { required: ['video'], optional: [] };
const KLING_SETTINGS = [...RANGE, resolution('1080p', ['720p', '1080p'])];
const KLING_EDIT = {
  provider: 'fal', name: 'Kling 4 Edit', tier: 'best', isDefault: true, needsPrompt: true, inputs: FILM,
  price: { unit: 'second', usd: 0.141, note: 'at 1080p, for every second in and out' }, rate: klingEdit, units: ({ length }) => 2 * length, limits: { length: [3, 30] },
  check({ inputs: { video } }) {
    if (video && Math.min(video.width, video.height) < 700) throw new ServerError('invalid', `“${video.name}” is too small: this model needs at least 700 pixels on each side.`, 'Upscale the video first.', 422);
  },
} satisfies Partial<Model>;
const klingChange = (words: (task: Task) => string) =>
  make('kling/v4/video-to-video/edit', async (task) => ({ prompt: words(task), video_url: await clip(task), resolution: task.params.resolution, keep_audio: task.params.keepAudio ?? true }));

const SOFTER = 'What was filmed becomes smaller when it is painted around. 1080p keeps it sharp, 720p costs less.';
const rateOf = ({ inputs }: Ask): number => inputs.video?.fps || 30;
const picturesIn = (ask: Ask): number => Math.ceil(ask.length * rateOf(ask) - 0.01);
/** The last picture may reach into another second. */
const begunSeconds = (ask: Ask): number => Math.ceil(picturesIn(ask) / rateOf(ask) - 0.001);

/** With the shape it has already nothing would be painted, and it would cost all the same. */
const otherShape = ({ inputs: { video }, params: { aspect: shape } }: Ask): void => {
  const [width = 0, height = 0] = String(shape).split(':').map(Number);
  if (video && !beyond(video, { width, height })) throw new ServerError('invalid', `“${video.name}” is ${shape} already, so there is nothing to paint around it.`, 'Choose another shape.', 422);
};

/** Nobody says what becomes of the sound there. So the picture goes alone, which also keeps the sound from making it longer, and its own sound is put back under the result. */
const reframed = (endpoint: string, fields: (task: Task) => Fields) => async (task: Task): Promise<Made> => {
  const { path } = await task.clip({ fine: true });
  const result = await run<Result>(task, endpoint, async () => {
    const silent = task.temp('mp4');
    await task.ffmpeg.run([...fromUs(path), '-an', '-c', 'copy', '-movflags', '+faststart', silent], { signal: task.signal });
    return { video_url: await upload(task.http, await described(task.ffmpeg, silent, 'video/mp4')), ...fields(task) };
  });
  return { media: { url: fileOf(task.http, result), soundOf: path } };
};

const BRIA_ERASER = { provider: 'fal', capability: 'erase-from-video', tier: 'best', inputs: FILM, price: { unit: 'second', usd: 0.14 }, limits: { length: [0, 4.95] } } satisfies Partial<Model>;
/** Longer films are refused or cut to five seconds. One that has five to the hair counts as longer, and then the cut takes nothing away. */
const erasing = async (task: Task, film?: PreparedFile) => ({ video_url: await upload(task.http, film ?? (await task.clip())), preserve_audio: true, auto_trim: task.length > 4.9, output_container_and_codec: 'mp4_h264' });
/** Words in the shape that the service reads, which is text and not JSON. */
const keypoint = ({ x, y, meant }: Click, { width, height }: PreparedFile): string => {
  const on = (at: number, size: number) => Math.min(size - 1, Math.max(0, Math.round(at * size)));
  return `{'x': ${on(x, width)}, 'y': ${on(y, height)}, 'type': '${meant ? 'positive' : 'negative'}'}`;
};

const VIDEO: Model[] = [
  {
    id: 'fal/kling-v4-text-to-video', provider: 'fal', capability: 'text-to-video', name: 'Kling 4', tier: 'best', isDefault: true, needsPrompt: true,
    inputs: { required: [], optional: ['references'], maxReferences: 10 },
    about: 'The best all-rounder for ads: believable motion, people and camera moves, always with sound. Add product photos as references and it keeps the product recognisable. Takes about four minutes for ten seconds.',
    params: [aspect('9:16', VIDEO_ASPECTS), seconds(5, 3, 30), resolution('1080p', ['720p', '1080p', '4k'])],
    price: { unit: 'second', usd: 0.235, note: 'at 1080p; 720p costs $0.157, 4K $0.549' }, rate: kling,
    run: make(
      ({ inputs }) => (inputs.references.length ? 'kling/v4/reference-to-video' : 'kling/v4/text-to-video'),
      async (task) => {
        const { prompt, params, inputs } = task;
        const images = await pictures(task, inputs.references);
        return { prompt: images.length ? naming(prompt, images.length, (n) => `@Image${n}`) : prompt, ...(images.length && { image_urls: images }), duration: params.seconds, resolution: params.resolution, aspect_ratio: params.aspect };
      },
    ),
  },
  {
    id: 'fal/h3-max-turbo-text-to-video', provider: 'fal', capability: 'text-to-video', name: 'MiniMax H3 Max Turbo', tier: 'fast', isDefault: true, needsPrompt: true, inputs: NOTHING,
    about: 'Very cheap and done in seconds, with sound. For trying many hooks before making the best ones with Kling. Fine detail and hands are weaker.',
    params: [aspect('9:16', VIDEO_ASPECTS), seconds(5, 5, 15), H3_SIZES, SEED],
    price: { unit: 'second', usd: 0.04, note: 'at 768P; 1080P costs $0.08' }, rate: h3Turbo,
    run: make('minimax/h3-max-turbo/text-to-video', (task) => ({ ...minimax(task), aspect_ratio: task.params.aspect })),
  },
  {
    id: 'fal/h3-max-text-to-video', provider: 'fal', capability: 'text-to-video', name: 'MiniMax H3 Max', tier: 'standard', needsPrompt: true,
    inputs: { required: [], optional: ['references'], maxReferences: 12 },
    about: 'A good step up from Turbo at a third of Kling’s price, with sound. Takes up to 12 product photos as references.',
    params: [aspect('9:16', VIDEO_ASPECTS), seconds(5, 5, 15), H3_SIZES, SEED],
    price: { unit: 'second', usd: 0.08, note: 'at 768P; 1080P costs $0.16' }, rate: h3,
    run: make(
      ({ inputs }) => (inputs.references.length ? 'minimax/h3-max/reference-to-video' : 'minimax/h3-max/text-to-video'),
      async (task) => {
        const images = await pictures(task, task.inputs.references);
        const prompt = images.length ? naming(task.prompt, images.length, (n) => `Image ${n}`) : task.prompt;
        return { ...minimax(task), prompt, aspect_ratio: task.params.aspect, ...(images.length && { reference_image_urls: images }) };
      },
    ),
  },
  {
    id: 'fal/wan-3-text-to-video', provider: 'fal', capability: 'text-to-video', name: 'Wan 3', tier: 'standard', needsPrompt: true, inputs: NOTHING,
    about: 'Clips of up to 30 seconds in one go, and the sound can be left out. Calm scenes and landscapes work better than fast action.',
    params: [aspect('9:16', ['9:16', '1:1', '16:9', '4:3', '3:4']), ...WAN_SETTINGS],
    price: { unit: 'second', usd: 0.1, note: 'at 720p; 1080p costs $0.20' }, rate: wan,
    run: make('alibaba/wan-3.0/text-to-video', (task) => ({ ...wanFields(task), aspect_ratio: task.params.aspect })),
  },
  {
    id: 'fal/kling-v4-image-to-video', provider: 'fal', capability: 'image-to-video', name: 'Kling 4', tier: 'best', isDefault: true, needsPrompt: false, inputs: FRAMES,
    about: 'Brings a packshot or a photo to life with the most natural motion, always with sound. Give it an end picture as well and it moves from one to the other. Takes about four minutes for ten seconds.',
    params: [seconds(5, 3, 30), resolution('1080p', ['720p', '1080p', '4k'])],
    price: { unit: 'second', usd: 0.235, note: 'at 1080p; 720p costs $0.157, 4K $0.549' }, rate: kling, check: needsShape,
    run: make('kling/v4/image-to-video', async (task) => ({ ...(await firstAndLast(task, 'start_image_url')), ...(task.prompt && { prompt: task.prompt }), duration: task.params.seconds, resolution: task.params.resolution })),
  },
  {
    id: 'fal/h3-max-turbo-image-to-video', provider: 'fal', capability: 'image-to-video', name: 'MiniMax H3 Max Turbo', tier: 'fast', isDefault: true, needsPrompt: true, inputs: FRAMES,
    about: 'Very cheap and done in seconds, with sound. For testing which movement works before making it with Kling. Small print on labels may wobble.',
    params: [seconds(5, 5, 15), H3_SIZES, SEED],
    price: { unit: 'second', usd: 0.04, note: 'at 768P; 1080P costs $0.08' }, rate: h3Turbo,
    run: make('minimax/h3-max-turbo/image-to-video', async (task) => ({ ...minimax(task), ...(await firstAndLast(task, 'image_url')) })),
  },
  {
    id: 'fal/wan-3-image-to-video', provider: 'fal', capability: 'image-to-video', name: 'Wan 3', tier: 'standard', needsPrompt: false, inputs: FRAMES,
    about: 'Up to 30 seconds from one picture, and the sound can be left out. Good for slow, calm movement.',
    params: WAN_SETTINGS, price: { unit: 'second', usd: 0.1, note: 'at 720p; 1080p costs $0.20' }, rate: wan,
    run: make('alibaba/wan-3.0/image-to-video', async (task) => ({ ...wanFields(task), aspect_ratio: 'adaptive', ...(await firstAndLast(task, 'start_image_url')) })),
  },
  {
    ...KLING_EDIT, id: 'fal/kling-v4-edit', capability: 'edit-video',
    about: 'Changes something in real footage from a sentence: another background, other clothes, an object removed. The rest stays, and so does the sound. Counts the seconds going in as well as coming out, so cut the clip short first.',
    params: [...KLING_SETTINGS, flag('keepAudio', 'Keep the original sound', true)],
    run: klingChange(({ prompt }) => (prompt.includes('@Video1') ? prompt : `In @Video1: ${prompt}`)),
  },
  {
    id: 'fal/ray-3.2-reframe', provider: 'fal', capability: 'outpaint-video', name: 'Luma Ray 3.2 Reframe', tier: 'best', isDefault: true, needsPrompt: true, inputs: FILM,
    about: 'Paints more of the scene around a video and leaves what was filmed as it is. Say what belongs there: more floor, a wall, open sky. Takes up to 10 seconds and counts every second that has begun. The sound stays.',
    params: [...RANGE, aspect('9:16', VIDEO_ASPECTS), resolution('720p', ['540p', '720p', '1080p'], SOFTER)],
    price: { unit: 'second', usd: 0.12, note: 'at 720p, for every second begun; 1080p costs $0.36' }, rate: rates({ '540p': 0.06, '720p': 0.12, '1080p': 0.36 }), units: begunSeconds, limits: { length: [0, 9.95] },
    check: otherShape,
    run: reframed('luma/agent/ray/v3.2/reframe', ({ prompt, params }) => ({ prompt, aspect_ratio: params.aspect, resolution: params.resolution })),
  },
  {
    id: 'fal/ltx-2.3-reframe', provider: 'fal', capability: 'outpaint-video', name: 'LTX 2.3 Reframe', tier: 'standard', needsPrompt: false, inputs: FILM,
    about: 'Carries on what it sees at the edges, without words from you. Can also make 4:5 for the feed, and takes up to a minute. The sound stays.',
    params: [...RANGE, aspect('9:16', ['9:16', '4:5', '1:1', '5:4', '16:9']), resolution('720p', ['720p', '1080p'], SOFTER)],
    price: { unit: 'second', usd: 0.1, note: 'at 720p; 1080p costs $0.20' }, rate: rates({ '720p': 0.1, '1080p': 0.2 }), limits: { length: [0, 59.95] },
    check(ask) {
      otherShape(ask);
      if (picturesIn(ask) > 1800) throw new ServerError('invalid', `This model takes at most 1,800 single pictures, and these are ${picturesIn(ask).toLocaleString('en-US')}.`, `At ${Math.round(rateOf(ask))} pictures a second that is ${Math.floor(1800 / rateOf(ask))} seconds. Set a start and an end, or split the clip.`, 422);
    },
    run: reframed('fal-ai/ltx-2.3/reframe', ({ params }) => ({ aspect_ratio: params.aspect, resolution: params.resolution })),
  },
  {
    ...BRIA_ERASER, id: 'fal/bria-video-eraser', name: 'Bria Eraser', isDefault: true, needsPrompt: true,
    about: 'Takes one thing out of a video and fills the place with what is behind it. Name it in a word or two: “cup”, “logo”. Everything else stays as filmed, and so does the sound. Takes up to 5 seconds. Fine detail can come back a little softer.',
    params: RANGE,
    run: make('bria/bria_video_eraser/erase/prompt', async (task) => ({ prompt: withoutOrder(task.prompt).replace(/^(the|an?|my|this|that)\s+/i, ''), ...(await erasing(task)) })),
  },
  {
    ...BRIA_ERASER, id: 'fal/bria-video-eraser-points', name: 'Bria Eraser, by a click', needsPrompt: false,
    about: 'The same with a click on the thing in the first picture. For one of several that look alike, and for what is hard to name. Takes up to 5 seconds.',
    params: [...RANGE, line('points', 'Where', '', 'Places in the first picture, as fractions from its top left: “0.5,0.4; 0.52,0.6”. A minus in front means that this stays.')],
    check({ params }) {
      if (!clicksIn(String(params.points)).some(({ meant }) => meant)) throw new ServerError('invalid', 'Nothing is marked yet.', 'Click on the thing that should go.', 422);
    },
    run: make('bria/bria_video_eraser/erase/keypoints', async (task) => {
      // Larger ones are made smaller there, and nobody says whether the places are moved along.
      const film = await task.clip({ maxSide: 1280 });
      return { keypoints: clicksIn(String(task.params.points)).map((click) => keypoint(click, film)), ...(await erasing(task, film)) };
    }),
  },
  {
    ...KLING_EDIT, id: 'fal/kling-v4-erase', capability: 'erase-from-video',
    about: 'For everything longer than 5 seconds, up to 30. It draws the whole picture anew, so look closely at faces and labels afterwards. Counts the seconds going in as well as coming out. The sound stays.',
    params: KLING_SETTINGS,
    run: klingChange(({ prompt }) => `In @Video1: Remove ${withoutOrder(prompt)}. Fill the place with what is behind it, and change nothing else.`),
  },
  {
    id: 'fal/bytedance-video-upscaler', provider: 'fal', capability: 'upscale-video', name: 'ByteDance Upscaler', tier: 'standard', isDefault: true, needsPrompt: false, inputs: { required: ['video'], optional: [] },
    about: 'Makes phone footage and AI clips sharp at a very low price. The right first choice for most ads.',
    params: [...RANGE, resolution('1080p', ['1080p', '2k', '4k']), oneOf('footage', 'Footage', 'ugc', [['ugc', 'Filmed with a phone'], ['aigc', 'Made with AI'], ['general', 'Anything else']])],
    price: { unit: 'second', usd: 0.0072, note: 'at 1080p; twice as much above 30 frames per second' },
    rate: (ask) => rates({ '1080p': 0.0072, '2k': 0.0144, '4k': 0.0288 })(ask) * ((ask.inputs.video?.fps ?? 30) > 31 ? 2 : 1),
    run: make('fal-ai/bytedance-upscaler/upscale/video', async (task) => ({
      video_url: await clip(task), target_resolution: task.params.resolution, target_fps: task.inputs.video!.fps || 30, enhancement_tier: 'standard', enhancement_preset: task.params.footage, fidelity: 'high', bit_depth: 8,
    })),
  },
  {
    id: 'fal/topaz-video-upscaler', provider: 'fal', capability: 'upscale-video', name: 'Topaz Video', tier: 'best', needsPrompt: false, inputs: { required: ['video'], optional: [] },
    about: 'The professional choice for real footage that has to look its best on a large screen. Slower, and about three times the price.',
    params: [...RANGE, oneOf('factor', 'Enlarge', 2, [[2, 'Twice'], [4, 'Four times']])],
    price: { unit: 'second', usd: 0.02, note: 'up to 1080p at 30 frames per second; 4K costs $0.06' },
    rate({ inputs, params }) {
      const side = Math.min(inputs.video!.width, inputs.video!.height) * Number(params.factor);
      return (side <= 720 ? 0.01 : side <= 1080 ? 0.02 : 0.06) * Math.max(1, (inputs.video!.fps || 30) / 30);
    },
    run: make('topaz/upscale/video/precision', async (task) => ({ video_url: await clip(task), model: 'Proteus', upscale_factor: task.params.factor, H264_output: true, ...SAFE })),
  },
  {
    id: 'fal/bria-video-cutout', provider: 'fal', capability: 'remove-video-background', name: 'Bria Video Cut-out', tier: 'best', isDefault: true, needsPrompt: false, inputs: { required: ['video'], optional: [] },
    about: 'Cuts out people, products and animals with clean edges, no green screen needed. Keeps the sound.',
    params: RANGE, price: { unit: 'second', usd: 0.05 },
    run: make('bria/video/background-removal/v3', async (task) => ({ video_url: await clip(task), background_color: 'Transparent', output_container_and_codec: 'webm_vp9', preserve_audio: true, auto_zoom: false }), () => ({ hasAlpha: true })),
  },
  {
    id: 'fal/veed-video-cutout', provider: 'fal', capability: 'remove-video-background', name: 'VEED Video Cut-out', tier: 'fast', needsPrompt: false, inputs: { required: ['video'], optional: [] },
    about: 'A quarter of the price. Good for one person in front of a calm background. Say so when the subject is not a person.',
    params: [...RANGE, flag('person', 'The subject is a person', true)],
    price: { unit: 'second', usd: 0.012, note: 'at 30 frames per second' }, rate: ({ inputs }) => (0.012 * (inputs.video?.fps || 30)) / 30,
    run: make('veed/video-background-removal/fast', async (task) => ({ video_url: await clip(task), output_codec: 'vp9', refine_foreground_edges: true, subject_is_person: task.params.person }), () => ({ hasAlpha: true })),
  },
];

// ---------------------------------------------------------------------------------------------------------------------
// People

const VOICE_AND_VIDEO: Model['inputs'] = { required: ['video', 'audio'], optional: [] };
const VOICE_AND_FACE: Model['inputs'] = { required: ['image', 'audio'], optional: [] };
const avatar6 = (turbo: boolean) =>
  make(`heygen/avatar-6${turbo ? '/turbo' : ''}/image-to-video`, async (task) => ({
    image_url: await picture(task, task.inputs.image!), audio_url: await sound(task), resolution: task.params.resolution, motion_expressiveness: task.params.calm ? 'less' : 'default', ...(task.prompt && { motion_prompt: task.prompt }), ...SAFE,
  }));
const AVATAR_SETTINGS = [...RANGE, resolution('1080p', ['1080p', '2k']), flag('calm', 'Calmer gestures', false)];

const PEOPLE: Model[] = [
  {
    id: 'fal/heygen-lipsync', provider: 'fal', capability: 'lipsync', name: 'HeyGen Lipsync', tier: 'standard', isDefault: true, needsPrompt: false, inputs: VOICE_AND_VIDEO,
    about: 'Makes someone in your footage say a new line. Precise looks better in close-ups, Fast is half the price. The clip keeps its length.',
    params: [...RANGE, oneOf('quality', 'Quality', 'precision', [['precision', 'Precise'], ['speed', 'Fast']])],
    price: { unit: 'second', usd: 0.1, note: 'precise; fast costs $0.05' }, rate: rates({ precision: 0.1, speed: 0.05 }, 'quality'),
    run: make(({ params }) => `fal-ai/heygen/v3/lipsync/${params.quality}`, async (task) => ({ video_url: await clip(task), audio_url: await sound(task), enable_dynamic_duration: false, enable_caption: false, disable_music_track: false, enable_speech_enhancement: false })),
  },
  {
    id: 'fal/sync-lipsync-v3', provider: 'fal', capability: 'lipsync', name: 'Sync Lipsync 3', tier: 'best', needsPrompt: false, inputs: VOICE_AND_VIDEO,
    about: 'Copes best with difficult shots: hands in front of the mouth, turned heads, beards. The clip ends where the shorter of video and voice ends.',
    params: RANGE, price: { unit: 'second', usd: 0.1333 },
    run: make('fal-ai/sync-lipsync/v3', async (task) => ({ video_url: await clip(task), audio_url: await sound(task), sync_mode: 'cut_off', ...SAFE })),
  },
  {
    id: 'fal/avatar-6', provider: 'fal', capability: 'avatar', name: 'HeyGen Avatar 6', tier: 'best', isDefault: true, needsPrompt: false, inputs: VOICE_AND_FACE,
    about: 'A photo of a person speaks your voiceover, with natural gestures. Describe how they should act, for example “leans in, raises an eyebrow”. The voice sets the length.',
    params: AVATAR_SETTINGS, price: { unit: 'second', usd: 0.1, note: 'at 1080p' }, rate: rates({ '1080p': 0.1, '2k': 0.145 }), run: avatar6(false),
  },
  {
    id: 'fal/avatar-6-turbo', provider: 'fal', capability: 'avatar', name: 'HeyGen Avatar 6 Turbo', tier: 'fast', needsPrompt: false, inputs: VOICE_AND_FACE,
    about: 'Half the price of Avatar 6. Good for testing several scripts with the same person.',
    params: AVATAR_SETTINGS, price: { unit: 'second', usd: 0.05, note: 'at 1080p' }, rate: rates({ '1080p': 0.05, '2k': 0.0875 }), run: avatar6(true),
  },
];

// ---------------------------------------------------------------------------------------------------------------------
// Pictures

const FRAME_SIZE = resolution('1K', ['1K', '2K'], '1K is sharp in a full HD video. 2K leaves room to zoom in.');
const BACKGROUND = oneOf('background', 'Background', 'opaque', [['opaque', 'Normal'], ['transparent', 'See-through'], ['auto', 'Let it decide']]);
const seeThrough = ({ params }: Task): Made['patch'] => (params.background === 'transparent' ? { hasAlpha: true } : undefined);
const PNG = { num_images: 1, output_format: 'png', sync_mode: false };

const GPT_QUALITY = { low: 0.025, medium: 0.043, high: 0.053, xhigh: 0.094, max: 0.211 };
const gptSize = ({ params }: Ask) => sizeFor(String(params.aspect), 16, shortSide(FRAME_SIDE[String(params.resolution)]!));
const gptRate = (ask: Ask) => (GPT_QUALITY[ask.params.quality as keyof typeof GPT_QUALITY] * megapixels(gptSize(ask))) / 1.048576;
const GPT_SETTINGS = [aspect('9:16', ASPECTS), FRAME_SIZE, oneOf('quality', 'Quality', 'high', Object.keys(GPT_QUALITY), 'Drives the price. Low is fine for trying ideas.'), BACKGROUND];
const gpt = (task: Task) => ({ prompt: task.prompt, image_size: gptSize(task), quality: task.params.quality, reasoning_effort: 'medium', background: task.params.background, ...PNG, ...SAFE });

const SEEDREAM_PIXELS: Record<string, number> = { '1K': 1536 * 1536, '2K': 2048 * 2048, '4K': 8_294_400 };
const IDEOGRAM_PIXELS = 2048 * 2048;
const zSize = ({ params }: Ask) => sizeFor(String(params.aspect), 16, shortSide(FRAME_SIDE['1K']!));

const PICTURES: Model[] = [
  {
    id: 'fal/gpt-image-2.6', provider: 'fal', capability: 'text-to-image', name: 'GPT Image 2.6 Sunburst', tier: 'best', isDefault: true, needsPrompt: true, inputs: NOTHING,
    about: 'Follows long descriptions closely and spells text in the picture correctly. Can leave the background see-through.',
    params: GPT_SETTINGS, price: { unit: 'image', usd: 0.053, note: 'at high quality, 1024 × 1024' }, rate: gptRate, run: make('openai/gpt-image-2.6/sunburst/text-to-image', gpt, seeThrough),
  },
  {
    id: 'fal/ideogram-4.6', provider: 'fal', capability: 'text-to-image', name: 'Ideogram 4.6', tier: 'standard', needsPrompt: true, inputs: NOTHING,
    about: 'The one for posters, price tags and headlines: letters come out clean. Put the exact words in quotation marks.',
    params: [aspect('9:16', ASPECTS), oneOf('quality', 'Quality', 'medium', ['low', 'medium', 'high']), SEED],
    price: { unit: 'image', usd: 0.06, note: 'at medium quality' }, rate: rates({ low: 0.03, medium: 0.06, high: 0.1 }, 'quality'),
    run: make('ideogram/v4.6', ({ prompt, params }) => ({ prompt, image_size: sizeFor(String(params.aspect), 32, pixels(IDEOGRAM_PIXELS)), quality: params.quality, background: 'opaque', enable_prompt_expansion: false, num_images: 1, sync_mode: false, ...SAFE, ...seedOf(params) })),
  },
  {
    id: 'fal/seedream-5.5', provider: 'fal', capability: 'text-to-image', name: 'Seedream 5.5', tier: 'standard', needsPrompt: true, inputs: NOTHING,
    about: 'Photographic looks at a low price: food, nature, interiors, people.',
    params: [aspect('9:16', ASPECTS), resolution('1K', ['1K', '2K', '4K']), BACKGROUND],
    price: { unit: 'image', usd: 0.03, note: 'at 1K; 4K costs $0.12' }, rate: rates({ '1K': 0.03, '2K': 0.0525, '4K': 0.1185 }),
    run: make('bytedance/seedream/v5.5/text-to-image', ({ prompt, params }) => ({ prompt, image_size: sizeFor(String(params.aspect), 16, pixels(SEEDREAM_PIXELS[String(params.resolution)]!)), background: params.background, watermark: false, ...PNG, ...SAFE }), seeThrough),
  },
  {
    id: 'fal/z-image-turbo', provider: 'fal', capability: 'text-to-image', name: 'Z-Image Turbo', tier: 'fast', needsPrompt: true, inputs: NOTHING,
    about: 'About one cent, ready in a second. For backgrounds and for trying ideas. Not for text or exact products.',
    params: [aspect('9:16', ASPECTS), SEED], price: { unit: 'megapixel', usd: 0.005 }, units: (ask) => megapixels(zSize(ask)),
    run: make('fal-ai/z-image/turbo', (task) => ({ prompt: task.prompt, image_size: zSize(task), num_inference_steps: 8, acceleration: 'regular', enable_prompt_expansion: false, ...PNG, ...SAFE, ...seedOf(task.params) })),
  },
  {
    id: 'fal/gpt-image-2.6-edit', provider: 'fal', capability: 'edit-image', name: 'GPT Image 2.6 Sunburst, edit', tier: 'best', isDefault: true, needsPrompt: true, inputs: { required: ['image'], optional: ['references', 'mask'], maxReferences: 15 },
    about: 'Puts your product into a new scene and combines up to 16 pictures. It redraws the product, so check small print on labels.',
    params: GPT_SETTINGS, price: { unit: 'image', usd: 0.053, note: 'at high quality, 1024 × 1024, plus a little for each picture going in' }, rate: gptRate,
    run: make(
      'openai/gpt-image-2.6/sunburst/edit',
      async (task) => {
        const base = await task.picture(task.inputs.image!);
        const mask = task.inputs.mask && (await task.mask(base));
        return { ...gpt(task), image_urls: [await upload(task.http, base), ...(await pictures(task, task.inputs.references))], ...(mask && { mask_url: await upload(task.http, mask) }) };
      },
      seeThrough,
    ),
  },
  {
    id: 'fal/nano-banana-2.1-edit', provider: 'fal', capability: 'edit-image', name: 'Nano Banana 2.1, edit', tier: 'standard', needsPrompt: true, inputs: { required: ['image'], optional: ['references'], maxReferences: 13 },
    about: 'Quick changes that leave the rest of the picture alone: another colour, another background, something removed. Good at keeping faces.',
    params: [aspect('auto', ['auto', ...ASPECTS]), resolution('1K', ['1K', '2K', '4K']), SEED],
    price: { unit: 'image', usd: 0.042, note: 'at 1K; about $0.06 at 2K and $0.13 at 4K' }, rate: rates({ '1K': 0.042, '2K': 0.061, '4K': 0.134 }),
    run: make('google/nano-banana-2.1/edit', async (task) => ({
      prompt: task.prompt, image_urls: await pictures(task, [task.inputs.image!, ...task.inputs.references]), aspect_ratio: task.params.aspect, resolution: task.params.resolution, limit_generations: true, thinking_level: 'medium', safety_tolerance: '4', enable_web_search: false, ...PNG, ...seedOf(task.params),
    })),
  },
  {
    id: 'fal/bria-product-shot', provider: 'fal', capability: 'edit-image', name: 'Bria Product Shot', tier: 'standard', needsPrompt: true, inputs: { required: ['image'], optional: [] },
    about: 'Keeps the real product untouched and only draws a new scene around it, so labels stay exact. Describe the scene in English.',
    params: [aspect('9:16', ASPECTS), oneOf('place', 'Product sits', 'bottom_center', [['bottom_center', 'Bottom'], ['center_vertical', 'Middle'], ['upper_center', 'Top'], ['left_center', 'Left'], ['right_center', 'Right']])],
    price: { unit: 'image', usd: 0.04 },
    run: make('fal-ai/bria/product-shot', async (task) => {
      const { width, height } = sizeFor(String(task.params.aspect), 2, pixels(1_000_000));
      return { image_url: await picture(task, task.inputs.image!, { maxBytes: 12e6 }), scene_description: task.prompt, placement_type: 'manual_placement', manual_placement_selection: task.params.place, num_results: 1, shot_size: [width, height], fast: false, optimize_description: true, sync_mode: false };
    }),
  },
  {
    id: 'fal/bria-product-holding', provider: 'fal', capability: 'edit-image', name: 'Bria Product in Hand', tier: 'standard', needsPrompt: false, inputs: { required: ['image', 'references'], optional: [], maxReferences: 3 },
    about: 'Puts your product into the hand of a person in a photo. The first picture is the person, the references are one to three photos of the same product. Face and background stay as they are.',
    params: [aspect('9:16', ASPECTS.filter((a) => a !== '21:9'))], price: { unit: 'image', usd: 0.04 },
    run: make('bria/fibo-edit-1.5/product-holding', async (task) => ({
      person_image_url: await picture(task, task.inputs.image!), product_image_urls: await pictures(task, task.inputs.references), aspect_ratio: task.params.aspect, sync_mode: false, ...(task.prompt && { instruction: task.prompt }),
    })),
  },
  {
    id: 'fal/bria-cutout', provider: 'fal', capability: 'remove-background', name: 'Bria Cut-out 3', tier: 'best', isDefault: true, needsPrompt: false, inputs: { required: ['image'], optional: [] },
    about: 'Clean edges on products, people and hair. Say what to keep if there is more than one thing, for example “only the chair”. Glass and smoke stay difficult.',
    params: [], price: { unit: 'image', usd: 0.018 },
    run: make('bria/rmbg-3', async (task) => ({ image_url: await picture(task, task.inputs.image!, { maxSide: 4096 }), sync_mode: false, ...(task.prompt && { prompt: task.prompt }) }), () => ({ hasAlpha: true })),
  },
  {
    id: 'fal/birefnet-cutout', provider: 'fal', capability: 'remove-background', name: 'BiRefNet Cut-out', tier: 'fast', needsPrompt: false, inputs: { required: ['image'], optional: [] },
    about: 'Costs next to nothing. Good enough for most packshots, a little rough around hair.',
    params: [], price: { unit: 'image', usd: 0.0006, note: 'about; billed by computing time' },
    run: make('fal-ai/birefnet/v2', async (task) => ({ image_url: await picture(task, task.inputs.image!, { maxSide: 4096 }), model: 'General Use (Light)', operating_resolution: '1024x1024', output_format: 'png', refine_foreground: true, output_mask: false, sync_mode: false }), () => ({ hasAlpha: true })),
  },
  {
    id: 'fal/topaz-image-upscaler', provider: 'fal', capability: 'upscale-image', name: 'Topaz Image', tier: 'best', isDefault: true, needsPrompt: false, inputs: { required: ['image'], optional: [] },
    about: 'Makes small or soft product photos sharp. Upscale first and cut out afterwards, because see-through areas may turn solid.',
    params: [oneOf('factor', 'Enlarge', 2, [[2, 'Twice'], [4, 'Four times']]), oneOf('look', 'Picture', 'Standard V2', [['Standard V2', 'Photo'], ['High Fidelity V3', 'Professional photo'], ['Low Resolution V2', 'Small web picture'], ['Text Refine', 'Text and labels'], ['CGI', 'Drawing or 3D']]), flag('faces', 'Improve faces', false)],
    price: { unit: 'image', usd: 0.08, note: 'for every 24 megapixels of the result' },
    units: ({ inputs, params }) => Math.max(1, Math.ceil((megapixels(inputs.image!) * Number(params.factor) ** 2) / 24)),
    run: make('topaz/upscale/image/precision', async (task) => ({ image_url: await picture(task, task.inputs.image!, { maxSide: 8192, type: 'png' }), model: task.params.look, upscale_factor: task.params.factor, output_format: 'png', face_enhancement: task.params.faces, subject_detection: 'All', ...SAFE })),
  },
  {
    id: 'fal/seedvr-image-upscaler', provider: 'fal', capability: 'upscale-image', name: 'SeedVR Upscaler', tier: 'fast', needsPrompt: false, inputs: { required: ['image'], optional: [] },
    about: 'A cent or less. Adds believable detail to AI pictures. For real products, compare it with the original before using it.',
    params: [oneOf('factor', 'Enlarge', 2, [[2, 'Twice'], [4, 'Four times']])], price: { unit: 'megapixel', usd: 0.001 },
    units: ({ inputs, params }) => megapixels(inputs.image!) * Number(params.factor) ** 2,
    run: make('fal-ai/seedvr/upscale/image', async (task) => ({ image_url: await picture(task, task.inputs.image!, { maxSide: 8192, type: 'png' }), upscale_mode: 'factor', upscale_factor: task.params.factor, noise_scale: 0.1, output_format: 'png', sync_mode: false, ...SAFE })),
  },
];

// ---------------------------------------------------------------------------------------------------------------------
// Sound

const VOICE = line('voiceId', 'Voice', 'Rachel', 'Rachel, Aria, or the id of any ElevenLabs voice.');
const ELEVEN_VOICES: NonNullable<Model['voices']> = [['Rachel', 'Rachel'], ['Aria', 'Aria'], ['EXAVITQu4vr4xnSDxMaL', 'Sarah'], ['JBFqnCBsd6RMkjVDRZzb', 'George'], ['onwK4e9ZLuTAKqWW03F9', 'Daniel']];
const GEMINI_NAMES = new Set(GEMINI_VOICES.options!.map((o) => o.value));
/** One list holds the voices of all fal models, so it is easy to pick one that this model does not have. */
function notGemini({ model: { name }, params: { voiceId } }: Ask): void {
  if (GEMINI_NAMES.has(String(voiceId))) throw new ServerError('invalid', `“${voiceId}” is a voice of Gemini 3.8 Speech, and ${name} does not have it.`, 'Pick another voice, or Gemini 3.8 Speech as the model.', 422);
}
/** Counted for the price before anybody knows how many there will be. */
const USUAL_PARTS = 3;
/** The tracks somebody asks for by name: "the host, the guest and the music" are three. */
const partsIn = (text: string): string[] => text.split(/[,;\n]+|\s+and\s+/i).map((name) => name.trim().replace(/\.$/, '')).filter(Boolean);
const partsLikely = ({ prompt }: Ask): number => Math.max(USUAL_PARTS, partsIn(prompt).length);
interface Stem {
  audio?: File;
  type: string;
  description?: string;
}
const STEMS: Record<string, Part['kind']> = { speaker: 'voice', bgm: 'music', sfx: 'effects' };
const ELEVEN_LIMITS = 'ElevenLabs itself excludes film, TV, radio and studio games for its music. Check fal.ai’s terms before such a use';
const eleven = (endpoint: string) =>
  make(endpoint, ({ prompt, params }) => ({ text: prompt, voice: params.voiceId, stability: params.stability, similarity_boost: 0.75, apply_text_normalization: 'auto', output_format: 'mp3_44100_192', timestamps: false, ...SAFE, ...(languageOf(params) && { language_code: languageOf(params) }), ...seedOf(params) }));
const ELEVEN_SETTINGS = [VOICE, amount('stability', 'Steadiness', 0.5, 0, 1, 0.05, 'Low is livelier and less predictable, high is even and calm.'), LANGUAGE, SEED];

const SOUND: Model[] = [
  {
    id: 'fal/eleven-v4', provider: 'fal', capability: 'voiceover', name: 'Eleven v4', tier: 'best', isDefault: true, needsPrompt: true, inputs: NOTHING,
    about: 'ElevenLabs’ most expressive voice without a second account. Takes directions such as [excited] or [whispers]. Caption times are estimated; use your own ElevenLabs key for exact ones.',
    params: ELEVEN_SETTINGS, price: { unit: 'thousand characters', usd: 0.08 }, limits: { prompt: 10_000 }, voices: ELEVEN_VOICES, check: notGemini, run: eleven('elevenlabs/tts/eleven-v4'),
  },
  {
    id: 'fal/minimax-speech-2.8', provider: 'fal', capability: 'voiceover', name: 'MiniMax Speech 2.8 HD', tier: 'standard', needsPrompt: true, inputs: NOTHING,
    about: 'Lets you set speed, pitch and mood. Takes pauses such as <#0.4#>. Caption times are estimated.',
    params: [line('voiceId', 'Voice', 'Wise_Woman', 'Wise_Woman, or the id of another MiniMax voice.'), amount('speed', 'Speed', 1, 0.5, 2, 0.05), amount('pitch', 'Pitch', 0, -12, 12, 1), oneOf('emotion', 'Mood', 'neutral', ['neutral', 'happy', 'surprised', 'sad', 'angry', 'fearful', 'disgusted']), LANGUAGE],
    price: { unit: 'thousand characters', usd: 0.1 }, limits: { prompt: 10_000 }, voices: [['Wise_Woman', 'Wise Woman']], check: notGemini,
    run: make('fal-ai/minimax/speech-2.8-hd', ({ prompt, params }) => ({
      prompt: withoutDirections(prompt), voice_setting: { voice_id: params.voiceId, speed: params.speed, vol: 1, pitch: params.pitch, emotion: params.emotion }, audio_setting: { format: 'mp3', sample_rate: 44100, bitrate: 256000, channel: 1 }, output_format: 'url', ...SAFE, ...(languageOf(params) && { language_boost: languageName(languageOf(params)!) }),
    })),
  },
  {
    id: 'fal/gemini-3.8-tts', provider: 'fal', capability: 'voiceover', name: 'Gemini 3.8 Speech', tier: 'fast', needsPrompt: true, inputs: NOTHING,
    about: 'Thirty voices at about half the price. Describe the delivery in your own words. Caption times are estimated.',
    params: [GEMINI_VOICES, line('style', 'Delivery', '', 'For example “confident, quick, a little playful”.')], price: { unit: 'thousand characters', usd: 0.045 }, limits: { prompt: 10_000 },
    run: make('google/gemini-3.8-flash-tts', ({ prompt, params }) => ({ prompt: geminiScript(prompt), voice: params.voiceId, ...SAFE, ...(params.style && { style_instructions: params.style }) })),
  },
  {
    id: 'fal/scribe-v2', provider: 'fal', capability: 'transcribe', name: 'ElevenLabs Scribe v2', tier: 'best', isDefault: true, needsPrompt: false, inputs: { required: ['audio'], optional: [] }, vocabulary: true, voicesApart: true,
    about: 'Exact word times and tells speakers apart. The language is found by itself.',
    params: [], price: { unit: 'minute', usd: 0.008, note: 'plus 30% when your brand kit has spellings' }, rate: ({ vocabulary }) => (vocabulary.length ? 0.0104 : 0.008), pieceSeconds: 2 * 3600,
    listen: async (task, file) => readScribe(await run(task, 'fal-ai/elevenlabs/speech-to-text/scribe-v2', async () => ({ audio_url: await upload(task.http, file), diarize: true, tag_audio_events: false, ...(task.vocabulary.length && { keyterms: task.vocabulary }) }))),
  },
  {
    id: 'fal/eleven-sound-effects', provider: 'fal', capability: 'sound-effect', name: 'Eleven Sound Effects', tier: 'best', isDefault: true, needsPrompt: true, inputs: NOTHING,
    about: 'Any sound you can describe: “ice cracking in a glass”, “crowd gasps”.',
    params: [seconds(2, 0.5, 30, 0.1), amount('influence', 'Follow the text', 0.3, 0, 1, 0.05, 'Higher keeps closer to your words and varies less.'), flag('loop', 'Seamless loop', false)], price: { unit: 'second', usd: 0.002 },
    run: make('elevenlabs/sound-effects/v3', ({ prompt, params }) => ({ text: prompt, duration_seconds: params.seconds, prompt_influence: params.influence, loop: params.loop, output_format: 'mp3_44100_192', ...SAFE })),
  },
  {
    id: 'fal/mirelo-sfx-2', provider: 'fal', capability: 'sound-effect', name: 'Mirelo Sound for Video', tier: 'standard', needsPrompt: false, inputs: { required: ['video'], optional: [] },
    about: 'Watches a silent clip and makes the sounds that belong to it, in time with the picture. Add words for sounds that are not in the picture.',
    params: RANGE, price: { unit: 'second', usd: 0.015 }, limits: { length: [1, 600] },
    run: make('mirelo-ai/sfx2.0/video-to-audio', async (task) => ({ video_url: await clip(task, 1280), duration: Number(task.length.toFixed(2)), num_samples: 1, preserve_speech: false, return_speech: false, upload_audio_format: 'wav', ...(task.prompt && { text_prompt: task.prompt }) })),
  },
  {
    id: 'fal/sonilo-music', provider: 'fal', capability: 'music', name: 'Sonilo Music 1.1', tier: 'fast', isDefault: true, needsPrompt: true, inputs: NOTHING,
    about: 'A few cents per ad. Simple beds under a voice. Say “no vocals” if you want none.',
    params: [seconds(30, 3, 600)], price: { unit: 'second', usd: 0.0025, note: 'at least 10 seconds are billed' }, units: ({ params }) => Math.max(10, Number(params.seconds)),
    run: make('sonilo/v1.1/text-to-music', ({ prompt, params }) => ({ prompt, duration: params.seconds, num_samples: 1 })),
  },
  {
    id: 'fal/eleven-music', provider: 'fal', capability: 'music', name: 'Eleven Music v2.5', tier: 'best', isDefault: true, needsPrompt: true, inputs: NOTHING,
    about: 'Studio-like tracks of exactly the length you ask for. Every started minute costs the same, so a 15-second track is dear here.',
    params: [seconds(30, 3, 600), flag('instrumental', 'No singing', true)], price: { unit: 'minute', usd: 0.6, note: 'for every started minute' }, units: ({ params }) => Math.ceil(Number(params.seconds) / 60),
    rights: { source: 'ElevenLabs through fal.ai', limits: ELEVEN_LIMITS },
    run: make('elevenlabs/music/v2.5', ({ prompt, params }) => ({ prompt, music_length_ms: Math.round(Number(params.seconds) * 1000), force_instrumental: params.instrumental, output_format: 'mp3_48000_192', ...SAFE })),
  },
  {
    id: 'fal/eleven-voice-isolator', provider: 'fal', capability: 'clean-voice', name: 'Eleven Voice Isolator', tier: 'best', isDefault: true, needsPrompt: false, inputs: { required: ['audio'], optional: [] },
    about: 'Takes out music, wind, traffic and echo, and leaves the voice.',
    params: RANGE, price: { unit: 'minute', usd: 0.1 }, run: make('fal-ai/elevenlabs/audio-isolation', async (task) => ({ audio_url: await sound(task) })),
  },
  {
    id: 'fal/chatterbox-hd-voice-changer', provider: 'fal', capability: 'change-voice', name: 'Chatterbox HD', tier: 'fast', isDefault: true, needsPrompt: false, inputs: { required: ['audio'], optional: [] },
    about: 'Says the same thing in one of nine voices, for two cents a minute. Give it a clean voice: it takes music and noise for a part of it.',
    params: [oneOf('voice', 'Voice', 'Aurora', ['Aurora', 'Blade', 'Britney', 'Carl', 'Cliff', 'Richard', 'Rico', 'Siobhan', 'Vicky']), ...RANGE], price: { unit: 'minute', usd: 0.02 },
    run: make('resemble-ai/chatterboxhd/speech-to-speech', async (task) => ({ source_audio_url: await sound(task), target_voice: task.params.voice, high_quality_audio: true })),
  },
  {
    id: 'fal/eleven-voice-changer', provider: 'fal', capability: 'change-voice', name: 'Eleven Voice Changer', tier: 'best', needsPrompt: false, inputs: { required: ['audio'], optional: [] },
    about: 'Says the same thing in another voice, with the pauses and the mood of the recording. With an ElevenLabs key it costs less than half, and you can use all of its voices.',
    params: [oneOf('voice', 'Voice', 'Rachel', ELEVEN_VOICES), flag('clean', 'Take out the background first', false, 'Music, noise and echo would otherwise be taken for a part of the voice.'), ...RANGE],
    price: { unit: 'minute', usd: 0.3 }, limits: { length: [0, 300] },
    run: make('fal-ai/elevenlabs/voice-changer', async (task) => ({ audio_url: await sound(task), voice: task.params.voice, remove_background_noise: task.params.clean, output_format: 'mp3_44100_192' })),
  },
  {
    id: 'fal/seed-audio-1.5-split', provider: 'fal', capability: 'split-sound', name: 'Seed Audio 1.5', tier: 'best', isDefault: true, needsPrompt: false, inputs: { required: ['audio'], optional: [] },
    about: 'Takes a recording apart into the voice, the music and the effects, each in a file of its own. Name the parts if you want others, for example each speaker. Up to 6 minutes at a time.',
    params: RANGE, price: { unit: 'minute and part', usd: 0.05 }, units: (ask) => (ask.length / 60) * partsLikely(ask), counts: (ask) => `${partsLikely(ask)} parts of ${clock(ask.length)}`, limits: { length: [2, 360], prompt: 1000 },
    async run(task) {
      const names = partsIn(task.prompt);
      const { stems } = await run<{ stems?: Stem[] }>(task, 'bytedance/seed-audio-1.5/stem-separation', async () => ({
        audio_url: await sound(task), ...(names.length && { prompt: `Split this audio into these tracks: ${names.join('; ')}. Name each track and describe what it contains.` }),
      }));
      const parts = (stems ?? []).flatMap(({ audio, type, description }): Part[] => (audio?.url ? [{ kind: STEMS[type] ?? 'effects', url: audio.url, ...(description?.trim() && { about: description.trim() }) }] : []));
      if (!parts.length) throw task.http.nothing('part', 'It may have found nothing to separate.');
      return { parts, units: (task.length / 60) * parts.length };
    },
  },
];

export const fal: Vendor = {
  id: 'fal',
  name: 'fal.ai',
  unlocks: 'One key for most things: video from text and pictures, product scenes, cut-outs, upscaling, talking avatars, lip-sync, voices, music and sounds',
  keyUrl: 'https://fal.ai/dashboard/keys',
  keyHint: 'xxxxxxxx-…:xxxxxxxx…',
  dashboard: 'https://fal.ai/dashboard',
  env: ['FAL_KEY'],
  // A new account runs two jobs at a time. More would only wait there instead of here.
  slots: 2,
  connect: (key) => ({ bases: [vendorUrl('fal', 'https://queue.fal.run', '/queue'), REST(), API()], headers: { authorization: `Key ${key}` } }),
  async test(http) {
    await http.get(`${API()}/models/pricing`, { endpoint_id: 'fal-ai/z-image/turbo' });
    return 'The key works. fal.ai does not tell how much credit is left; see its dashboard.';
  },
  models: [...VIDEO, ...PEOPLE, ...PICTURES, ...SOUND],
};
