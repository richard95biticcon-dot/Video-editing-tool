/**
 * From what someone asked for to what a model accepts: inputs checked, settings moved to the nearest allowed value (and
 * said so), and a price before anything is sent.
 */
import { goingIn, makeAsset, offLength, type Asset, type EstimateRequest, type GenerateRequest, type MediaRights, type ModelInput, type ModelParam } from '@cutroom/core';
import { ServerError, type Media } from '../contracts';
import type { Ask, Model, Params } from './model';
import { usd } from './spend';
import { clock } from './words';

const invalid = (message: string, hint?: string) => new ServerError('invalid', message, hint, 422);

// ---------------------------------------------------------------------------------------------------------------------
// Settings

const ratio = (text: string): number | null => {
  const [, w, h] = /^\s*(\d+(?:\.\d+)?)\s*[:x/]\s*(\d+(?:\.\d+)?)\s*$/i.exec(text) ?? [];
  return w && h && Number(w) > 0 && Number(h) > 0 ? Number(w) / Number(h) : null;
};

/** Compared as proportions, so 4:5 is as far from 1:1 as 5:4 is. */
export function nearestAspect(wanted: string, options: string[]): string | null {
  const target = ratio(wanted);
  if (target === null) return null;
  const ranked = options.flatMap((o) => (ratio(o) === null ? [] : [{ o, off: Math.abs(Math.log(ratio(o)! / target)) }])).sort((a, b) => a.off - b.off);
  return ranked[0]?.o ?? null;
}

const NAMED_LINES: Record<string, number> = { '1k': 1024, '1.5k': 1280, '2k': 1440, '4k': 2160, '6k': 3240, '8k': 4320 };
/** Lines of picture height behind the many names vendors use for a resolution. */
const lines = (name: string): number | null => NAMED_LINES[name.toLowerCase()] ?? (Number(/^(\d{3,4})p$/i.exec(name)?.[1]) || null);

function fitSelect(param: ModelParam, wanted: string | number | boolean, notes: string[]): string | number {
  const options = param.options ?? [];
  const text = String(wanted).trim().toLowerCase();
  const exact = options.find((o) => String(o.value).toLowerCase() === text) ?? options.find((o) => o.label.toLowerCase() === text);
  if (exact) return exact.value;
  const values = options.map((o) => o.value);
  const say = (value: string | number, what: string) => {
    notes.push(`${what} ${wanted} is not available here, so this uses ${value}.`);
    return value;
  };
  if (param.key === 'aspect') {
    const near = nearestAspect(text, values.map(String));
    if (near) return say(near, 'The shape');
  }
  if (param.key === 'resolution') {
    const target = lines(text);
    const near = target && values.flatMap((v) => (lines(String(v)) ? [{ v, off: Math.abs(Math.log(lines(String(v))! / target)) }] : [])).sort((a, b) => a.off - b.off)[0];
    if (near) return say(near.v, 'The resolution');
  }
  if (values.every((v) => typeof v === 'number') && Number.isFinite(Number(text))) {
    const sorted = (values as number[]).toSorted((a, b) => a - b);
    // The next longer one: a clip can be trimmed, not stretched.
    return say(sorted.find((v) => v >= Number(text)) ?? sorted.at(-1)!, param.label);
  }
  throw invalid(`“${wanted}” is not a choice for ${param.label}.`, `Use one of: ${options.map((o) => o.value).slice(0, 40).join(', ')}.`);
}

function fitNumber(param: ModelParam, wanted: string | number | boolean, notes: string[]): number {
  const value = typeof wanted === 'boolean' ? NaN : Number(wanted);
  if (!Number.isFinite(value)) throw invalid(`${param.label} must be a number, not “${wanted}”.`);
  const { min = -Infinity, max = Infinity, step = 0 } = param;
  const inside = Math.min(max, Math.max(min, value));
  if (inside !== value) notes.push(`${param.label}: this model takes ${min} to ${max}, so this uses ${inside} instead of ${value}.`);
  const base = Number.isFinite(min) ? min : 0;
  const stepped = step > 0 ? base + Math.round((inside - base) / step) * step : inside;
  return Number(Math.min(max, stepped).toFixed(4));
}

