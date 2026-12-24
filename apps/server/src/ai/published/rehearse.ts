/**
 * What a model would send, without sending it: for its usual settings, and once more for every other choice. Nothing leaves
 * this computer and nothing is paid. Compared with what a service publishes, this shows what it would refuse.
 */
import { fileURLToPath } from 'node:url';
import { makeAsset, type Asset, type ModelParam } from '@cutroom/core';
import { ServerError, type PreparedFile } from '../../contracts';
import { Ffmpeg } from '../../ffmpeg';
import { VendorHttp, type PaidCall } from '../http';
import type { Ask, Model, Params, Task } from '../model';
import type { FormField, Reply } from '../wire';

export interface Sending {
  /** With everything that names a voice or a person filled in, and without what follows the question mark. */
  path: string;
  query: Record<string, string>;
  /** "application/json", or "multipart/form-data". */
  type: string;
  body: Record<string, unknown>;
}

/** The setting that differs from the usual ones. */
export interface Choice {
  key: string;
  value: string | number | boolean;
  /** For people: "Resolution: 4k". */
  label: string;
}

export interface Rehearsal {
  ask: Ask;
  /** Left out for the usual settings. */
  choice?: Choice;
  sending: Sending;
}

/** Thrown at the moment something would go out, so that a model gets no further. */
class Enough extends Error {}

// ---------------------------------------------------------------------------------------------------------------------
// What goes in

/** Any small file will do: its content is never looked at. */
const HERE = fileURLToPath(import.meta.url);
const [WIDTH, HEIGHT, FPS] = [1200, 1000, 30];
const WORDS = 'A steel pan on a gas flame';
/** What a setting without a good default is given. */
const GIVEN: Params = { points: '0.5,0.5; -0.1,0.1', voiceId: 'somebody', avatarId: 'somebody' };
const NAMES = 100;
const NAME_LENGTH = 50;
/** Where something begins and ends only decides how it is cut here. */
const STAYS_HERE = new Set(['from', 'to']);
const SEEDS = 2_147_483_647;

const still = (): Asset => makeAsset({ kind: 'image', name: 'Picture', width: WIDTH, height: HEIGHT, hasVideo: true });
const timed = (kind: 'video' | 'audio', duration: number): Asset => makeAsset({ kind, name: 'Recording', duration, hasAudio: true, ...(kind === 'video' && { width: WIDTH, height: HEIGHT, fps: FPS }) });

/** Long enough for every model, or as long as it may be. */
const lengthFor = ({ limits }: Model, most = 6): number => Math.max(limits?.length?.[0] ?? 0, Math.min(most, limits?.length?.[1] ?? Infinity));

/** `needs` is what has to go in. */
function usual(model: Model): Ask {
  const { required } = model.inputs;
  const length = lengthFor(model);
  const params = Object.fromEntries(model.params.map((p) => [p.key, p.default === '' ? (GIVEN[p.key] ?? '') : p.default]));
  const inputs: Ask['inputs'] = {
    ...(required.includes('image') && { image: still() }), ...(required.includes('video') && { video: timed('video', length) }), ...(required.includes('audio') && { audio: timed('audio', length) }), references: required.includes('references') ? [still()] : [],
  };
  return { model, prompt: model.needsPrompt || model.script ? WORDS : '', params, inputs, length: inputs.video || inputs.audio ? length : 0, vocabulary: [] };
}

function othersOf({ key, type, default: usually, options = [], min, max }: ModelParam): Params[string][] {
  if (STAYS_HERE.has(key)) return [];
  if (type === 'select') return options.map((o) => o.value).filter((value) => value !== usually);
  if (type === 'toggle') return [!usually];
  if (type === 'number') return [min, key === 'seed' ? SEEDS : max].filter((value): value is number => value !== undefined && value !== usually);
  return usually === '' && !(key in GIVEN) ? ['calm'] : [];
}

/** The usual request first, then one for every setting that can be chosen, each with only that one changed. */
function asksOf(model: Model): { ask: Ask; choice?: Choice }[] {
  const ask = usual(model);
  const { inputs: { optional, maxReferences = 1 }, limits } = model;
  const other = (key: string, value: Choice['value'], label: string, change: Partial<Ask>) => ({ ask: { ...ask, ...change }, choice: { key, value, label } });
  const pictures = (count: number) => ({ inputs: { ...ask.inputs, references: Array.from({ length: count }, still) } });
  return [
    { ask },
    ...model.params.flatMap((param) => othersOf(param).map((value) => {
      const name = param.options?.find((o) => o.value === value)?.label ?? (typeof value === 'boolean' ? (value ? 'on' : 'off') : String(value));
      return other(param.key, value, `${param.label}: ${name}`, { params: { ...ask.params, [param.key]: value } });
    })),
    ...(['endImage', 'mask'] as const).flatMap((input) => (optional.includes(input) ? [other(input, true, input === 'mask' ? 'With a mask' : 'With a last picture', { inputs: { ...ask.inputs, [input]: still() } })] : [])),
    ...(optional.includes('references') || maxReferences > 1 ? [...new Set([1, maxReferences])].map((count) => other('references', count, count === 1 ? 'With a reference picture' : `With ${count} reference pictures`, pictures(count))) : []),
    ...(optional.includes('audio') ? [other('audio', true, 'With a sound file', { inputs: { ...ask.inputs, audio: timed('audio', lengthFor(model)) }, length: lengthFor(model) })] : []),
    ...(ask.prompt ? [] : [other('prompt', WORDS.length, 'With words', { prompt: WORDS })]),
    ...(limits?.prompt ? [other('prompt', limits.prompt, `With ${limits.prompt.toLocaleString('en-US')} characters`, { prompt: 'a'.repeat(limits.prompt) })] : []),
    ...(ask.length && limits?.length ? limits.length.filter((seconds) => seconds > 0).map((seconds) => {
      const { video, audio } = ask.inputs;
      return other('length', seconds, `With ${seconds.toLocaleString('en-US')} seconds`, { length: seconds, inputs: { ...ask.inputs, ...(video && { video: timed('video', seconds) }), ...(audio && { audio: timed('audio', seconds) }) } });
    }) : []),
    ...(model.vocabulary ? [other('vocabulary', NAMES, `With ${NAMES} spellings of the brand`, { vocabulary: Array.from({ length: NAMES }, (_, i) => String(i).padStart(NAME_LENGTH, 'a')) })] : []),
  ];
}

