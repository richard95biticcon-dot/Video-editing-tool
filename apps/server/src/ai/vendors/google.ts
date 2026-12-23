import { readFile, writeFile } from 'node:fs/promises';
import type { Voice } from '@cutroom/core';
import { ServerError, type PreparedFile } from '../../contracts';
import { fromUs } from '../../ffmpeg';
import { parse, vendorUrl, type VendorHttp } from '../http';
import { LANGUAGE, NOTHING, aspect, flag, languageOf, line, oneOf, resolution, seconds, RANGE, type Ask, type Made, type Model, type ModelInputs, type Task, type Vendor } from '../model';
import { ASPECTS } from '../sizes';
import { fileBody, json } from '../wire';
import { nameSpeakers, withPunctuation, withoutDirections } from '../words';
import { described } from '../work';

const INTERACTIONS = '/v1beta/interactions';

interface WordInfo {
  type: string;
  text?: string;
  /** For example "0.400s". */
  start_offset?: string;
  end_offset?: string;
  speaker?: string;
  language_code?: string;
}
interface Block {
  type: string;
  text?: string;
  data?: string;
  uri?: string;
  annotations?: WordInfo[];
}
interface Interaction {
  id: string;
  status?: string;
  error?: unknown;
  errors?: unknown;
  steps?: { type: string; content?: Block[]; error?: unknown }[];
}

const ENDED_BADLY = new Set(['failed', 'cancelled', 'incomplete', 'budget_exceeded']);
const CALLED: Record<string, string> = { image: 'picture', audio: 'sound', text: 'text' };

/** What the model made. Steps of other types are its thoughts, and those can hold draft pictures. */
function results(http: VendorHttp, { status = '', steps = [], error, errors }: Interaction, type: string, why?: string): Block[] {
  const problem = error ?? errors ?? steps.find((step) => step.error)?.error;
  if (problem || ENDED_BADLY.has(status)) throw http.failure(problem ?? { code: status });
  const found = steps.flatMap((step) => (step.type === 'model_output' ? (step.content ?? []) : [])).filter((block) => block.type === type);
  if (!found.length) throw http.nothing(CALLED[type] ?? type, why);
  return found;
}

/** For work that takes seconds: the answer comes back on the same connection. */
const ask = <T>(task: Task, name: string, body: () => Promise<object> | object, read: (answer: Interaction) => Promise<T> | T): Promise<T> =>
  task.once(name, async (send) => read(parse<Interaction>(await send(INTERACTIONS, { body: json(await body()), stoppable: true, timeoutMs: 900_000 }))));

/** The last one is the finished one. */
async function keep(task: Task, blocks: Block[], ext: string): Promise<{ path: string }> {
  const path = task.temp(ext);
  const { data = '', uri } = blocks.at(-1)!;
  if (uri) await task.http.save(uri, path);
  else await writeFile(path, Buffer.from(data, 'base64'));
  return { path };
}

// ---------------------------------------------------------------------------------------------------------------------
// What goes in

/** A request may have 20 MB, and writing a file as text makes it a third larger. */
const INLINE = 12e6;

async function upload(http: VendorHttp, { path, mime, sizeBytes }: PreparedFile): Promise<string> {
  const opened = await http.call('/upload/v1beta/files', {
    method: 'POST',
    body: json({ file: { display_name: 'cutroom' } }),
    headers: { 'x-goog-upload-protocol': 'resumable', 'x-goog-upload-command': 'start', 'x-goog-upload-header-content-length': String(sizeBytes), 'x-goog-upload-header-content-type': mime },
  });
  const stored = await http.give(opened.headers.get('x-goog-upload-url') ?? '', await fileBody(path, mime), { 'x-goog-upload-offset': '0', 'x-goog-upload-command': 'upload, finalize' }, 'POST');
  let { file } = parse<{ file: { name: string; uri: string; state: string; error?: unknown } }>(stored);
  for (let looks = 0; file.state === 'PROCESSING' && looks < 200; looks++) {
    await http.pause(2000);
    file = await http.get(`/v1beta/${file.name}`);
  }
  if (file.state !== 'ACTIVE') throw http.failure(file.error, 'input');
  return file.uri;
}

const block = async (http: VendorHttp, type: 'image' | 'video' | 'audio', file: PreparedFile) => ({
  type,
  ...(file.sizeBytes > INLINE ? { uri: await upload(http, file) } : { data: (await readFile(file.path)).toString('base64') }),
  mime_type: file.mime,
});

