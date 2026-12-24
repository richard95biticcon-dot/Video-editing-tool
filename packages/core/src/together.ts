/** Recordings of the same event, made side by side: several cameras, and microphones that ran on their own. */
import type { Match } from './align';
import { linkedTo, originOf, recordingOf, soundsOf } from './alternates';
import { sameName } from './speakers';
import { exactFps } from './time';
import { clipEnd, positionOfSourceTime, sourceSpan, trimHead, trimTail, type ClipLocation } from './timeline';
import { clone } from './util';
import type { Clip, Project, Ran, Sequence, Together } from './types';

type Known = Pick<Project, 'together' | 'assets'>;

/** The recordings of the event this one belongs to, itself included. Those that left the library are not among them. A repaired version of one stands in its place. */
export function ranWith({ together, assets }: Known, assetId: string): Ran[] {
  const eventOf = (id: string): Together | undefined => together?.find((t) => t.recordings.some((r) => r.assetId === id));
  const file = assets[assetId];
  const [known, origin] = [eventOf(assetId), file && originOf(assets, file)];
  const event = known ?? (origin && eventOf(origin.id));
  return (event?.recordings ?? []).flatMap((r) => {
    if (!known && r.assetId === origin!.id) return [{ ...r, assetId, at: r.at + origin!.at * r.pace }];
    return assets[r.assetId] ? [r] : [];
  });
}

/** The second of the file at which another recording was at this second of its own. */
export const sameMoment = (from: Ran, to: Ran, seconds: number): number => (from.at + seconds * from.pace - to.at) / to.pace;

/** How `b` lies on `a` when both are known to belong to one event. */
export function knownMatch(project: Known, a: string, b: string): Pick<Match, 'offset' | 'pace'> | null {
  const event = ranWith(project, a);
  const [first, second] = [event.find((r) => r.assetId === a), event.find((r) => r.assetId === b)];
  return first && second ? { offset: (second.at - first.at) / first.pace, pace: second.pace / first.pace } : null;
}

/** Whether two of these clips show the same moment of one event, as two cameras do that were filming then. */
export const showOneMoment = (project: Known, clips: readonly Clip[]): boolean => clips.some((one, i) => clips.slice(i + 1).some((other) => {
  const match = one.assetId && other.assetId && one.assetId !== other.assetId ? knownMatch(project, one.assetId, other.assetId) : null;
  return !!match && Math.abs(match.offset + other.sourceIn * match.pace - one.sourceIn) < AT_ONCE;
}));

/** Seconds by which two pictures may be apart and still count as the same moment. */
const AT_ONCE = 0.3;

/** What is heard with a shot: the sound that was taken off it, or what a recorder beside the camera took down. Both are linked to it. */
export function heardWith(project: Known, seq: Sequence, shot: Clip, linked = linkedTo(seq, shot)): ClipLocation[] {
  const own = soundsOf(seq, project.assets, shot, linked);
  if (own.length || !shot.linkId || !shot.assetId) return own;
  const ran = new Set(ranWith(project, shot.assetId).map((r) => r.assetId));
  return linked.filter(({ clip }) => clip.kind === 'audio' && ran.has(recordingOf(project.assets, clip) ?? ''));
}

/** Notes in the project that `b` belongs to the event of `a`. What was known to run together with `b` comes along. */
export function noteTogether(project: Known, one: string, two: string, { offset: apart, pace }: Pick<Match, 'offset' | 'pace'>, newId: () => string): void {
  // The recording is what is kept, not a repaired version of it: whatever else was running then is known for that one.
  const recording = (id: string): { id: string; at: number } => {
    const origin = project.assets[id] && originOf(project.assets, project.assets[id]);
    return origin && project.assets[origin.id] ? origin : { id, at: 0 };
  };
  const [{ id: a, at: aAt }, { id: b, at: bAt }] = [recording(one), recording(two)];
  if (a === b) return;
  const offset = apart + aAt - bAt * pace;
  const all = (project.together ??= []);
  const eventOf = (id: string): Together | undefined => all.find((t) => t.recordings.some((r) => r.assetId === id));
  let event = eventOf(a);
  if (!event) {
    all.push({ id: newId(), recordings: [{ assetId: a, at: 0, pace: 1 }] });
    event = all.at(-1)!;
  }
  const first = event.recordings.find((r) => r.assetId === a)!;
  const found: Ran = { assetId: b, at: first.at + offset * first.pace, pace: pace * first.pace };
  const other = eventOf(b);
  const old = other?.recordings.find((r) => r.assetId === b);
  if (other && other !== event) {
    const clock = found.pace / old!.pace;
    event.recordings.push(...other.recordings.map((r) => ({ ...r, at: found.at + (r.at - old!.at) * clock, pace: r.pace * clock })));
    all.splice(all.indexOf(other), 1);
  } else if (old) Object.assign(old, found);
  else event.recordings.push(found);
}

