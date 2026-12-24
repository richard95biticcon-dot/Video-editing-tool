/**
 * Google Gemini: everything goes through "interactions". Quick work is answered at once, a video is asked for again and
 * again. A finished answer may be empty, which is how Google turns something down, and thoughts can hold draft pictures.
 */
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { z } from 'zod';
import { No, Queue, check, newId, readJson, type Call, type Host, type StandIn } from './kit';
import { frame, heard, lines, spoken, type Size } from './media';

const Text = z.strictObject({ type: z.literal('text'), text: z.string().min(1), annotations: z.array(z.strictObject({ type: z.literal('speech_metadata'), style: z.string().optional(), speaker: z.string().optional() })).optional() });
const media = <T extends string>(type: T, mime: RegExp) =>
  z
    .strictObject({ type: z.literal(type), data: z.string().min(1).optional(), uri: z.url().optional(), mime_type: z.string().regex(mime), annotations: z.array(z.strictObject({ type: z.literal('image_metadata'), reference_type: z.enum(['base_image', 'mask']) })).optional() })
    .refine((b) => !!b.data !== !!b.uri, 'Send either data or uri.');
const Image = media('image', /^image\/(png|jpeg|webp)$/);
const Video = media('video', /^video\//);
const Audio = media('audio', /^audio\//);
type Media = z.infer<typeof Image> | z.infer<typeof Video> | z.infer<typeof Audio>;

const SHAPES = ['1:1', '2:3', '3:2', '3:4', '4:3', '4:5', '5:4', '9:16', '16:9', '21:9', '1:4', '4:1', '1:8', '8:1'] as const;
/** Pixels in a picture of this size, whatever its shape. */
const AREA = { '1K': 1008 ** 2, '2K': 2040 ** 2, '4K': 4080 ** 2, '8K': 8160 ** 2 };
const Picture = z.strictObject({
  model: z.literal('gemini-nano-banana-3'), input: z.array(Image.or(Text)).min(1).max(15),
  response_format: z
    .strictObject({ type: z.literal('image'), mime_type: z.enum(['image/png', 'image/jpeg']).optional(), background: z.enum(['auto', 'transparent', 'opaque']).optional(), aspect_ratio: z.enum(SHAPES).optional(), image_size: z.enum(['1K', '2K', '4K', '8K']).optional() })
    .refine((f) => f.background !== 'transparent' || f.mime_type !== 'image/jpeg', 'A transparent background needs image/png.'),
  generation_config: z.strictObject({ image_config: z.strictObject({ task: z.literal('upscale') }) }).optional(),
});
const Film = z.strictObject({
  model: z.literal('gemini-omni-1.2-flash'), input: z.string().min(1).or(z.array(z.union([Image, Video, Text])).min(1)), background: z.literal(true), stream: z.literal(false).optional(),
  response_format: z.strictObject({ type: z.literal('video'), aspect_ratio: z.enum(['16:9', '9:16']).optional(), duration: z.string().regex(/^([3-9]|1[0-5])s$/).optional(), resolution: z.enum(['360p', '720p', '1080p', '4k']).optional(), delivery: z.enum(['inline', 'uri']).optional() }),
});
const Speech = z.strictObject({
  model: z.enum(['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts']), input: z.array(Text).length(1), response_format: z.strictObject({ type: z.literal('audio') }),
  generation_config: z.strictObject({ speech_config: z.array(z.strictObject({ voice: z.string().min(1), speaker: z.string().optional() })).length(1) }),
});
const Listening = z.strictObject({
  model: z.literal('gemini-transcribe-1'), input: z.array(Audio).length(1),
  generation_config: z.strictObject({
    transcription_config: z.strictObject({ mode: z.strictObject({ type: z.literal('verbatim'), timestamp_granularities: z.tuple([z.literal('word')]), diarization_mode: z.literal('speaker').optional() }), language_codes: z.array(z.string()).min(1).optional(), custom_vocabulary: z.array(z.string()).optional() }),
  }),
});
const Song = z.strictObject({ model: z.literal('lyria-4'), input: z.string().min(1), response_format: z.strictObject({ type: z.literal('audio') }) });
const REQUESTS: Record<string, z.ZodType> = {
  'gemini-nano-banana-3': Picture, 'gemini-omni-1.2-flash': Film, 'gemini-3.8-flash-tts': Speech, 'gemini-3.8-flash-lite-tts': Speech, 'gemini-transcribe-1': Listening, 'lyria-4': Song,
};

const VOICES = [
  { id: 'Kore', display_name: 'Kore', description: 'Firm and clear', gender: 'female', language_code: 'en-US' },
  { id: 'Puck', display_name: 'Puck', description: 'Upbeat', gender: 'male', language_code: 'en-US' },
  { id: 'Sulafat', display_name: 'Sulafat', gender: 'female', persona: 'warm', context: 'advertising', language_code: 'en-US' },
];

const ERRORS = {
  key: [400, 'INVALID_ARGUMENT', 'API key not valid. Please pass a valid API key.'], plan: [403, 'PERMISSION_DENIED', 'The caller does not have permission.'], credit: [429, 'RESOURCE_EXHAUSTED', 'You exceeded your current quota, please check your plan and billing details.'],
  busy: [429, 'RESOURCE_EXHAUSTED', 'Resource has been exhausted (e.g. check quota).'], refused: [400, 'INVALID_ARGUMENT', 'The request was blocked by the safety system.'], input: [400, 'INVALID_ARGUMENT', 'Request contains an invalid argument.'], gone: [404, 'NOT_FOUND', 'Requested entity was not found.'], broken: [500, 'INTERNAL', 'An internal error has occurred.'],
} as const;

export function google(host: Host): StandIn {
  const { studio } = host;
  const queue = new Queue<object>(host);
  const files = new Map<string, { path?: string; type: string; looks: number }>();
  const slots = new Map<string, { id: string; size: number }>();
  const keep = (path: string, type: string): string => {
    const id = newId(6);
    files.set(id, { path, type, looks: 9 });
    return id;
  };
  const uri = (id: string) => `${host.url}/google/v1beta/files/${id}`;

  const open = async ({ data, uri: at, mime_type: type }: Media): Promise<string> => {
    if (data) return host.keep(Buffer.from(data, 'base64'), type);
    const file = files.get(/\/files\/(\w+)$/.exec(at!)?.[1] ?? '');
    if (!file?.path || file.looks < 2) throw new No('input', 'The file is not in an ACTIVE state and usage is not allowed.', 'input');
    return file.path;
  };
  const block = async (type: string, path: string, mime: string) => ({ type, data: (await readFile(path)).toString('base64'), mime_type: mime });
  const answer = (model: string, content: object[], thoughts: object[] = []) => ({
    id: `int-${newId(6)}`, object: 'interaction', status: 'completed', model, steps: [{ type: 'thought', content: [{ type: 'text', text: 'Thinking about it.' }, ...thoughts] }, { type: 'model_output', content }],
    usage: { total_tokens: 1200, total_input_tokens: 100, total_output_tokens: 1000, total_thought_tokens: 100 },
  });
  const wordsOf = (input: string | (Media | z.infer<typeof Text>)[]) => (typeof input === 'string' ? input : input.map((b) => (b.type === 'text' ? b.text : '')).join(' ')).trim();
  const partsOf = (input: string | (Media | z.infer<typeof Text>)[]) => (typeof input === 'string' ? [] : input.filter((b): b is Media => b.type !== 'text'));

  async function picture({ model, input, response_format: format, generation_config: config }: z.infer<typeof Picture>) {
    const [words, given] = [wordsOf(input), partsOf(input)];
    const paths = await Promise.all(given.map(open));
    const area = AREA[format.image_size ?? '1K'];
    const sized = ({ width, height }: Size): Size => ({ width: Math.round(Math.sqrt((area * width) / height)), height: Math.round(Math.sqrt((area * height) / width)) });
    if (config) {
      if (given.length !== 1 || words || format.aspect_ratio) throw new No('input', 'Upscaling takes one image, without text and without aspect_ratio.', 'input');
      const { width, height } = await studio.facts(paths[0]!);
      return answer(model, [await block('image', await studio.enlarge(paths[0]!, Math.max(1, sized({ width, height }).width / width)), 'image/png')]);
    }
    if (!words) throw new No('input', 'A text prompt is required.', 'input');
    const roles = given.map((b) => b.annotations?.[0]?.reference_type);
    const mask = roles.indexOf('mask');
    if (mask >= 0) {
      const [base, hole] = await Promise.all([studio.facts(paths[roles.indexOf('base_image')] ?? ''), studio.facts(paths[mask]!)]);
      if (base.width !== hole.width || base.height !== hole.height) throw new No('input', 'The mask must have the same size as the base image.', 'input');
    }
    const clear = format.background === 'transparent';
    const size = sized(format.aspect_ratio ? frame(format.aspect_ratio, 1000) : paths[0] ? await studio.facts(paths[0]) : { width: 1, height: 1 });
    const draft = await block('image', await studio.picture({ width: 64, height: 64 }, 'Draft'), 'image/png');
    return answer(model, [await block('image', paths[0] ? await studio.repaint(paths[0], words, size, clear) : await studio.picture(size, words, clear), 'image/png')], [draft]);
  }

  async function film({ model, input, response_format: format }: z.infer<typeof Film>) {
    const [words, given] = [wordsOf(input), partsOf(input)];
    const paths = await Promise.all(given.map(open));
    const seconds = Number.parseInt(format.duration ?? '10s', 10);
    const clip = given.findIndex((b) => b.type === 'video');
    let made: string;
    if (clip >= 0) {
      if (format.aspect_ratio) throw new No('input', 'aspect_ratio is not supported for video editing.', 'response_format.aspect_ratio');
      if ((await studio.facts(paths[clip]!)).seconds > 10.1) throw new No('input', 'The input video must be at most 10 seconds long.', 'input');
      made = await studio.refilm(paths[clip]!, { words });
    } else {
      if (given.length > 6) throw new No('input', 'At most 6 images are supported.', 'input');
      made = await studio.film(frame(format.aspect_ratio ?? '16:9', lines(format.resolution ?? '720p')), seconds, { words, still: paths[0], last: words.includes('as the final frame') ? paths[1] : undefined });
    }
    if (words.includes('mock:empty')) return answer(model, []);
    const content = format.delivery === 'uri' ? { type: 'video', uri: `${uri(keep(made, 'video/mp4'))}:download?alt=media`, mime_type: 'video/mp4' } : await block('video', made, 'video/mp4');
    return answer(model, [content]);
  }

  async function transcript({ model, input }: z.infer<typeof Listening>) {
    const words = heard((await studio.facts(await open(input[0]!))).seconds);
    const text = words.map((w) => w.text).join(' ');
    let at = 0;
    const annotations = words.map(({ text: word, start, end, speaker }) => {
      const bare = word.replace(/[.,?!]/g, '');
      const from = text.indexOf(word, at);
      at = from + word.length;
      return { type: 'word_info', text: bare, start_offset: `${start.toFixed(3)}s`, end_offset: `${end.toFixed(3)}s`, speaker: `spk:${speaker}`, start_index: from, end_index: from + bare.length };
    });
    return answer(model, [{ type: 'text', text, annotations }]);
  }

  async function interact(call: Call): Promise<object> {
    const body = readJson(call, z.looseObject({ model: z.string() }));
    switch (body.model) {
      case 'gemini-nano-banana-3':
        return picture(check(Picture, body));
      case 'gemini-omni-1.2-flash': {
        const wanted = check(Film, body);
        const id = `int-${newId(6)}`;
        queue.start(call, () => film(wanted), id);
        return { id, object: 'interaction', status: 'in_progress', model: body.model };
      }
      case 'gemini-3.8-flash-tts':
      case 'gemini-3.8-flash-lite-tts': {
        const { input, generation_config: config } = check(Speech, body);
        if (!VOICES.some((v) => v.id === config.speech_config[0]!.voice)) throw new No('input', `Voice ${config.speech_config[0]!.voice} was not found.`, 'generation_config.speech_config');
        return answer(body.model, [await block('audio', (await studio.speech(spoken(input[0]!.text), 'wav')).path, 'audio/wav')]);
      }
      case 'gemini-transcribe-1':
        return transcript(check(Listening, body));
      case 'lyria-4': {
        const { input } = check(Song, body);
        const seconds = Math.max(45, Number(/(\d+) seconds/.exec(input)?.[1] ?? 60));
        return answer(body.model, [{ type: 'text', text: '[Intro] [Verse] [Outro]' }, await block('audio', await studio.music(input, seconds), 'audio/mpeg')]);
      }
      default:
        throw new No('gone', `Model ${body.model} is not found for API version v1beta.`);
    }
  }

  return {
    key: ({ headers }) => headers.get('x-goog-api-key'),
    say(no) {
      const [code, status, words] = ERRORS[no.trouble];
      return { status: code, body: { error: { code, message: [no.field, no.message || words].filter(Boolean).join(': '), status } } };
    },
    takes: (_, { model }) => REQUESTS[String(model)],
    routes: [
      { on: 'GET', path: /^\/v1beta\/models$/, answer: () => ({ body: { models: Object.keys(REQUESTS).map((name) => ({ name: `models/${name}`, displayName: name })) } }) },
      { on: 'GET', path: /^\/v1beta\/voices$/, answer: () => ({ body: { voices: VOICES } }) },
      { on: 'POST', path: /^\/v1beta\/interactions$/, paid: 'now', answer: async (call) => ({ body: await interact(call) }) },
      {
        on: 'GET', path: /^\/v1beta\/interactions\/([\w-]+)$/,
        answer({ found: [id = ''] }) {
          const now = queue.look(id);
          const base = { id, object: 'interaction', model: 'gemini-omni-1.2-flash' };
          if (now.stage === 'done') return { body: { ...now.value, ...base } };
          if (now.stage === 'failed') return { body: { ...base, status: 'failed', error: { code: now.no.trouble === 'refused' ? 'content_policy' : 'internal', message: now.no.message } } };
          return { body: { ...base, status: now.stage === 'stopped' ? 'cancelled' : now.stage === 'waiting' ? 'queued' : 'in_progress' } };
        },
      },
      {
        on: 'POST', path: /^\/v1beta\/interactions\/([\w-]+)\/cancel$/,
        answer({ found: [id = ''] }) {
          if (queue.stop(id) === 'late') throw new No('input', 'The interaction has already finished.');
          return { body: { id, object: 'interaction', status: 'cancelled' } };
        },
      },
      {
        on: 'POST', path: /^\/upload\/v1beta\/files$/,
        answer(call) {
          readJson(call, z.strictObject({ file: z.strictObject({ display_name: z.string() }) }));
          const header = (name: string) => call.headers.get(`x-goog-upload-${name}`);
          if (header('protocol') !== 'resumable' || header('command') !== 'start') throw new No('input', 'Unknown upload protocol.');
          const id = newId(6);
          files.set(id, { type: header('header-content-type') ?? '', looks: 0 });
          const slot = newId(8);
          slots.set(slot, { id, size: Number(header('header-content-length')) });
          return { headers: { 'x-goog-upload-url': `${host.url}/google/upload/slots/${slot}?upload_protocol=resumable` }, body: {} };
        },
      },
      {
        on: 'POST', path: /^\/upload\/slots\/(\w+)$/, signed: true,
        async answer({ found: [slot = ''], headers, body }) {
          const { id = '', size } = slots.get(slot) ?? {};
          const file = files.get(id);
          if (!file || headers.get('x-goog-upload-command') !== 'upload, finalize' || headers.get('x-goog-upload-offset') !== '0') throw new No('input', 'Upload is not in progress.');
          if (body.length !== size) throw new No('input', `Expected ${size} bytes and got ${body.length}.`);
          file.path = await host.keep(body, file.type);
          return { body: { file: { name: `files/${id}`, uri: uri(id), mimeType: file.type, sizeBytes: String(size), state: 'PROCESSING' } } };
        },
      },
      {
        on: 'GET', path: /^\/v1beta\/files\/(\w+)$/,
        answer({ found: [id = ''] }) {
          const file = files.get(id);
          if (!file) throw new No('gone', '');
          return { body: { name: `files/${id}`, uri: uri(id), mimeType: file.type, state: ++file.looks < 2 ? 'PROCESSING' : 'ACTIVE' } };
        },
      },
      {
        on: 'GET', path: /^\/v1beta\/files\/(\w+):download$/,
        async answer({ found: [id = ''], query }) {
          const file = files.get(id);
          if (!file?.path || query.get('alt') !== 'media') throw new No('gone', '');
          return { headers: { 'content-type': file.type, 'content-disposition': `attachment; filename="${basename(file.path)}"` }, body: await readFile(file.path) };
        },
      },
    ],
  };
}