/** Every setting of the model gets a value. Settings it does not know are left out; `aspect` and `seconds` are mentioned. */
export function fitParams(model: Model, given: GenerateRequest['params'] = {}, notes: string[] = []): Params {
  const out: Params = {};
  for (const param of model.params) {
    const wanted = given[param.key];
    if (wanted === undefined || wanted === '') out[param.key] = param.default;
    else if (param.type === 'select') out[param.key] = fitSelect(param, wanted, notes);
    else if (param.type === 'number') out[param.key] = fitNumber(param, wanted, notes);
    else if (param.type === 'toggle') out[param.key] = wanted === true || wanted === 1 || String(wanted).toLowerCase() === 'true';
    else out[param.key] = String(wanted).slice(0, 2000);
  }
  const known = new Set(model.params.map((p) => p.key));
  if (given.aspect && given.aspect !== 'auto' && !known.has('aspect') && (model.inputs.required.includes('image') || model.inputs.required.includes('video'))) notes.push('The result keeps the shape of what you put in.');
  if (given.seconds && !known.has('seconds') && model.capability.endsWith('video')) notes.push('This model decides the length itself.');
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// Inputs

const WANTS: Record<ModelInput, string> = { image: 'a picture', endImage: 'an end picture', video: 'a video', audio: 'a sound file', references: 'reference pictures', mask: 'a mask picture' };
const IS: Record<string, string> = { image: 'a picture', video: 'a video', audio: 'a sound file', lut: 'a colour table', font: 'a font' };

function fits(input: ModelInput, asset: Asset): void {
  const { name, kind, status } = asset;
  const wanted = input === 'video' ? 'video' : input === 'audio' ? 'audio' : 'image';
  if (kind !== wanted && !(input === 'audio' && kind === 'video')) {
    const hint = wanted === 'image' && kind === 'video' ? 'Save a still from the video first, then use that.' : `Pick ${WANTS[input]} from your library.`;
    throw invalid(`“${name}” is ${IS[kind] ?? kind}, and this needs ${WANTS[input]}.`, hint);
  }
  if (input === 'audio' && !asset.hasAudio) throw invalid(`“${name}” has no sound.`, 'Pick a recording that has sound.');
  if (status === 'uploading' || status === 'processing') throw new ServerError('busy', `“${name}” is still being imported.`, 'Wait until it is ready, then try again.', 409);
  if (status !== 'ready') throw invalid(`“${name}” cannot be used: ${asset.error?.replace(/\.$/, '') ?? 'its file is missing'}.`, 'Import it again, or pick another file.');
}

/** What a job keeps about its inputs. Face tracks and waveform details can be large and are never needed here. */
export function slim(asset: Asset): Asset {
  const { faces: _faces, scenes: _scenes, silences: _silences, beats: _beats, thumbs: _thumbs, description: _description, ...rest } = asset;
  return rest;
}

/** Of what is not made yet only the size or the length is known, which is enough for the price and for what the model refuses. */
function planned(input: ModelInput, later: EstimateRequest['later']): Asset | null {
  if (!later) return null;
  if ('audio' in later) return input === 'audio' ? makeAsset({ kind: 'audio', name: 'The new voice', duration: later.audio, hasAudio: true }) : null;
  return (input === 'image' || input === 'endImage') && later.inputs.includes(input) ? makeAsset({ kind: 'image', name: input === 'image' ? 'The first picture' : 'The last picture', width: later.width, height: later.height }) : null;
}

async function loadInputs(model: Model, request: EstimateRequest, media: Media, sources: Asset[]): Promise<Ask['inputs']> {
  const { inputs: given = {}, later } = request;
  const { required, optional, maxReferences = 1 } = model.inputs;
  const out: Ask['inputs'] = { references: [] };
  const load = async (input: ModelInput, id: string) => {
    const asset = await media.asset(request.projectId, id);
    fits(input, asset);
    if (input !== 'mask') sources.push(asset);
    return slim(asset);
  };
  for (const input of ['image', 'endImage', 'video', 'audio', 'mask', 'references'] as const) {
    const value = given[input];
    const ids = Array.isArray(value) ? value : value ? [value] : [];
    const plan = planned(input, later);
    if (!ids.length && !plan) {
      if (required.includes(input)) throw invalid(`${model.name} needs ${WANTS[input]}.`, `Pick ${WANTS[input]} from your library.`);
      continue;
    }
    if (!required.includes(input) && !optional.includes(input)) throw invalid(`${model.name} cannot use ${WANTS[input]}.`, 'Leave it out, or pick another model.');
    if (input !== 'references') out[input] = plan ?? (await load(input, ids[0]!));
    else if (ids.length > maxReferences) throw invalid(`${model.name} takes at most ${maxReferences} reference pictures, and you picked ${ids.length}.`, 'Remove some of them.');
    else out.references = await Promise.all(ids.map((id) => load(input, id)));
  }
  return out;
}

const tenths = (s: number, round: (n: number) => number): number => round(Number((s * 10).toFixed(3))) / 10;

export interface Reading {
  ask: Ask;
  /** What was changed about the request, in sentences. */
  notes: string[];
  /** The complete library entries that go in. */
  sources: Asset[];
}

export async function readAsk(model: Model, request: EstimateRequest, media: Media): Promise<Reading> {
  const notes: string[] = [];
  const sources: Asset[] = [];
  const params = fitParams(model, request.params, notes);
  const prompt = (request.prompt ?? '').trim();
  if (model.needsPrompt && !prompt) throw invalid(model.capability === 'voiceover' ? 'There is no text to speak.' : `${model.name} needs a description of what to make.`, 'Write it and try again.');
  const most = model.limits?.prompt;
  if (most && prompt.length > most) throw invalid(`The text has ${prompt.length.toLocaleString('en-US')} characters, and ${model.name} takes at most ${most.toLocaleString('en-US')}.`, 'Shorten it, or make it in two parts.');
  const inputs = await loadInputs(model, request, media, sources);
  const timed = inputs.video ?? inputs.audio;
  const from = Number(params.from ?? 0);
  const to = Number(params.to ?? 0) || (timed?.duration ?? 0);
  if (timed && 'from' in params && (from >= timed.duration || to <= from)) throw invalid('The start and the end do not leave anything to work on.', `“${timed.name}” is ${clock(timed.duration)} long.`);
  // Lip-sync follows the voice, so there the length of the sound counts, not the length of the footage.
  const length = timed ? goingIn(params, timed.duration) : 0;
  const [min, max] = model.limits?.length ?? [0, Infinity];
  const off = timed && offLength(model, length);
  // Rounded so that nobody reads "at most 5 s, and this is 5 s".
  if (off === 'long') throw invalid(`${model.name} takes at most ${clock(tenths(max, Math.ceil))}, and this is ${clock(tenths(length, Math.ceil))}.`, 'from' in params ? 'Set a start and an end, or pick a shorter one.' : 'Pick a shorter one.');
  if (off === 'short') throw invalid(`${model.name} needs at least ${clock(min)}, and this is ${clock(tenths(length, Math.floor))}.`, 'Pick a longer one.');
  const vocabulary = model.vocabulary ? names((await media.project(request.projectId)).brand.spellings) : [];
  const ask: Ask = { model, prompt, params, inputs, length, vocabulary };
  model.check?.(ask);
  return { ask, notes, sources };
}

/** The strictest limits among the vendors that take a list of names. */
const MAX_NAMES = 100;
const MAX_NAME_LENGTH = 50;
const names = (spellings: { write: string }[]): string[] => [...new Set(spellings.map((s) => s.write.trim()).filter((name) => name && name.length <= MAX_NAME_LENGTH))].slice(0, MAX_NAMES);

// ---------------------------------------------------------------------------------------------------------------------
// What has to be said about the result

/** Making something out of other media does not lift any of their limits, so all of them are carried over. */
export function rightsOf({ model }: Ask, sources: Asset[]): MediaRights | undefined {
  const all = [...sources.flatMap((s) => s.rights ?? []), ...(model.rights ? [model.rights] : [])];
  const limits = [...new Set(all.flatMap((r) => r.limits ?? []))].join('. ');
  const expires = all.flatMap((r) => r.expires ?? []).sort()[0];
  return all[0] && { ...all[0], ...(limits && { limits }), ...(expires && { expires }) };
}

const PEOPLE =
  /\b(person|people|persons|humans?|m[ae]n|wom[ae]n|girls?|boys?|guys?|lad(y|ies)|kids?|child(ren)?|bab(y|ies)|toddlers?|teen(ager)?s?|adults?|creators?|influencers?|act(or|ress)(e?s)?|presenters?|spokes(person|m[ae]n|wom[ae]n)|customers?|founders?|mothers?|m[ou]ms?|dads?|fathers?|parents?|couples?|athletes?|runners?|dancers?|doctors?|dentists?|nurses?|chefs?|baristas?|crowds?|selfies?|portraits?|she|he|her|his|someone|somebody|holding|wearing|smiling|to camera|at the camera)\b/i;
const NOBODY = /\b(no|without|not)( any| visible)? (one|people|persons?|humans?|faces?|hands?|m[ae]n|wom[ae]n)\b/gi;
const INVENTS = new Set(['text-to-image', 'edit-image', 'text-to-video', 'image-to-video', 'edit-video', 'outpaint-video']);
const showsFace = ({ faces }: Asset): boolean => faces?.samples.some((boxes) => boxes.length > 0) ?? false;

/** Whether the result shows a person who does not exist or did not do this, as far as the request can tell. */
export function hasSyntheticPerson({ model: { capability }, prompt }: Ask, sources: Asset[]): boolean {
  if (capability === 'avatar' || capability === 'lipsync') return true;
  const pictures = sources.filter((s) => s.kind !== 'audio');
  if (pictures.some((s) => s.syntheticPerson)) return true;
  return INVENTS.has(capability) && (pictures.some(showsFace) || PEOPLE.test(prompt.replace(NOBODY, '')));
}

// ---------------------------------------------------------------------------------------------------------------------
// Price

export interface Quote {
  usd: number | null;
  explain: string;
}

function defaultUnits({ model, prompt, params, length }: Ask): number {
  const time = params.seconds === undefined ? length : Number(params.seconds);
  switch (model.price?.unit) {
    case 'second':
      return time;
    case 'minute':
    case 'minute and part':
      return time / 60;
    case 'hour':
      return time / 3600;
    case 'thousand characters':
      return prompt.length / 1000;
    default:
      return 1;
  }
}

const EACH: Record<string, (units: number) => string> = {
  second: (n) => clock(n),
  minute: (n) => clock(n * 60),
  'minute and part': (n) => clock(n * 60),
  hour: (n) => clock(n * 3600),
  'thousand characters': (n) => `${Math.round(n * 1000).toLocaleString('en-US')} characters`,
  image: (n) => (n === 1 ? '1 picture' : `${n} pictures`),
  item: (n) => (n === 1 ? '1 item' : `${Number(n.toFixed(2))} items`),
  megapixel: (n) => `${Number(n.toFixed(1))} megapixels`,
};

const price = (amount: number) => `$${Number(amount.toPrecision(3))}`;

/** What it will cost by the vendor's list prices. `units` replaces the estimate once the vendor has said what it counted. */
export function quote(ask: Ask, units?: number): Quote {
  const { model } = ask;
  if (model.free) return { usd: 0, explain: model.inBrowser ? 'Free: this runs in your browser.' : 'Free: this is made on your computer.' };
  const rate = model.price && (model.rate ? model.rate(ask) : model.price.usd);
  if (!model.price || rate === null) return { usd: null, explain: 'The price is not published. Check your account with the vendor after the first one.' };
  const count = units ?? model.units?.(ask) ?? defaultUnits(ask);
  const total = count * rate;
  const counted = (units === undefined && model.counts?.(ask)) || EACH[model.price.unit]!(count);
  return { usd: total, explain: `${counted} at ${price(rate)} per ${model.price.unit}, about ${usd(total)}.` };
}
