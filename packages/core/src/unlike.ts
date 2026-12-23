/** What sets two states of a clip, a track or a frame apart besides time: in words, and in which fields it stands. */
import { aspectOf } from './defaults';
import { effectDef } from './effects';
import { ANIMATABLE } from './properties';
import { changedSettings, settingNames } from './titleStyles';
import { transitionDef } from './transitions';
import type { Clip, ClipAudio, Effect, KeyframeMap, Sequence, Track, Transform, Transition } from './types';

export interface Unlike<T> {
  /** Goes on after the name: "is larger" without its "is". */
  says: string;
  field: keyof T;
}

/** Settings that were only rounded, or that an older version did not write down, are the same. */
export function same(a: unknown, b: unknown): boolean {
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) < 1e-4;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return a === b || (a ?? false) === (b ?? false);
  const [x, y] = [a as Record<string, unknown>, b as Record<string, unknown>];
  return [...new Set([...Object.keys(x), ...Object.keys(y)])].every((key) => same(x[key], y[key]));
}

const num = (n: number) => String(Math.round(n * 10) / 10);
const list = (words: string[]) => words.filter(Boolean).join(', ');
const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
/** The first word when it grew, the second when it shrank, nothing when it did neither. */
const way = (was: number, is: number, more: string, less: string) => (same(was, is) ? '' : is > was ? more : less);

function placed(was: Transform, is: Transform): string {
  const turned = is.rotation - was.rotation;
  const { x: _x, y: _y, scale: _s, rotation: _r, scaleX: _sx, scaleY: _sy, flipX: _fx, flipY: _fy, ...pivot } = was;
  return list([
    way(was.scale, is.scale, 'larger', 'smaller'),
    way(was.x, is.x, 'further right', 'further left'),
    way(was.y, is.y, 'lower down', 'higher up'),
    same(turned, 0) ? '' : `turned by ${num(turned)}°`,
    same([was.scaleX, was.scaleY], [is.scaleX, is.scaleY]) ? '' : 'stretched differently',
    was.flipX === is.flipX && was.flipY === is.flipY ? '' : 'mirrored',
    same(pivot, { anchorX: is.anchorX, anchorY: is.anchorY }) ? '' : 'turns around another point',
  ]);
}

/** Which effect of one clip is which of the other. The effects of a copy have ids of their own. */
export function sameEffects(was: readonly Effect[], is: readonly Effect[]): Map<string, string> {
  const free = new Set(is);
  const pairs = new Map<string, string>();
  const pair = (effect: Effect, other: Effect | undefined) => {
    if (!other || !free.delete(other)) return;
    pairs.set(effect.id, other.id);
  };
  for (const effect of was) pair(effect, is.find((e) => e.id === effect.id));
  for (const effect of was) if (!pairs.has(effect.id)) pair(effect, [...free].find((e) => e.type === effect.type));
  return pairs;
}

function effectsIn(was: Effect[], is: Effect[], pairs: ReadonlyMap<string, string>): string {
  const name = ({ type }: Effect) => effectDef(type)?.name ?? type;
  const some = (lead: string, effects: Effect[]) => (effects.length ? `${lead} ${effects.map(name).join(' and ')}` : '');
  const known = new Set(pairs.values());
  const changed = was.filter((e) => pairs.has(e.id) && !same({ ...e, id: '' }, { ...is.find((o) => o.id === pairs.get(e.id)), id: '' }));
  return list([some('with', is.filter((e) => !known.has(e.id))), some('without', was.filter((e) => !pairs.has(e.id))), some('other settings for', changed)]) || 'effects in another order';
}

function transition(was: Transition | undefined, is: Transition | undefined, where: string): string {
  const name = (t: Transition) => transitionDef(t.type)?.name ?? t.type;
  if (!is) return `without the transition ${where}`;
  return was?.type === is.type ? `${way(was.duration, is.duration, 'a longer', 'a shorter') || 'another'} ${name(is)} ${where}` : `${name(is)} ${where}`;
}

const treatment = ({ volume: _v, muted: _m, pan: _p, fadeIn: _i, fadeOut: _o, ...others }: ClipAudio) => others;

function sound(was: ClipAudio, is: ClipAudio): string {
  return list([
    same(was.volume, is.volume) ? '' : `${num(Math.abs(is.volume - was.volume))} dB ${way(was.volume, is.volume, 'louder', 'quieter')}`,
    was.muted === is.muted ? '' : is.muted ? 'muted' : 'not muted any more',
    way(was.pan, is.pan, 'further right in the ears', 'further left in the ears'),
    way(was.fadeIn, is.fadeIn, 'fades in more slowly', 'fades in faster'),
    way(was.fadeOut, is.fadeOut, 'fades out more slowly', 'fades out faster'),
    same(treatment(was), treatment(is)) ? '' : 'the sound is treated differently',
  ]);
}

/**
 * The keyframes of one clip as the other one would have them. Their times count from the first frame of the clip, so they shift when its start is
 * trimmed, and their paths hold the ids of effects.
 */
