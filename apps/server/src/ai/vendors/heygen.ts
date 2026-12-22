import type { Voice } from '@cutroom/core';
import { ServerError, type PreparedFile } from '../../contracts';
import { parse, vendorUrl, type VendorHttp } from '../http';
import { LANGUAGE, NOTHING, RANGE, amount, aspect, flag, languageOf, line, oneOf, resolution, type Ask, type Made, type Model, type Task, type Vendor } from '../model';
import { fileBody, form, json } from '../wire';
import { spokenText, withPunctuation, withoutDirections } from '../words';

interface Data<T> {
  data: T;
}

const SMALL_FILE = 50e6;
const SMALL_PICTURE = 32e6;

async function upload(http: VendorHttp, { path, mime, sizeBytes }: PreparedFile): Promise<string> {
  if (sizeBytes <= (mime.startsWith('image/') ? SMALL_PICTURE : SMALL_FILE)) {
    const reply = await http.call('/v3/assets', { method: 'POST', body: await form([['file', { path, type: mime }]]), timeoutMs: 900_000 });
    return parse<Data<{ asset_id: string }>>(reply).data.asset_id;
  }
  const { data } = await http.post<Data<{ asset_id: string; upload_url: string; upload_headers: Record<string, string> }>>('/v3/assets/direct-uploads', { filename: path.split(/[\\/]/).at(-1), content_type: mime, size_bytes: sizeBytes });
  await http.give(data.upload_url, await fileBody(path, mime), data.upload_headers);
  await http.post(`/v3/assets/${data.asset_id}/complete`, {});
  return data.asset_id;
}

/** Kept with the job: a request only counts as the same one when it names the same files. */
const give = async (task: Task, name: string, file: () => Promise<PreparedFile>) => ({ type: 'asset_id', asset_id: await task.once(name, async () => upload(task.http, await file())) });

const PACE = { first: 10, factor: 1.3, slowest: 60, limit: 40 * 60 };

interface Job {
  /** Several words for "still running", which differ between jobs. */
  status: string;
  video_url?: string | null;
  layers?: { foreground?: string };
  duration?: number | null;
  failure_code?: string | null;
  failure_message?: string | null;
  error?: string | null;
}

const finished = (task: Task, path: string): Promise<Job> =>
  task.poll(async () => {
    const { data } = await task.http.get<Data<Job>>(path);
    if (data.status === 'failed' || data.status === 'deleted') throw task.http.failure({ code: data.failure_code ?? data.status, message: data.failure_message ?? data.error });
    task.progress(null, 'HeyGen is working on it');
    return data.status === 'completed' ? data : null;
  }, PACE);

/** HeyGen answers the same request with the same job for 24 hours. */
const once = (task: Task) => ({ headers: { 'idempotency-key': task.requestKey }, replays: true, timeoutMs: 300_000 });

// ---------------------------------------------------------------------------------------------------------------------
// Talking people

/** USD per minute. */
const ENGINES: Record<string, Record<string, number>> = {
  'heygen-avatar-6-turbo': { '1080p': 3, '2k': 5.25 },
  'heygen-avatar-6': { '1080p': 6, '2k': 8.7 },
  avatar_iv: { '1080p': 4.83 },
  avatar_iii: { '1080p': 0.99 },
};

async function film(task: Task, engine: string, who: object): Promise<Made> {
  const { http, params } = task;
  const { id } = await task.once('job', async (send) => {
    const body = json({
      ...who,
      engine: { type: engine, ...(engine.startsWith('heygen-avatar-6') && { motion_expressiveness: params.calm ? 'less' : 'default' }) },
      aspect_ratio: params.aspect,
      resolution: params.resolution,
      output_format: 'mp4',
      title: 'Cutroom',
    });
    return { id: parse<Data<{ video_id: string }>>(await send('/v3/videos', { body, ...once(task) })).data.video_id };
  });
  const { video_url: url, duration } = await finished(task, `/v3/videos/${id}`);
  if (!url) throw http.nothing('video');
  const rate = ENGINES[engine]?.[String(params.resolution)];
  return { media: { url }, ...(duration && rate && { cost: { usd: (duration / 60) * rate, exact: false } }) };
}

