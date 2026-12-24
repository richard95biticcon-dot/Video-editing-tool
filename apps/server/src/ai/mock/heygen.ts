/** HeyGen: files, talking people, lip-sync, cut-outs and voices. It answers a request it has seen before with the first job. */
import { z } from 'zod';
import { No, Queue, Repeats, newId, readForm, readJson, type Answer, type Call, type Host, type StandIn } from './kit';
import { frame, lines, spoken } from './media';

const id = z.string().min(1);
const File = z.strictObject({ type: z.literal('asset_id'), asset_id: id });
const ENGINES = { 'heygen-avatar-6': ['1080p', '2k'], 'heygen-avatar-6-turbo': ['1080p', '2k'], avatar_v: ['720p', '1080p'], avatar_iv: ['720p', '1080p'], avatar_iii: ['720p', '1080p', '4k'] } as const;
type Engine = keyof typeof ENGINES;
const shared = {
  engine: z.strictObject({ type: z.enum(Object.keys(ENGINES) as [Engine, ...Engine[]]), motion_expressiveness: z.enum(['default', 'less']).optional() }),
  aspect_ratio: z.enum(['16:9', '9:16', '4:5', '5:4', '1:1', 'auto']).optional(), resolution: z.enum(['720p', '1080p', '2k', '4k']).optional(), output_format: z.enum(['mp4', 'webm']).optional(), title: z.string().optional(),
};
const Film = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('avatar'), avatar_id: id, script: z.string().min(1).max(5000).optional(), voice_id: id.optional(), audio_asset_id: id.optional(), ...shared }).refine((f) => !!f.script !== !!f.audio_asset_id, 'Provide either script or audio, not both.'),
  z.strictObject({ type: z.literal('image'), image: File, audio_asset_id: id, motion_prompt: z.string().optional(), ...shared }),
]);
const flag = z.boolean().optional();
const Lips = z.strictObject({ video: File, audio: File, mode: z.enum(['speed', 'precision']), title: z.string().optional(), enable_dynamic_duration: flag, disable_music_track: flag, enable_speech_enhancement: flag, enable_watermark: flag });
const CutOut = z.strictObject({ video: File, layers: z.array(z.enum(['foreground', 'mask', 'background'])).min(1), request_id: id.optional(), title: z.string().optional() });
const Speech = z.strictObject({
  text: z.string().min(1).max(5000), voice_id: id, speed: z.number().min(0.5).max(2).optional(), language: z.string().optional(),
  output_format: z.strictObject({ encoding: z.enum(['mp3', 'wav', 'pcm']), sample_rate_hertz: z.literal([16_000, 22_050, 24_000, 44_100, 48_000]), bitrate_bps: z.literal([64_000, 128_000, 192_000]).optional() }).optional(),
});
const Large = z.strictObject({ filename: id, content_type: id, size_bytes: z.int().positive() });

const PEOPLE = ['Abigail', 'Marcus', 'Imani', 'Silas', 'Noor', 'Tomas', 'Yuki', 'Greta'];
const PLACES = ['Kitchen', 'Office', 'Studio', 'Garden', 'Shop', 'Street', 'Gym'];
/** More than fit on one page of the list. The first few show that not everybody can be filmed with every engine. */
const LOOKS = PLACES.flatMap((place, p) =>
  PEOPLE.map((name, i) => ({
    id: `look_${name.toLowerCase()}_${place.toLowerCase()}`, name: `${name} in ${place}`, avatar_type: 'studio_avatar', group_id: `group_${name.toLowerCase()}`, default_voice_id: i % 2 ? 'voice_ivan' : 'voice_mia', gender: i % 2 ? 'male' : 'female', preferred_orientation: p % 2 ? 'landscape' : 'portrait',
    supported_api_engines: p === 0 && i === 1 ? ['avatar_iii'] : p === 0 && i === 2 ? ['avatar_iv'] : ['avatar_iv', 'heygen-avatar-6-turbo'],
  })),
);
const VOICES = [
  { voice_id: 'voice_own', name: 'My voice', language: 'English', gender: 'female', type: 'private' }, { voice_id: 'voice_mia', name: 'Mia', language: 'English', gender: 'female', type: 'public' },
  { voice_id: 'voice_ivan', name: 'Ivan', language: 'English', gender: 'male', type: 'public' }, { voice_id: 'voice_lea', name: 'Léa', language: 'French', gender: 'female', type: 'public' },
];

const ERRORS = {
  key: [401, 'unauthorized', 'invalid API key'], plan: [400, 'resolution_not_allowed', 'Your current plan does not support this.'], credit: [402, 'insufficient_credit', 'Insufficient credit. Please add funds to your wallet.'], busy: [429, 'rate_limit_exceeded', 'Too many concurrent jobs.'],
  refused: [400, 'content_moderation', 'This content was stopped by our moderation.'], input: [400, 'invalid_parameter', 'Invalid parameter.'], gone: [404, 'not_found', 'Not found.'], broken: [500, 'internal_error', 'Something went wrong.'],
} as const;
const MOST = { image: 32e6, other: 50e6 };