// ---------------------------------------------------------------------------------------------------------------------
// The other side

/** What the services answer before a request: where a file lies now, and who a presenter is. All in one. */
const FILE = 'https://files.invalid/file';
const SAID = { upload_url: FILE, file_url: FILE, url: FILE, data: { asset_id: 'file', upload_url: FILE, upload_headers: {}, id: 'somebody', name: 'Somebody', default_voice_id: 'somebody', supported_api_engines: ['heygen-avatar-6-turbo'] } };
const TAKEN: Reply = { status: 200, ok: true, headers: new Headers(), body: Buffer.from(JSON.stringify(SAID)) };

/** Takes everything and passes nothing on. */
class Nobody extends VendorHttp {
  constructor() {
    super({ site: { id: 'local', name: 'Nobody', dashboard: '' }, bases: ['https://nobody.invalid'], headers: {}, redact: (text) => text });
  }
  override call = (): Promise<Reply> => Promise.resolve(TAKEN);
  override give = (): Promise<Reply> => Promise.resolve(TAKEN);
  override look = (): Promise<Reply> => Promise.resolve(TAKEN);
  override submit = (): Promise<Reply> => Promise.reject(new Enough());
  override save = (): Promise<void> => Promise.resolve();
  override pause = (): Promise<void> => Promise.resolve();
}

/** Finds every file to be a short film, and makes none. */
class Idle extends Ffmpeg {
  constructor() {
    super('', '');
  }
  override run = (): Promise<void> => Promise.resolve();
  override probe = <T>(): Promise<T> => Promise.resolve({ format: { duration: '4', size: '1000' }, streams: [{ width: WIDTH, height: HEIGHT }] } as T);
}

const prepared = (mime: string, { width, height, duration }: Pick<Asset, 'width' | 'height' | 'duration'>): PreparedFile => ({ path: HERE, mime, sizeBytes: 1000, width, height, duration });

/** Several fields of one name are a list, and a file is only mentioned. */
function form(fields: FormField[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [name, value] of fields) {
    const said = typeof value === 'string' ? value : '(file)';
    out[name] = name in out ? [out[name], said].flat() : said;
  }
  return out;
}

async function read(path: string, { query = {}, body }: PaidCall): Promise<Sending> {
  const { pathname, searchParams } = new URL(path, 'https://nobody.invalid');
  const chunks: Uint8Array[] = [];
  if (body && !body.fields) for await (const chunk of body.read()) chunks.push(chunk);
  return {
    path: decodeURIComponent(pathname),
    query: Object.fromEntries([...searchParams, ...Object.entries(query).flatMap(([name, value]) => (value === undefined ? [] : [[name, String(value)] as const]))]),
    type: body?.type.split(';')[0] ?? '',
    body: body?.fields ? form(body.fields) : (JSON.parse(Buffer.concat(chunks).toString() || '{}') as Record<string, unknown>),
  };
}

/** What would go out for this request, or nothing when the model does not get that far by itself. */
export async function rehearse(ask: Ask): Promise<Sending | null> {
  const { model, inputs } = ask;
  let sent: Sending | null = null;
  const film = inputs.video ?? still();
  const task: Task = {
    ...ask,
    http: new Nobody(),
    ffmpeg: new Idle(),
    signal: new AbortController().signal,
    requestKey: 'rehearsal',
    once: (_name, make) => make(async (path, call) => {
      sent = await read(path, call);
      throw new Enough();
    }),
    poll: () => Promise.reject(new Enough()),
    onStop() {},
    progress() {},
    picture: (asset, { type = 'jpg' } = {}) => Promise.resolve(prepared(type === 'png' ? 'image/png' : 'image/jpeg', asset)),
    clip: () => Promise.resolve(prepared('video/mp4', film)),
    sound: () => Promise.resolve(prepared('audio/mpeg', { width: 0, height: 0, duration: ask.length })),
    mask: (like) => Promise.resolve(prepared('image/png', like)),
    temp: () => HERE,
  };
  try {
    await (model.listen ? model.listen(task, prepared('audio/mpeg', { width: 0, height: 0, duration: ask.length })) : model.run?.(task));
  } catch (error) {
    // Some look something up first and do not get far with the answer that everybody gets here.
    if (!(error instanceof Enough || error instanceof ServerError)) throw error;
  }
  return sent;
}

/** All that a model could send. Settings that Cutroom itself refuses never go out, so they are left out. */
export async function rehearseAll(model: Model): Promise<Rehearsal[]> {
  const out: Rehearsal[] = [];
  for (const { ask, choice } of asksOf(model)) {
    try {
      model.check?.(ask);
    } catch {
      continue;
    }
    const sending = await rehearse(ask);
    if (sending) out.push({ ask, sending, ...(choice && { choice }) });
  }
  return out;
}
