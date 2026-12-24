/** Hedra: one form for all its models. It takes only files that were uploaded to it, and times in milliseconds. */
import { z } from 'zod';
import { No, Queue, Repeats, check, newId, published, readForm, readJson, type Call, type Host, type StandIn } from './kit';
import { frame, lines } from './media';

const File = z.strictObject({ source: z.literal('url'), url: z.url() });
const prompt = z.string().min(1);
const MODELS = {
  'hedra-avatar': z.strictObject({ prompt, aspect_ratio: z.enum(['9:16', '3:4', '1:1', '4:3', '16:9', '21:9']), resolution: z.enum(['540p', '720p', '1080p']), start_image: File, audio: File }),
  'veo-31': z.strictObject({
    prompt, aspect_ratio: z.enum(['16:9', '9:16']), resolution: z.enum(['720p', '1080p']), duration_ms: z.literal([4000, 6000, 8000]).optional(), generate_audio: z.boolean().optional(), negative_prompt: z.string().min(1).optional(), start_image: File.optional(), end_image: File.optional(),
    images: z.array(File).min(1).max(3).optional(), seed: z.int().optional(), quality: z.enum(['standard', 'fast']).optional(),
  }),
  'veed-video-background-removal': z.strictObject({ source_video: File, subject_is_person: z.boolean().optional() }),
  'topaz-image-upscaler-transparency': z.strictObject({ source_image: File }),
};
type Name = keyof typeof MODELS;
type Input<N extends Name> = z.infer<(typeof MODELS)[N]>;

interface Made {
  path: string;
  type: string;
  seconds?: number;
  cost: number;
}

const ERRORS = {
  key: [401, 'UNAUTHENTICATED', 'Invalid API key.'], plan: [403, 'PERMISSION_DENIED', 'This key may not use this model.'], credit: [402, 'INSUFFICIENT_BALANCE', 'Insufficient balance for this request.'], busy: [429, 'RATE_LIMITED', 'Too many requests.'],
  refused: [400, 'CONTENT_MODERATED', 'The request was stopped by content moderation.'], input: [400, 'INVALID_ARGUMENT', 'The input is not valid.'], gone: [404, 'NOT_FOUND', 'Not found.'], broken: [500, 'INTERNAL', 'Internal error.'],
} as const;

