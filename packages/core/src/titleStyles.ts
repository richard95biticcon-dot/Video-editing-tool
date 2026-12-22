/**
 * Styles for titles, kept in the project under a name. A style decides how the letters look and how a title moves. What a title says, where
 * it stands and how large it is are its own, so no change of a style touches them.
 */
import { motionPreset } from './motion';
import type { SavedMotion } from './shelf';
import { framesToSeconds, secondsToFrames } from './time';
import { allClips } from './timeline';
import type { Clip, MotionRef, Project, Sequence, TitleStyle, Track } from './types';
import { clone } from './util';

const MOVES = { in: 'motionIn', out: 'motionOut', loop: 'motionLoop' } as const;
type Slot = keyof typeof MOVES;
export const SLOTS = Object.keys(MOVES) as Slot[];

/** The part of a style that others follow. */
export type Look = Pick<TitleStyle, 'style' | Slot>;

/**
 * Every setting of a look by its path, such as "fill", "box.color" or "in", without the ones that make no difference: the colour of an
 * outline that has no width, or the corners of a box that is not there. The size is missing, because every title has its own.
 */
function settings({ style, ...moves }: Look): Map<string, unknown> {
  const { size: _own, stroke, shadow, box, ...letters } = style;
  const parts = {
    stroke: stroke.width ? stroke : { width: 0 },
    shadow: shadow.enabled ? shadow : { enabled: false },
    box: box.mode === 'none' ? { mode: 'none' } : box,
  };
  return new Map<string, unknown>([
    ...Object.entries(letters),
    ...Object.entries(parts).flatMap(([part, values]) => Object.entries(values).map(([key, value]): [string, unknown] => [`${part}.${key}`, value])),
    ...SLOTS.map((slot): [string, unknown] => [slot, moves[slot] && `${moves[slot].id} ${moves[slot].seconds} ${moves[slot].strength}`]),
  ]);
}

/** The settings in which two looks differ. */
export function changedSettings(a: Look, b: Look): string[] {
  const [one, other] = [settings(a), settings(b)];
  return [...new Set([...one.keys(), ...other.keys()])].filter((key) => one.get(key) !== other.get(key));
}

/** What a movement is on this clip: no entrance is longer than its title, and a camera move lasts as long as it does. */
function moveOn(clip: Clip, { id, seconds, strength }: SavedMotion, fps: number): MotionRef {
  const kind = motionPreset(id)?.kind;
  const frames = Math.max(1, secondsToFrames(seconds, fps));
  return { id, strength, duration: kind === 'camera' ? clip.duration : kind === 'loop' ? frames : Math.min(clip.duration, frames) };
}

/**
 * How a title looks, in the form of a style. A movement that is what `like` would give this clip counts as the one in there. Otherwise a
 * title that is shorter than its entrance, or stands in a timeline with another frame rate, would seem to have been changed.
 */
export function lookOf(clip: Clip, fps: number, like?: Look): Look {
  const look: Look = { style: clip.text!.style };
  for (const slot of SLOTS) {
    const ref = clip[MOVES[slot]];
    if (!ref) continue;
    const wanted = like?.[slot];
    const on = wanted && moveOn(clip, wanted, fps);
    const same = on?.id === ref.id && on.strength === ref.strength && (motionPreset(ref.id)?.kind === 'camera' || on.duration === ref.duration || on.duration === Math.min(clip.duration, ref.duration));
    look[slot] = same ? wanted! : { id: ref.id, seconds: framesToSeconds(ref.duration, fps), strength: ref.strength };
  }
  return look;
}

/** In which settings a title does not look like a style. */
export const differsIn = (clip: Clip, style: Look, fps: number): string[] => changedSettings(lookOf(clip, fps, style), style);

/** Gives a title settings of a look: all of them, or only these. */
export function dressTitle(clip: Clip, look: Look, fps: number, only: readonly string[] = differsIn(clip, look, fps)): void {
  const style = clip.text!.style as unknown as Record<string, unknown>;
  const from = clone(look.style) as unknown as Record<string, unknown>;
  for (const path of only) {
    if (path in MOVES) {
      const move = look[path as Slot];
      if (move) clip[MOVES[path as Slot]] = moveOn(clip, move, fps);
      else delete clip[MOVES[path as Slot]];
      continue;
    }
    const [key, part] = path.split('.') as [string, string?];
    const [to, source] = part ? [style[key] as Record<string, unknown>, from[key] as Record<string, unknown>] : [style, from];
    const name = part ?? key;
    if (source[name] === undefined) delete to[name];
    else to[name] = source[name];
    // An animated setting would go on as before, whatever is set.
    delete clip.keyframes[`text.style.${path}`];
  }
}

const CALLED: Record<string, string> = {
  font: 'font', weight: 'weight', italic: 'italics', lineHeight: 'line height', tracking: 'tracking', align: 'alignment', uppercase: 'capitals', fill: 'colour', fillTo: 'colour',
  accent: 'accent colour', stroke: 'outline', shadow: 'shadow', box: 'box', in: 'entrance', out: 'exit', loop: 'movement',
};
/** What people call these settings: "font, outline". */
export const settingNames = (paths: readonly string[]): string[] => [...new Set(paths.map((path) => CALLED[path.split('.')[0]!] ?? path))];

export interface Follower {
  clip: Clip;
  track: Track;
  seq: Sequence;
}

/** Every title that follows a style, in every timeline. */
export const followersOf = ({ sequences }: Pick<Project, 'sequences'>, styleId: string): Follower[] =>
  Object.values(sequences).flatMap((seq) => allClips(seq).filter(({ clip }) => clip.text?.follows === styleId).map(({ clip, track }) => ({ clip, track, seq })));

/** The style a title follows. One that has gone, or that is in another project, is none. */
export const followedBy = ({ textStyles }: Pick<Project, 'textStyles'>, clip: Clip): TitleStyle | undefined => textStyles?.[clip.text?.follows ?? ''];

/** By name, the way people look for them. */
export const titleStyles = ({ textStyles }: Pick<Project, 'textStyles'>): TitleStyle[] => Object.values(textStyles ?? {}).sort((a, b) => a.name.localeCompare(b.name));