/** The recordings that are kept in the project as those of events, not copies of them. */
const kept = ({ together = [] }: Known): Ran[] => together.flatMap((t) => t.recordings);

/** Notes whom cameras show, as somebody said it. Where nobody did, what was said before stays. */
export function noteShown(project: Known, cameras: readonly { assetId: string; shows?: string[] | undefined }[]): void {
  for (const { assetId, shows } of cameras) {
    const file = project.assets[assetId];
    const id = kept(project).some((r) => r.assetId === assetId) ? assetId : file && originOf(project.assets, file)?.id;
    const own = shows && kept(project).find((r) => r.assetId === id);
    if (own) own.shows = [...shows];
  }
}

/** A voice has another name now. With `assetId` only among the recordings that ran with that one, because the same number is somebody else elsewhere. */
export function renameShown(project: Known, from: string, to: string, assetId?: string): void {
  const own = assetId === undefined ? kept(project) : ranWith(project, assetId).flatMap((r) => kept(project).find((k) => k.assetId === r.assetId) ?? []);
  for (const r of own) if (r.shows?.some((name) => sameName(name, from))) r.shows = [...new Set(r.shows.map((name) => (sameName(name, from) ? to : name)))];
}

/** Seconds by which picture and sound may drift apart within one clip before it is played at the pace of its own clock. */
const NOTICED = 0.01;

/**
 * What a recording has of the time that a clip of another one shows: a copy of `like` with the same place, speed and
 * direction as that clip. Null when it was not running then. `length` is that of the recording in seconds.
 */
export function alongside(clip: Clip, like: Clip, { offset, pace }: Pick<Match, 'offset' | 'pace'>, length: number, fps: number): Clip | null {
  const span = sourceSpan(clip, fps);
  const clock = Math.abs(pace - 1) * span > NOTICED ? 1 / pace : 1;
  const played = span * clock;
  // Exact in the middle, so that what is left of a drift is halved.
  let from = (clip.sourceIn + span / 2 - offset) / pace - played / 2;
  if (from + played <= 0 || from >= length || span <= 0) return null;
  // The same few milliseconds beyond an end of the file are no reason to lose a whole frame.
  if (from < 0 && from > -NOTICED) from = 0;
  else if (from + played > length && from + played < length + NOTICED) from = length - played;
  const out: Clip = { ...clone(like), start: clip.start, duration: clip.duration, sourceIn: from, speed: clip.speed * clock, reversed: clip.reversed, preservePitch: clock === 1 ? clip.preservePitch : clip.preservePitch && Math.abs(clip.speed - 1) > 1e-3 };
  if (clip.ramp) out.ramp = clip.ramp.map((p) => ({ t: p.t, speed: p.speed * clock }));
  else delete out.ramp;
  const moved = Math.round(((like.sourceIn - from) * exactFps(fps)) / (out.speed || 1));
  for (const keys of Object.values(out.keyframes)) for (const key of keys) key.t += moved;
  // The file begins later or ends earlier than the clip beside it.
  const [first, last] = [positionOfSourceTime(out, 0, fps), positionOfSourceTime(out, length, fps)].sort((x, y) => x - y) as [number, number];
  const [head, tail] = [Math.ceil(first - out.start - 1e-6), Math.ceil(clipEnd(out) - last - 1e-6)];
  if (out.duration - head - tail < 1) return null;
  trimTail(out, -tail, fps);
  trimHead(out, head, fps);
  return out;
}