const photo = (engine: string) => async (task: Task) => {
  const image = await give(task, 'photo', () => task.picture(task.inputs.image!, { maxBytes: SMALL_PICTURE }));
  const { asset_id } = await give(task, 'voice', () => task.sound());
  return film(task, engine, { type: 'image', image, audio_asset_id: asset_id, ...(task.prompt && { motion_prompt: task.prompt }) });
};

interface Look {
  id: string;
  name: string;
  avatar_type?: string;
  gender?: string | null;
  default_voice_id?: string | null;
  preferred_orientation?: string | null;
  preview_image_url?: string | null;
  preview_video_url?: string | null;
  supported_api_engines?: string[];
}

async function presenter(task: Task): Promise<Made> {
  const { http, params, prompt, inputs } = task;
  const { data: look } = await http.get<Data<Look>>(`/v3/avatars/looks/${encodeURIComponent(String(params.avatarId))}`);
  // Asking for an engine the presenter was not made for is refused.
  const engine = Object.keys(ENGINES).find((name) => look.supported_api_engines?.includes(name)) ?? 'avatar_iv';
  const fits = String(params.resolution) in ENGINES[engine]!;
  if (!fits) throw new ServerError('invalid', `“${look.name}” is an older presenter and cannot be filmed in ${params.resolution}.`, 'Pick 1080p, or another presenter.', 422);
  const voice = inputs.audio
    ? { audio_asset_id: (await give(task, 'voice', () => task.sound())).asset_id }
    : { script: withoutDirections(prompt), ...((params.voiceId || look.default_voice_id) && { voice_id: params.voiceId || look.default_voice_id }) };
  return film(task, engine, { type: 'avatar', avatar_id: look.id, ...voice });
}

export interface Presenter {
  id: string;
  name: string;
  about: string;
  orientation: string | null;
  /** Speaks when no other voice is picked. */
  voiceId: string | null;
  previewUrl?: string;
  previewVideoUrl?: string;
}

/** People who can be named as `avatarId`: the user's own first, then the ones HeyGen offers to everybody. */
export async function listPresenters(http: VendorHttp): Promise<Presenter[]> {
  const looks = await pages<Look>(http, '/v3/avatars/looks', [{ ownership: 'private' }, { ownership: 'public' }], 50, 6);
  return looks.map((look) => ({
    id: look.id,
    name: look.name,
    about: [look.avatar_type?.replace(/_/g, ' '), look.gender, look.preferred_orientation].filter(Boolean).join(', '),
    orientation: look.preferred_orientation ?? null,
    voiceId: look.default_voice_id ?? null,
    ...(look.preview_image_url && { previewUrl: look.preview_image_url }),
    ...(look.preview_video_url && { previewVideoUrl: look.preview_video_url }),
  }));
}