export function hedra(host: Host): StandIn {
  const { studio } = host;
  const queue = new Queue<Made>(host);
  const repeats = new Repeats();
  const files = new Map<string, string>();
  const open = ({ url }: z.infer<typeof File>, field: string): string => {
    const path = files.get(url);
    if (!path) throw new No('input', 'must be a URL returned by POST /files', `input.${field}`);
    return path;
  };
  const problem = (no: No) => {
    const [status, code, words] = ERRORS[no.trouble];
    const { field, trouble } = no;
    const details = field ? [{ field, message: no.message, reason: 'invalid' }] : [];
    const billing = trouble === 'credit' ? { balance: 0.12, required: 0.7, funding_url: 'https://www.hedra.com/develop/billing' } : null;
    return { status, error: { code, message: field ? words : no.message || words, retryable: trouble === 'busy', retry_after: null, param: field || null, details, replaced_by: null, billing } };
  };

  const plan: { [N in Name]: (input: Input<N>) => { cost(): Promise<number>; make(): Promise<Omit<Made, 'cost'>> } } = {
    'hedra-avatar'({ start_image, audio, aspect_ratio, resolution }) {
      const [still, sound] = [open(start_image, 'start_image'), open(audio, 'audio')];
      const seconds = async () => (await studio.facts(sound)).seconds;
      return {
        cost: async () => (await seconds()) * { '540p': 0.025, '720p': 0.05, '1080p': 0.0625 }[resolution],
        make: async () => ({ path: await studio.film(frame(aspect_ratio, lines(resolution)), await seconds(), { still, sound }), type: 'video/mp4', seconds: await seconds() }),
      };
    },
    'veo-31'({ prompt: words, aspect_ratio, resolution, duration_ms = 8000, generate_audio = true, quality = 'standard', start_image, end_image, images = [] }) {
      const still = start_image && open(start_image, 'start_image');
      const last = end_image && open(end_image, 'end_image');
      images.forEach((image, i) => open(image, `images.${i}`));
      const seconds = duration_ms / 1000;
      return {
        cost: async () => seconds * (quality === 'fast' ? 0.143 : generate_audio ? 0.393 : 0.196),
        make: async () => ({ path: await studio.film(frame(aspect_ratio, lines(resolution)), seconds, { words, still, last, sound: generate_audio ? 'tone' : null }), type: 'video/mp4', seconds }),
      };
    },
    'veed-video-background-removal'({ source_video }) {
      const film = open(source_video, 'source_video');
      return { cost: async () => (await studio.facts(film)).seconds * 0.0225, make: async () => ({ path: await studio.cutOutFilm(film), type: 'video/webm', seconds: (await studio.facts(film)).seconds }) };
    },
    'topaz-image-upscaler-transparency'({ source_image }) {
      const picture = open(source_image, 'source_image');
      return { cost: async () => 0.08, make: async () => ({ path: await studio.enlarge(picture, 2), type: 'image/png' }) };
    },
  };
  const read = (call: Call) => {
    const name = call.found[0] as Name;
    if (!(name in MODELS)) throw new No('gone', `Model ${name} was not found.`);
    const { input } = readJson(call, z.strictObject({ input: z.unknown(), webhook: z.url().optional() }));
    let good: Input<Name>;
    try {
      good = check<Input<Name>>(MODELS[name], input);
    } catch (error) {
      throw error instanceof No ? new No('input', error.message, `input.${error.field}`) : error;
    }
    return { name, ...plan[name](good as never) };
  };

  return {
    key: ({ headers }) => /^Bearer ([^:\s]+:\S+)$/.exec(headers.get('authorization') ?? '')?.[1] ?? null,
    say(no) {
      const { status, error } = problem(no);
      return { status, body: { error, trace_id: newId(8) } };
    },
    takes(path) {
      const input = MODELS[path.replace('/models/', '') as Name] as z.ZodType | undefined;
      return input && z.strictObject({ input });
    },
    routes: [
      {
        on: 'GET', path: /^\/models\/([\w.-]+)$/,
        answer({ found: [name = ''] }) {
          const input = MODELS[name as Name] as z.ZodType | undefined;
          if (!input) throw new No('gone', `Model ${name} was not found.`);
          return { body: { id: name, modality: 'video', name, description: null, price_description: null, input_schema: published(input) } };
        },
      },
      { on: 'GET', path: /^\/balance$/, answer: () => ({ body: { balance: 12.5, currency: 'USD' } }) },
      {
        on: 'POST', path: /^\/files$/,
        async answer(call) {
          const { files: [sent] } = readForm(call, z.strictObject({}), ['file']);
          const url = `${host.url}/hedra/uploads/${newId(6)}?signature=${newId(6)}`;
          files.set(url, await host.keep(sent!.data, sent!.type));
          return { body: { url, content_type: sent!.type, expires_at: new Date(Date.now() + 86_400_000).toISOString() } };
        },
      },
      {
        on: 'POST', path: /^\/models\/([\w.-]+)\/estimate$/,
        async answer(call) {
          const { name, cost } = read(call);
          return { body: { model: name, cost: Number((await cost()).toFixed(4)), currency: 'USD' } };
        },
      },
      {
        on: 'POST', path: /^\/models\/([\w.-]+)$/, paid: 'later',
        answer(call) {
          const { name, cost, make } = read(call);
          const id = repeats.once(call.headers.get('idempotency-key'), call.body.toString(), () => queue.start(call, async () => ({ ...(await make()), cost: Number((await cost()).toFixed(4)) })));
          return { status: 202, body: { job_id: id, model: name, status: 'IN_QUEUE', status_url: `${host.url}/hedra/jobs/${id}/status`, result_url: `${host.url}/hedra/jobs/${id}`, estimated_completion_at: null } };
        },
      },
      {
        on: 'GET', path: /^\/jobs\/(\w+)\/status$/,
        answer({ found: [id = ''] }) {
          const { stage } = queue.look(id, false);
          return { body: { job_id: id, status: { waiting: 'IN_QUEUE', running: 'IN_PROGRESS', done: 'COMPLETED', failed: 'FAILED', stopped: 'FAILED' }[stage], progress: { waiting: 0, running: 0.4, done: 1, failed: null, stopped: null }[stage], estimated_completion_at: null } };
        },
      },
      {
        on: 'GET', path: /^\/jobs\/(\w+)$/,
        answer({ found: [id = ''] }) {
          const now = queue.look(id);
          const base = { job_id: id, currency: 'USD', error: null };
          if (now.stage === 'failed') return { body: { ...base, status: 'FAILED', cost: 0, outputs: [], error: problem(now.no).error } };
          if (now.stage !== 'done') return { body: { ...base, status: 'IN_PROGRESS', cost: null, outputs: [] } };
          const { path, type, seconds, cost } = now.value;
          return { body: { ...base, status: 'COMPLETED', cost, outputs: [{ asset_id: `asset_${id}`, url: host.link(path, now.dead), expires_at: new Date(Date.now() + 604_800_000).toISOString(), content_type: type, duration_ms: seconds && Math.round(seconds * 1000), error: null }] } };
        },
      },
    ],
  };
}