/** Several pictures share the room that one request has. */
async function pictures(task: Task, spare = 0): Promise<PreparedFile[]> {
  const { image, endImage, references } = task.inputs;
  const assets = [image, endImage, ...references].flatMap((asset) => asset ?? []);
  return Promise.all(assets.map((asset) => task.picture(asset, { maxBytes: Math.floor(INLINE / (assets.length + spare)) })));
}

const text = (words: string) => ({ type: 'text', text: words });

// ---------------------------------------------------------------------------------------------------------------------
// Pictures

const IMAGE = 'gemini-nano-banana-3';
const IMAGE_PRICE: Record<string, number> = { '1K': 0.0336, '2K': 0.0504, '4K': 0.113, '8K': 0.3402 };
const imageRate = ({ params }: Ask): number => IMAGE_PRICE[String(params.resolution)]!;
const role = (name: 'base_image' | 'mask') => ({ annotations: [{ type: 'image_metadata', reference_type: name }] });

async function image(task: Task): Promise<Made> {
  const { http, prompt, params, inputs } = task;
  const media = await ask(
    task,
    'image',
    async () => {
      const files = await pictures(task, inputs.mask ? 1 : 0);
      const input: object[] = await Promise.all(files.map((file) => block(http, 'image', file)));
      if (inputs.mask) input.splice(0, 1, { ...input[0], ...role('base_image') }, { ...(await block(http, 'image', await task.mask(files[0]!))), ...role('mask') });
      return {
        model: IMAGE,
        input: [...input, text(prompt)],
        response_format: { type: 'image', mime_type: 'image/png', background: params.background, image_size: params.resolution, ...(params.aspect !== 'auto' && { aspect_ratio: params.aspect }) },
      };
    },
    (made) => keep(task, results(http, made, 'image'), 'png'),
  );
  return { media, ...(params.background === 'transparent' && { patch: { hasAlpha: true } }) };
}

const upscale = async (task: Task): Promise<Made> => ({
  media: await ask(
    task,
    'image',
    async () => ({
      model: IMAGE,
      // The picture alone: with a text or a shape beside it the request is turned down.
      input: [await block(task.http, 'image', await task.picture(task.inputs.image!, { maxSide: 4096, maxBytes: INLINE }))],
      response_format: { type: 'image', mime_type: 'image/png', image_size: task.params.resolution },
      generation_config: { image_config: { task: 'upscale' } },
    }),
    (made) => keep(task, results(task.http, made, 'image'), 'png'),
  ),
});

const imageSettings = (shape: string, shapes: string[]) => [
  aspect(shape, shapes),
  resolution('2K', ['1K', '2K', '4K'], '1K is a little soft in a full HD video.'),
  oneOf('background', 'Background', 'opaque', [['opaque', 'Normal'], ['transparent', 'See-through'], ['auto', 'Let it decide']]),
];

// ---------------------------------------------------------------------------------------------------------------------
// Video

const VIDEO_PRICE: Record<string, number> = { '360p': 0.023, '720p': 0.07, '1080p': 0.104, '4k': 0.209 };
const videoRate = ({ params }: Ask): number => VIDEO_PRICE[String(params.resolution)]!;
const VIDEO_COST: Model['price'] = { unit: 'second', usd: 0.07, note: 'at 720p; 1080p costs $0.10, 4K $0.21' };
const VIDEO_LINES = resolution('1080p', ['360p', '720p', '1080p', '4k'], '360p is only for cheap tries.');