export const keysOn = (keys: KeyframeMap, effects: ReadonlyMap<string, string>, head: number): KeyframeMap =>
  Object.fromEntries(Object.entries(keys).filter(([, k]) => k.length).map(([path, k]) => [path.replace(/^effects\.([^.]+)/, (whole, id: string) => (effects.has(id) ? `effects.${effects.get(id)}` : whole)), k.map((key) => ({ ...key, t: key.t - head }))]));

export const isSoundPath = (path: string): boolean => path.startsWith('audio.');
const called = (path: string) => lower(ANIMATABLE.find((a) => a.path === path)?.label ?? (path.startsWith('effects.') ? 'an effect' : path));

function animated(was: KeyframeMap, is: KeyframeMap): string[] {
  return [...new Set([...Object.keys(was), ...Object.keys(is)])].filter((path) => !same(was[path], is[path]));
}

/** What everybody can see in the picture of a clip. A field that is not named here still counts: it is "set differently". */
const PICTURE: Partial<Record<keyof Clip, (was: Clip, is: Clip) => string>> = {
  enabled: (_, is) => (is.enabled ? 'switched on' : 'switched off'),
  fit: (_, is) => ({ cover: 'fills the frame', contain: 'shown whole', stretch: 'stretched to the frame', none: 'in its own size' })[is.fit],
  transform: (was, is) => placed(was.transform, is.transform),
  crop: () => 'cropped differently',
  opacity: (was, is) => way(was.opacity, is.opacity, 'less see-through', 'more see-through'),
  blend: () => 'mixed differently with what is below',
  radius: () => 'other corners',
  stroke: () => 'another outline',
  shadow: () => 'another shadow',
  mask: () => 'another mask',
  inside: (_, is) => (is.inside ? 'seen through the layer above' : 'not seen through the layer above any more'),
  surface: (_, is) => (is.surface ? 'lies elsewhere on what is in the picture' : 'does not lie on something in the picture any more'),
  key: (_, is) => (is.key.enabled ? 'another green screen setting' : 'green screen left in'),
  backdrop: () => 'another background behind it',
  color: () => 'other colours',
  steady: (_, is) => (is.steady?.enabled ? 'steadied differently' : 'not steadied any more'),
  motionIn: () => 'another entrance',
  motionOut: () => 'another exit',
  motionLoop: () => 'another movement',
  transitionIn: (was, is) => transition(was.transitionIn, is.transitionIn, 'before it'),
  transitionOut: (was, is) => transition(was.transitionOut, is.transitionOut, 'after it'),
  shape: (was, is) => (was.shape?.route && is.shape?.route && !same(was.shape.route, is.shape.route) ? 'another way' : was.shape?.shape === is.shape?.shape && same([was.shape?.width, was.shape?.height], [is.shape?.width, is.shape?.height]) ? 'another colour or outline' : 'another shape or size'),
  fill: () => 'another colour',
  behind: (_, is) => (is.behind ? 'behind the person' : 'in front of the person'),
};

/** Which clip it is, when it is shown, and what it says or belongs to: all of that is compared elsewhere, or nobody sees it. */
const ELSEWHERE: ReadonlySet<string> = new Set<keyof Clip>([
  'id', 'kind', 'name', 'start', 'duration', 'assetId', 'sequenceId', 'sourceIn', 'speed', 'reversed', 'ramp', 'preservePitch', 'linkId', 'groupId', 'pendingJobId', 'timed', 'takes', 'beat', 'column', 'origin', 'note', 'front',
  'text', 'caption', 'card', 'audio', 'loop', 'effects', 'keyframes',
]);

export interface Seen {
  /** Frames by which the start was trimmed since. */
  head: number;
  /** Whether the first and the last frame are still there. What stood on an end that was cut off went with it. */
  first: boolean;
  last: boolean;
  /** In a frame of another shape everything has another place and size, which says nothing. */
  reshaped: boolean;
}