interface Made {
  path: string;
  seconds: number;
}

export function heygen(host: Host): StandIn {
  const { studio } = host;
  const queue = new Queue<Made>(host);
  const repeats = new Repeats();
  const files = new Map<string, { path?: string; type: string; size: number }>();
  const store = (path: string | undefined, type: string, size: number) => {
    const asset = `asset_${newId(6)}`;
    files.set(asset, { path, type, size });
    return asset;
  };
  const open = (asset: string, kind: string): string => {
    const { path, type = '' } = files.get(asset) ?? {};
    if (!path) throw new No('gone', `Asset ${asset} was not found.`);
    if (!type.startsWith(kind)) throw new No('input', `Asset ${asset} is ${type}, expected ${kind}.`);
    return path;
  };
  const keyOf = (call: Call) => call.headers.get('idempotency-key');
  const page = <T>(all: T[], { query }: Call, most: number): Answer => {
    const limit = Number(query.get('limit') ?? 20);
    if (!(limit >= 1 && limit <= most)) throw new No('input', `limit must be between 1 and ${most}.`, 'limit');
    const from = Number(query.get('token') ?? 0);
    const more = from + limit < all.length;
    return { body: { data: all.slice(from, from + limit), has_more: more, next_token: more ? String(from + limit) : null } };
  };
  /** The state of a job in the words this kind of job has for it. */
  const status = (job: string, running: string, done: (made: Made, link: string) => object): Answer => {
    const now = queue.look(job);
    const base = { id: job, failure_code: null, failure_message: null };
    if (now.stage === 'done') return { body: { data: { ...base, status: 'completed', duration: Number(now.value.seconds.toFixed(2)), ...done(now.value, host.link(now.value.path, now.dead)) } } };
    if (now.stage === 'failed') return { body: { data: { ...base, status: 'failed', failure_code: now.no.trouble === 'refused' ? 'content_moderation' : 'render_failed', failure_message: now.no.message } } };
    return { body: { data: { ...base, status: now.stage === 'waiting' ? 'pending' : running } } };
  };

  async function film(input: z.infer<typeof Film>): Promise<Made> {
    const sound = input.audio_asset_id ? open(input.audio_asset_id, 'audio') : (await studio.speech(spoken((input as { script: string }).script))).path;
    const { seconds } = await studio.facts(sound);
    const still = input.type === 'image' ? open(input.image.asset_id, 'image') : await studio.picture({ width: 540, height: 960 }, LOOKS.find((l) => l.id === input.avatar_id)!.name);
    const shape = !input.aspect_ratio || input.aspect_ratio === 'auto' ? await studio.facts(still) : frame(input.aspect_ratio, lines(input.resolution ?? '720p'));
    return { path: await studio.film(shape, seconds, { still, sound }), seconds };
  }

  return {
    key: ({ headers }) => headers.get('x-api-key'),
    say(no) {
      const [code, word, words] = ERRORS[no.trouble];
      return { status: code, body: { error: { code: word, message: no.message || words, param: no.field || null, doc_url: null } } };
    },
    takes: (path) => ({ '/v3/videos': Film, '/v3/lipsyncs': Lips, '/v3/background-removals': CutOut, '/v3/voices/speech': Speech })[path],
    routes: [
      { on: 'GET', path: /^\/v3\/users\/me$/, answer: () => ({ body: { data: { email: 'someone@example.com', wallet: { currency: 'usd', remaining_balance: 23.4 }, subscription: null } } }) },
      {
        on: 'POST', path: /^\/v3\/assets$/,
        async answer(call) {
          const { files: [sent] } = readForm(call, z.strictObject({}), ['file']);
          const { type, data } = sent!;
          if (data.length > (type.startsWith('image/') ? MOST.image : MOST.other)) throw new No('input', 'The file is too large. Use a direct upload.');
          return { body: { data: { asset_id: store(await host.keep(data, type), type, data.length), url: null, mime_type: type, size_bytes: data.length } } };
        },
      },
      {
        on: 'POST', path: /^\/v3\/assets\/direct-uploads$/,
        answer(call) {
          const { content_type: type, size_bytes: size } = readJson(call, Large);
          const asset = store(undefined, type, size);
          return { body: { data: { asset_id: asset, upload_url: `${host.url}/heygen/put/${asset}?signature=${newId(6)}`, upload_headers: { 'content-type': type, 'x-amz-meta-asset': asset } } } };
        },
      },
      {
        on: 'PUT', path: /^\/put\/(\w+)$/, signed: true,
        async answer({ found: [asset = ''], headers, body, query }) {
          const file = files.get(asset);
          if (!file || !query.has('signature') || headers.get('x-amz-meta-asset') !== asset) throw new No('plan', 'The signature does not match.');
          if (body.length !== file.size) throw new No('input', 'The size is not the one that was announced.');
          file.path = await host.keep(body, file.type);
          return {};
        },
      },
      {
        on: 'POST', path: /^\/v3\/assets\/(\w+)\/complete$/,
        answer({ found: [asset = ''] }) {
          const file = files.get(asset);
          if (!file?.path) throw new No('input', 'Nothing was uploaded yet.');
          return { body: { data: { asset_id: asset, url: null, mime_type: file.type, size_bytes: file.size } } };
        },
      },
      { on: 'GET', path: /^\/v3\/avatars\/looks$/, answer: (call) => page(call.query.get('ownership') === 'private' ? [] : LOOKS.map((look) => ({ ...look, preview_image_url: host.link(() => studio.picture({ width: 180, height: 320 }, look.name)), preview_video_url: null, tags: [], status: null, error: null })), call, 50) },
      {
        on: 'GET', path: /^\/v3\/avatars\/looks\/(\w+)$/,
        answer({ found: [look] }) {
          const data = LOOKS.find((l) => l.id === look);
          if (!data) throw new No('gone', 'Avatar look not found.');
          return { body: { data } };
        },
      },
      { on: 'GET', path: /^\/v3\/voices$/, answer: (call) => page(VOICES.filter((v) => v.type === call.query.get('type')).map((v) => ({ ...v, preview_audio_url: host.link(async () => (await studio.speech('Hello, this is how I sound.')).path) })), call, 100) },
      {
        on: 'POST', path: /^\/v3\/videos$/, paid: 'later',
        answer(call) {
          const input = readJson(call, Film);
          const { engine, resolution = '720p' } = input;
          if (!(ENGINES[engine.type] as readonly string[]).includes(resolution)) throw new No('plan', `${engine.type} does not support ${resolution} video.`);
          if (engine.motion_expressiveness && !engine.type.startsWith('heygen-avatar-6')) throw new No('input', 'motion_expressiveness needs Avatar 6.', 'engine');
          if (input.type === 'avatar') {
            const look = LOOKS.find((l) => l.id === input.avatar_id);
            if (!look) throw new No('gone', 'Avatar look not found.');
            if (!look.supported_api_engines.includes(engine.type)) throw new No('input', `This avatar does not support ${engine.type}.`, 'engine');
            if (input.voice_id && !VOICES.some((v) => v.voice_id === input.voice_id)) throw new No('gone', 'Voice not found.');
          }
          const video = repeats.once(keyOf(call), call.body.toString(), () => queue.start(call, () => film(input)));
          return { body: { data: { video_id: video, status: 'waiting', resolution, output_format: input.output_format ?? 'mp4' } } };
        },
      },
      { on: 'GET', path: /^\/v3\/videos\/(\w+)$/, answer: ({ found: [job = ''] }) => status(job, 'processing', (_, link) => ({ video_url: link, subtitle_url: null, captioned_video_url: null, thumbnail_url: null })) },
      {
        on: 'POST', path: /^\/v3\/lipsyncs$/, paid: 'later',
        answer(call) {
          const { video, audio } = readJson(call, Lips);
          const [film, voice] = [open(video.asset_id, 'video'), open(audio.asset_id, 'audio')];
          const make = async (): Promise<Made> => ({ path: await studio.refilm(film, { voice }), seconds: (await studio.facts(film)).seconds });
          return { body: { data: { lipsync_id: repeats.once(keyOf(call), call.body.toString(), () => queue.start(call, make)), status: 'pending' } } };
        },
      },
      { on: 'GET', path: /^\/v3\/lipsyncs\/(\w+)$/, answer: ({ found: [job = ''] }) => status(job, 'running', (_, link) => ({ video_url: link })) },
      {
        on: 'POST', path: /^\/v3\/background-removals$/, paid: 'later',
        answer(call) {
          const { video, request_id: key = null } = readJson(call, CutOut);
          const film = open(video.asset_id, 'video');
          const make = async (): Promise<Made> => ({ path: await studio.cutOutFilm(film), seconds: (await studio.facts(film)).seconds });
          return { body: { data: { id: repeats.once(key, call.body.toString(), () => queue.start(call, make)), status: 'pending' } } };
        },
      },
      { on: 'GET', path: /^\/v3\/background-removals\/(\w+)$/, answer: ({ found: [job = ''] }) => status(job, 'processing', (_, link) => ({ layers: { foreground: link, mask: null, background: null } })) },
      {
        on: 'POST', path: /^\/v3\/voices\/speech$/, paid: 'now',
        async answer(call) {
          const { text, voice_id: voice, speed, output_format: format } = readJson(call, Speech);
          if (!VOICES.some((v) => v.voice_id === voice)) throw new No('gone', 'Voice not found.');
          const { path, seconds, words } = await studio.speech(spoken(text), format?.encoding === 'wav' ? 'wav' : 'mp3', speed);
          const marks = [{ word: '<start>', start: 0, end: 0 }, ...words.map((w) => ({ word: w.text, start: w.start, end: w.end })), { word: '<end>', start: seconds, end: seconds }];
          return { body: { data: { audio_url: host.link(path, call.word === 'expired'), duration: seconds, word_timestamps: marks } } };
        },
      },
    ],
  };
}