/** `why` explains an empty result better than "content rules" does. */
async function video(task: Task, input: () => Promise<unknown>, format: object, why?: string): Promise<Made> {
  const { http, params } = task;
  const { id } = await task.once('job', async (send) => {
    const body = json({ model: 'gemini-omni-1.2-flash', input: await input(), response_format: { type: 'video', resolution: params.resolution, ...format }, background: true, stream: false });
    return { id: parse<Interaction>(await send(INTERACTIONS, { body, timeoutMs: 600_000 })).id.replace(/^interactions\//, '') };
  });
  task.onStop(async (calm) => {
    await calm.call(`${INTERACTIONS}/${id}/cancel`, { method: 'POST', body: json({}) });
    return false; // It stops, but nothing says that the part made so far is free.
  });
  const made = await task.poll(
    async () => {
      task.progress(null, 'Google is working on it');
      const now = await http.get<Interaction>(`${INTERACTIONS}/${id}`, { stream: false });
      return now.status === 'completed' || now.error || ENDED_BADLY.has(now.status ?? '') ? results(http, now, 'video', why) : null;
    },
    { first: 5, factor: 1.5, slowest: 30, limit: 15 * 60 },
  );
  return { media: await keep(task, made, 'mp4') };
}

/** Pictures are told apart by what the text says about them. */
const film = (words: (task: Task) => string) => (task: Task) =>
  video(
    task,
    async () => {
      const files = await pictures(task);
      return files.length ? [...(await Promise.all(files.map((file) => block(task.http, 'image', file)))), text(words(task))] : words(task);
    },
    { aspect_ratio: task.params.aspect, duration: `${task.params.seconds}s`, delivery: 'uri' },
  );

const fromText = film(({ prompt, inputs }) => (inputs.references.length ? `${prompt}\nDo not use the reference images as literal starting frames.` : prompt));
const fromFrames = film(({ prompt, inputs }) => `${inputs.endImage ? 'Use the first image as the starting frame and the second image as the final frame.' : 'Use this image as the starting frame.'} ${prompt}`);

/** Delivered inside the answer: links to edited footage are reported not to work. */
const editVideo = (task: Task) =>
  video(
    task,
    async () => [await block(task.http, 'video', await task.clip({ maxSide: 1280 })), text(`${task.prompt}\nKeep everything else the same.`)],
    { delivery: 'inline' },
    'Google does not edit uploaded footage in the EU, Switzerland, the UK and some US states. Elsewhere it usually means that its content rules stopped it.',
  );

// ---------------------------------------------------------------------------------------------------------------------
// Sound

/** Voices and how they sound, in the words of Google's own guide where it has any. */
export const GEMINI_VOICES = oneOf('voiceId', 'Voice', 'Kore', [
  ['Kore', 'Kore, firm'], ['Puck', 'Puck, upbeat'], ['Charon', 'Charon, informative'], ['Aoede', 'Aoede, breezy'], ['Fenrir', 'Fenrir, excitable'], ['Sulafat', 'Sulafat, warm'], ['Enceladus', 'Enceladus, breathy'], ['Algenib', 'Algenib, gravelly'], ['Gacrux', 'Gacrux, mature'],
  'Zephyr', 'Leda', 'Orus', 'Callirrhoe', 'Autonoe', 'Iapetus', 'Umbriel', 'Algieba', 'Despina', 'Erinome', 'Rasalgethi', 'Laomedeia', 'Achernar', 'Alnilam', 'Schedar', 'Pulcherrima', 'Achird', 'Zubenelgenubi', 'Vindemiatrix', 'Sadachbia', 'Sadaltager',
]);

const SOUNDS: [RegExp, string][] = [
  [/\[(laugh(s|ing|ter)?)\]/gi, '<laugh>'], [/\[chuckles?\]/gi, '<chuckle>'], [/\[sighs?\]/gi, '<sigh>'], [/\[gasps?\]/gi, '<gasp>'], [/\[long pause\]/gi, '<long pause>'], [/\[(short )?pause\]/gi, '<short pause>'],
];
/** Scripts written for ElevenLabs have their directions in square brackets, and Gemini would read those out. */
export const geminiScript = (script: string): string => withoutDirections(SOUNDS.reduce((out, [tag, sound]) => out.replace(tag, sound), script));

/** Google announced twice the price from this day on. */
const NEW_SPEECH_PRICE = Date.UTC(2027, 0, 1);
const speechRate = (): number => (Date.now() < NEW_SPEECH_PRICE ? 0.0135 : 0.027);
const CHARACTERS_PER_MINUTE = 900;

async function speak(task: Task): Promise<Made> {
  const { http, prompt, params, ffmpeg, signal } = task;
  const speech = await ask(
    task,
    'speech',
    () => ({
      model: 'gemini-3.8-flash-tts',
      input: [{ ...text(geminiScript(prompt)), ...(params.style && { annotations: [{ type: 'speech_metadata', style: params.style }] }) }],
      response_format: { type: 'audio' },
      generation_config: { speech_config: [{ voice: params.voiceId }] },
    }),
    async (made) => {
      const file = await keep(task, results(http, made, 'audio'), 'wav');
      if ((await readFile(file.path)).subarray(0, 4).toString('latin1') === 'RIFF') return file;
      // Bare samples without a header.
      const path = task.temp('wav');
      await ffmpeg.run(['-ar', '24000', '-ac', '1', ...fromUs(file.path, 's16le'), path], { signal });
      return { path };
    },
  );
  return { media: speech, units: (await described(ffmpeg, speech.path, 'audio/wav')).duration / 60 };
}

const time = (offset = ''): number => Number.parseFloat(offset) || 0;

const transcriber: Model = {
  id: 'google/gemini-transcribe-1', provider: 'google', capability: 'transcribe', name: 'Gemini Transcribe', tier: 'standard', isDefault: true, needsPrompt: false, inputs: { required: ['audio'], optional: [] },
  about: 'Tells up to eight speakers apart, with word times, for about the price of Scribe v3. Recordings longer than 15 minutes are sent in pieces.',
  params: [LANGUAGE], vocabulary: true, voicesApart: true, price: { unit: 'minute', usd: 0.0032 }, pieceSeconds: 900,
  listen: (task, file) =>
    ask(
      task,
      'words',
      async () => ({
        model: 'gemini-transcribe-1',
        input: [await block(task.http, 'audio', file)],
        generation_config: {
          transcription_config: {
            mode: { type: 'verbatim', timestamp_granularities: ['word'], diarization_mode: 'speaker' },
            ...(languageOf(task.params) && { language_codes: [languageOf(task.params)] }),
            ...(task.vocabulary.length && { custom_vocabulary: task.vocabulary }),
          },
        },
      }),
      (made) => {
        const blocks = results(task.http, made, 'text', 'There may be no speech in this recording.');
        const spoken = blocks.map(({ text: full = '', annotations = [] }) => ({ full, words: annotations.filter((a) => a.type === 'word_info' && a.text?.trim()) }));
        return {
          language: spoken.flatMap(({ words }) => words.map((w) => w.language_code)).find(Boolean)?.split('-')[0] ?? languageOf(task.params) ?? 'und',
          // The timed words have no punctuation. It is in the text beside them.
          words: nameSpeakers(spoken.flatMap(({ full, words }) => withPunctuation(full, words.map((w) => ({ text: w.text!.trim(), start: time(w.start_offset), end: time(w.end_offset), ...(w.speaker && { speaker: w.speaker }) }))))),
        };
      },
    ),
};

interface GeminiVoice {
  id?: string;
  display_name?: string;
  description?: string;
  gender?: string;
  accent?: string;
  persona?: string;
  context?: string;
  language_code?: string;
}

async function voices(http: VendorHttp): Promise<Voice[]> {
  const out: Voice[] = [];
  for (let token: string | undefined, page = 0; page < 5; page++) {
    const reply = await http.get<{ voices?: GeminiVoice[]; next_page_token?: string }>('/v1beta/voices', { page_size: 200, page_token: token });
    for (const { id, display_name: name, description, language_code: language, ...rest } of reply.voices ?? []) {
      if (!id) continue;
      const labels = Object.fromEntries((['gender', 'accent', 'persona', 'context'] as const).flatMap((key) => (rest[key] ? [[key, rest[key]]] : [])));
      out.push({ id, provider: 'google', name: name || id, about: description || Object.values(labels).join(', ') || 'no description', labels, ...(language && { languages: [language] }) });
    }
    token = reply.next_page_token;
    if (!token) break;
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------

const FRAMES: ModelInputs = { required: ['image'], optional: ['endImage'] };

export const google: Vendor = {
  id: 'google',
  name: 'Google Gemini',
  unlocks: 'Pictures, product scenes, short videos with sound, voices, music and transcription',
  keyUrl: 'https://aistudio.google.com/apikey',
  keyHint: 'AIza…',
  dashboard: 'https://aistudio.google.com/usage',
  env: ['GEMINI_API_KEY', 'GOOGLE_API_KEY'],
  slots: 4,
  connect: (key) => ({ bases: [vendorUrl('google', 'https://generativelanguage.googleapis.com')], headers: { 'x-goog-api-key': key } }),
  async test(http) {
    await http.get('/v1beta/models', { pageSize: 1 });
    return 'The key works. Pictures, video and music also need billing to be switched on in Google AI Studio.';
  },
  voices,
  models: [
    {
      id: 'google/nano-banana-3', provider: 'google', capability: 'text-to-image', name: 'Nano Banana 3', tier: 'best', isDefault: true, needsPrompt: true, inputs: NOTHING,
      about: 'Believable photos and exact text, quick, and up to 4K. Can leave the background see-through.',
      params: imageSettings('9:16', ASPECTS), price: { unit: 'image', usd: 0.0504, note: 'at 2K; 4K costs $0.11' }, rate: imageRate, run: image,
    },
    {
      id: 'google/nano-banana-3-edit', provider: 'google', capability: 'edit-image', name: 'Nano Banana 3, edit', tier: 'best', isDefault: true, needsPrompt: true, inputs: { required: ['image'], optional: ['references', 'mask'], maxReferences: 12 },
      about: 'Changes one thing and leaves the rest alone, keeps faces and products recognisable, and combines several pictures. Check small print on labels.',
      params: imageSettings('auto', ['auto', ...ASPECTS]), price: { unit: 'image', usd: 0.0504, note: 'at 2K; 4K costs $0.11' }, rate: imageRate, run: image,
    },
    {
      id: 'google/nano-banana-3-upscale', provider: 'google', capability: 'upscale-image', name: 'Nano Banana 3, enlarge', tier: 'standard', isDefault: true, needsPrompt: false, inputs: { required: ['image'], optional: [] },
      about: 'Makes a small picture large and sharp by adding likely detail. Compare labels and faces with the original.',
      params: [resolution('4K', ['2K', '4K'])], price: { unit: 'image', usd: 0.113, note: 'at 4K; 2K costs $0.05' }, rate: imageRate, run: upscale,
    },
    {
      id: 'google/omni-1.2-text-to-video', provider: 'google', capability: 'text-to-video', name: 'Gemini Omni 1.2', tier: 'standard', isDefault: true, needsPrompt: true, inputs: { required: [], optional: ['references'], maxReferences: 6 },
      about: 'Good looking clips with sound at a fair price. Likes to cut between several shots, so write “one continuous shot” if you want one. Only upright and wide.',
      params: [aspect('9:16', ['9:16', '16:9']), seconds(6, 3, 15), VIDEO_LINES], price: VIDEO_COST, rate: videoRate, run: fromText,
    },
    {
      id: 'google/omni-1.2-image-to-video', provider: 'google', capability: 'image-to-video', name: 'Gemini Omni 1.2', tier: 'standard', isDefault: true, needsPrompt: true, inputs: FRAMES,
      about: 'Starts from your picture, and can end on a second one. With sound. Describe the movement, and write “one continuous shot” to keep it from cutting.',
      params: [aspect('9:16', ['9:16', '16:9']), seconds(6, 3, 15), VIDEO_LINES], price: VIDEO_COST, rate: videoRate, run: fromFrames,
      check({ inputs, params }) {
        if (inputs.endImage && Number(params.seconds) > 10) throw new ServerError('invalid', 'With an end picture, Gemini Omni makes at most 10 seconds.', 'Make it shorter, or leave the end picture out.', 422);
      },
    },
    {
      id: 'google/omni-1.2-edit', provider: 'google', capability: 'edit-video', name: 'Gemini Omni 1.2, edit', tier: 'standard', isDefault: true, needsPrompt: true, inputs: { required: ['video'], optional: [] },
      about: 'Changes something in a short clip from a sentence. Not available for your own footage in the EU, Switzerland, the UK and some US states.',
      params: [...RANGE, resolution('720p', ['720p', '1080p'])], price: VIDEO_COST, rate: videoRate, limits: { length: [1, 10] }, run: editVideo,
    },
    {
      id: 'google/gemini-3.8-flash-tts', provider: 'google', capability: 'voiceover', name: 'Gemini 3.8 Speech', tier: 'standard', isDefault: true, needsPrompt: true, inputs: NOTHING,
      about: 'Lively voices for about a cent a minute. Describe the delivery in your own words, and add <laugh> or <short pause> in the text. Caption times are estimated.',
      params: [line('voiceId', 'Voice', 'Kore', 'Kore, Puck, Zephyr or any other Gemini voice.'), line('style', 'Delivery', '', 'For example “confident, quick, a little playful”.')],
      price: { unit: 'minute', usd: 0.0135, note: 'twice as much from 1 January 2027' }, rate: speechRate, units: ({ prompt }) => prompt.length / CHARACTERS_PER_MINUTE, limits: { prompt: 20_000 }, run: speak,
    },
    transcriber,
    {
      id: 'google/lyria-4', provider: 'google', capability: 'music', name: 'Lyria 4', tier: 'standard', isDefault: true, needsPrompt: true, inputs: NOTHING,
      about: 'A whole song for ten cents, with or without singing. The length is only roughly what you ask for, and never under about 45 seconds.',
      params: [seconds(60, 45, 300), flag('instrumental', 'No singing', true)], price: { unit: 'item', usd: 0.1 },
      run: async (task) => ({
        media: await ask(
          task,
          'music',
          () => ({ model: 'lyria-4', input: `${task.prompt}\nLength: ${task.params.seconds} seconds.${task.params.instrumental ? ' Instrumental only.' : ''}`, response_format: { type: 'audio' } }),
          (made) => keep(task, results(task.http, made, 'audio'), 'mp3'),
        ),
      }),
    },
  ],
};