/** How two clips that show the same thing differ in how they look and sound. */
export function unlikeClips(was: Clip, is: Clip, { head, first, last, reshaped }: Seen): { look: Unlike<Clip>[]; sound: Unlike<Clip>[] } {
  const [look, heard]: [Unlike<Clip>[], Unlike<Clip>[]] = [[], []];
  const add = (to: Unlike<Clip>[], field: keyof Clip, says: string) => says && to.push({ field, says });
  const skip = new Set<string>([...ELSEWHERE, ...(first ? [] : ['motionIn', 'transitionIn']), ...(last ? [] : ['motionOut', 'transitionOut']), ...(reshaped ? ['transform', 'fit', 'crop', 'corners', 'backdrop'] : [])]);
  // An entrance that had to become shorter with its clip is still the same one, and so is a camera move that goes on in a piece of it.
  const held = (field: 'motionIn' | 'motionOut' | 'motionLoop') => was[field] && is[field] && was[field].id === is[field].id && was[field].strength === is[field].strength && [Math.min(was[field].duration, is.duration), ...(is[field].part ? [was[field].duration] : [])].includes(is[field].duration);
  for (const field of new Set([...Object.keys(was), ...Object.keys(is)]) as Set<keyof Clip>) {
    if (skip.has(field) || same(was[field], is[field])) continue;
    if ((field === 'motionIn' || field === 'motionOut' || field === 'motionLoop') && held(field)) continue;
    // Cut-outs are made again whenever something moves.
    if (field === 'behind' && was.behind && is.behind) continue;
    add(look, field, (PICTURE[field] ?? (() => 'set differently'))(was, is));
  }
  if (was.text && is.text) {
    // Settings that make no difference, such as the colour of an outline without a width, are left out in there.
    const letters = settingNames(changedSettings({ style: was.text.style }, { style: is.text.style }));
    add(look, 'text', list([
      reshaped ? '' : way(was.text.style.size, is.text.style.size, 'larger letters', 'smaller letters'),
      reshaped ? '' : way(was.text.width, is.text.width, 'wider lines', 'narrower lines'),
      letters.length ? `another ${letters.join(' and ')}` : '',
    ]));
  }
  if (was.caption && is.caption && !same(was.caption.style, is.caption.style)) add(look, 'caption', 'a style of its own');
  const effects = sameEffects(was.effects, is.effects);
  if (!same(was.effects.map((e) => ({ ...e, id: '' })), is.effects.map((e) => ({ ...e, id: '' })))) add(look, 'effects', effectsIn(was.effects, is.effects, effects));
  const paths = animated(keysOn(was.keyframes, effects, head), keysOn(is.keyframes, new Map(), 0));
  const moving = paths.filter((path) => !isSoundPath(path) && !(reshaped && /^(transform|crop)\./.test(path)));
  if (moving.length) add(look, 'keyframes', `animated differently (${[...new Set(moving.map(called))].join(', ')})`);
  const audio = { ...was.audio, fadeIn: first ? Math.min(was.audio.fadeIn, is.duration) : is.audio.fadeIn, fadeOut: last ? Math.min(was.audio.fadeOut, is.duration) : is.audio.fadeOut };
  if (!same(audio, is.audio)) add(heard, 'audio', sound(audio, is.audio));
  if (!same(was.loop, is.loop)) add(heard, 'loop', is.loop === undefined ? 'does not go round any more' : was.loop === undefined ? 'begins again when it is over' : 'goes from one round to the next differently');
  if (paths.some(isSoundPath)) add(heard, 'keyframes', 'the volume changes differently');
  return { look, sound: heard };
}

/** How a track differs. Its clips are compared one by one. */
export function unlikeTracks(was: Track, is: Track, reshaped: boolean): Unlike<Track>[] {
  const out: Unlike<Track>[] = [];
  const add = (field: keyof Track, says: string) => !same(was[field], is[field]) && says && out.push({ field, says });
  add('hidden', is.hidden ? 'hidden' : 'visible again');
  add('muted', is.muted ? 'muted' : 'not muted any more');
  add('solo', is.solo ? 'heard alone' : 'not heard alone any more');
  add('volume', `${num(Math.abs(is.volume - was.volume))} dB ${is.volume > was.volume ? 'louder' : 'quieter'}`);
  add('pan', is.pan > was.pan ? 'further right in the ears' : 'further left in the ears');
  add('duck', is.duck.enabled === was.duck.enabled ? 'makes way for speech differently' : is.duck.enabled ? 'gets quieter under speech' : 'does not get quieter under speech any more');
  add('bus', 'plays into another sound group');
  if (!was.captionStyle || !is.captionStyle) return out;
  const [a, b] = [was.captionStyle, is.captionStyle];
  const { size: _a, y: _y, width: _w, ...style } = a;
  const { size: _b, y: _z, width: _v, ...other } = b;
  add('captionStyle', list([a.preset === b.preset && same(style, other) ? '' : a.preset === b.preset ? 'captions look different' : 'another caption style', reshaped ? '' : list([way(a.size, b.size, 'larger captions', 'smaller captions'), way(a.y, b.y, 'captions lower down', 'captions higher up'), way(a.width, b.width, 'wider captions', 'narrower captions')])]));
  return out;
}

/** How the frame itself differs. Its size and its rate cannot be put back alone, because every clip was fitted to them. */
export function unlikeFrames(was: Sequence, is: Sequence): Unlike<Sequence>[] {
  const out: Unlike<Sequence>[] = [];
  const [from, to] = [aspectOf(was.width, was.height), aspectOf(is.width, is.height)];
  if (was.width !== is.width || was.height !== is.height) out.push({ field: 'width', says: from === to ? `${is.width} x ${is.height} instead of ${was.width} x ${was.height}` : `${to} instead of ${from}` });
  if (was.fps !== is.fps) out.push({ field: 'fps', says: `${is.fps} instead of ${was.fps} frames a second` });
  if (!same(was.background, is.background)) out.push({ field: 'background', says: 'another background' });
  if (!same(was.buses ?? [], is.buses ?? [])) out.push({ field: 'buses', says: 'the sound groups are set differently' });
  return out;
}