async function pages<T>(http: VendorHttp, path: string, filters: Record<string, string>[], limit: number, most: number): Promise<T[]> {
  const out: T[] = [];
  for (const filter of filters) {
    for (let token: string | undefined, page = 0; page < most; page++) {
      const reply = await http.get<Data<T[]> & { has_more?: boolean; next_token?: string | null }>(path, { ...filter, limit, token });
      out.push(...reply.data);
      if (!reply.has_more || !reply.next_token) break;
      token = reply.next_token;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// Footage

async function lipsync(task: Task): Promise<Made> {
  const { http, params } = task;
  const video = await give(task, 'clip', () => task.clip());
  const audio = await give(task, 'voice', () => task.sound());
  const { id } = await task.once('job', async (send) => {
    const body = json({ video, audio, mode: params.quality, enable_dynamic_duration: false, disable_music_track: false, enable_speech_enhancement: false, enable_watermark: false, title: 'Cutroom' });
    return { id: parse<Data<{ lipsync_id: string }>>(await send('/v3/lipsyncs', { body, ...once(task) })).data.lipsync_id };
  });
  const { video_url: url } = await finished(task, `/v3/lipsyncs/${id}`);
  if (!url) throw http.nothing('video');
  return { media: { url } };
}

async function cutOut(task: Task): Promise<Made> {
  const video = await give(task, 'clip', () => task.clip());
  const { id } = await task.once('job', async (send) => {
    const body = json({ video, layers: ['foreground'], request_id: task.requestKey, title: 'Cutroom' });
    return { id: parse<Data<{ id: string }>>(await send('/v3/background-removals', { body, replays: true, timeoutMs: 300_000 })).data.id };
  });
  const { layers } = await finished(task, `/v3/background-removals/${id}`);
  if (!layers?.foreground) throw task.http.nothing('video');
  return { media: { url: layers.foreground }, patch: { hasAlpha: true } };
}

// ---------------------------------------------------------------------------------------------------------------------
// Voices

async function speak(task: Task): Promise<Made> {
  const { params, prompt } = task;
  const text = withoutDirections(prompt);
  const language = languageOf(params);
  return task.once('speech', async (send) => {
    const body = json({ text, voice_id: params.voiceId, speed: params.speed, output_format: { encoding: 'mp3', sample_rate_hertz: 44100, bitrate_bps: 192000 }, ...(language && { language }) });
    const { data } = parse<Data<{ audio_url: string; word_timestamps?: { word: string; start: number; end: number }[] | null }>>(await send('/v3/voices/speech', { body, stoppable: true, timeoutMs: 300_000 }));
    // Marks such as <start> are not words.
    const words = (data.word_timestamps ?? []).filter(({ word }) => word.trim() && !word.startsWith('<')).map(({ word, start, end }) => ({ text: word.trim(), start, end }));
    return { media: { url: data.audio_url }, ...(words.length && { words: withPunctuation(spokenText(text), words) }), ...(language && { language }) };
  });
}

interface HeygenVoice {
  voice_id: string;
  name: string;
  language: string;
  gender: string;
  type: string;
  preview_audio_url?: string | null;
}

const listVoices = async (http: VendorHttp): Promise<Voice[]> =>
  (await pages<HeygenVoice>(http, '/v3/voices', [{ type: 'private' }, { type: 'public' }], 100, 10)).map(({ voice_id: id, name, language, gender, type, preview_audio_url: preview }) => ({
    id, provider: 'heygen', name, about: [type === 'private' ? 'your own voice' : '', gender, language].filter(Boolean).join(', '), labels: { gender, language },
    ...(preview && { previewUrl: preview }),
    ...(language && { languages: [language] }),
  }));

// ---------------------------------------------------------------------------------------------------------------------

const SHAPES = ['9:16', '4:5', '1:1', '5:4', '16:9'];
/** Shortest and longest voice for one video, in seconds. */
const SCENE: [number, number] = [0.5, 1800];
const PHOTO: Model['inputs'] = { required: ['image', 'audio'], optional: [] };
const photoSettings = [aspect('auto', ['auto', ...SHAPES]), resolution('1080p', ['1080p', '2k']), flag('calm', 'Calmer gestures', false), ...RANGE];
const perMinute = (engine: string) => ({ params }: Ask) => ENGINES[engine]![String(params.resolution)]!;
const WORDS_PER_MINUTE = 150;

export const heygen: Vendor = {
  id: 'heygen',
  name: 'HeyGen',
  unlocks: 'Talking presenters and avatars from a photo, lip-sync in your own footage, and voices',
  keyUrl: 'https://app.heygen.com/settings?nav=API',
  keyHint: 'sk_…',
  dashboard: 'https://app.heygen.com/billing',
  env: ['HEYGEN_API_KEY'],
  slots: 3,
  connect: (key) => ({ bases: [vendorUrl('heygen', 'https://api.heygen.com')], headers: { 'x-api-key': key } }),
  async test(http) {
    const { data } = await http.get<Data<{ wallet?: { remaining_balance?: number | null; currency: string } | null; subscription?: { plan: string } | null }>>('/v3/users/me');
    const left = data.wallet?.remaining_balance;
    if (left != null) return `The key works. ${data.wallet!.currency === 'usd' ? `$${left.toFixed(2)}` : `${left} credits`} left.`;
    return `The key works.${data.subscription ? ` Plan: ${data.subscription.plan}.` : ''}`;
  },
  voices: listVoices,
  models: [
    {
      id: 'heygen/avatar-6-turbo', provider: 'heygen', capability: 'avatar', name: 'Avatar 6 Turbo', tier: 'fast', isDefault: true, needsPrompt: false, inputs: PHOTO,
      about: 'A photo of a person speaks your voiceover, with gestures. Describe how they should act if you like. The voice sets the length.',
      params: photoSettings, price: { unit: 'minute', usd: 3, note: 'at 1080p' }, rate: perMinute('heygen-avatar-6-turbo'), limits: { length: SCENE }, run: photo('heygen-avatar-6-turbo'),
    },
    {
      id: 'heygen/avatar-6', provider: 'heygen', capability: 'avatar', name: 'Avatar 6', tier: 'best', needsPrompt: false, inputs: PHOTO,
      about: 'The most natural face and hands HeyGen has, at twice the price of Turbo. For the version that goes live.',
      params: photoSettings, price: { unit: 'minute', usd: 6, note: 'at 1080p, as listed for the same model on fal.ai' }, rate: perMinute('heygen-avatar-6'), limits: { length: SCENE }, run: photo('heygen-avatar-6'),
    },
    {
      id: 'heygen/presenter', provider: 'heygen', capability: 'avatar', name: 'HeyGen Presenter', tier: 'standard', needsPrompt: false, script: true, inputs: { required: [], optional: ['audio'] },
      about: 'One of HeyGen’s ready-made presenters reads your script, no photo needed. Give it a voiceover instead of a text to use another voice.',
      params: [line('avatarId', 'Presenter', '', 'Id of a presenter from your HeyGen account or its public list.'), line('voiceId', 'Voice', '', 'Id of a HeyGen voice. Empty means the presenter’s own.'), aspect('9:16', SHAPES), resolution('1080p', ['1080p', '2k']), flag('calm', 'Calmer gestures', false)],
      price: { unit: 'minute', usd: 3, note: 'at 1080p; presenters made for the older Avatar IV cost $4.83' }, rate: perMinute('heygen-avatar-6-turbo'), limits: { prompt: 5000, length: SCENE },
      units: ({ prompt, inputs }) => (inputs.audio ? inputs.audio.duration / 60 : prompt.split(/\s+/).length / WORDS_PER_MINUTE),
      check({ prompt, params, inputs }) {
        if (!params.avatarId) throw new ServerError('invalid', 'No presenter was picked.', 'Pick one of HeyGen’s presenters first.', 422);
        if (!prompt && !inputs.audio) throw new ServerError('invalid', 'There is nothing to say.', 'Write a script or pick a voiceover.', 422);
      },
      run: presenter,
    },
    {
      id: 'heygen/lipsync', provider: 'heygen', capability: 'lipsync', name: 'HeyGen Lipsync', tier: 'best', isDefault: true, needsPrompt: false, inputs: { required: ['video', 'audio'], optional: [] },
      about: 'Makes someone in your footage say a new line. Precise looks better in close-ups, Fast is about half the price. The clip keeps its length.',
      params: [...RANGE, oneOf('quality', 'Quality', 'precision', [['precision', 'Precise'], ['speed', 'Fast']])],
      price: { unit: 'minute', usd: 1.5, note: 'precise; fast costs $0.81' }, rate: ({ params }) => (params.quality === 'speed' ? 0.81 : 1.5), run: lipsync,
    },
    {
      id: 'heygen/background-removal', provider: 'heygen', capability: 'remove-video-background', name: 'HeyGen Cut-out', tier: 'standard', isDefault: true, needsPrompt: false, inputs: { required: ['video'], optional: [] },
      about: 'Cuts a person out of a video, without a green screen. HeyGen does not publish the price; failed jobs are refunded.',
      params: RANGE, price: null, run: cutOut,
    },
    {
      id: 'heygen/speech', provider: 'heygen', capability: 'voiceover', name: 'HeyGen Voice', tier: 'standard', isDefault: true, needsPrompt: true, inputs: NOTHING,
      about: 'Hundreds of voices with exact caption times, handy when HeyGen is the only key you have. The price is not published.',
      params: [line('voiceId', 'Voice', '', 'Id of a HeyGen voice.'), amount('speed', 'Speed', 1, 0.5, 2, 0.05), LANGUAGE], price: null, limits: { prompt: 5000 },
      check({ params }) {
        if (!params.voiceId) throw new ServerError('invalid', 'No voice was picked.', 'Pick a HeyGen voice first.', 422);
      },
      run: speak,
    },
  ],
};
