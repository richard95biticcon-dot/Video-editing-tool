/**
 * Pictures for a sound that was recorded by itself while cameras ran beside it. Wherever a piece of it is used, they have what was filmed at that moment,
 * and whoever speaks is shown, in the rhythm of the timeline it is on now and not of the recording.
 */
import { calmest, decideShots, otherView, turnsByWords, type Rhythm, type Shot, type View } from './cameras';
import type { Transcripts } from './commands/define';
import { clipSource } from './faces';
import { GLIMPSE } from './glimpses';
import { jumpsOn, MOVED, smoothable, type Jump } from './jumps';
import { sameName } from './speakers';
import { exactFps } from './time';
import { ranWith, sameMoment } from './together';
import type { Range } from './transcripts';
import type { Clip, Project, Ran, Sequence } from './types';
import { namedIn, saidDuring, whoIsIn } from './who';

type Known = Parameters<typeof whoIsIn>[0];

/** A piece of a recording on a timeline: the seconds in which it is heard, and the second of the file it begins with. */
export interface Played extends Range {
  assetId: string;
  from: number;
}

/** What the window for several cameras begins with. */
const RHYTHM: Rhythm = { shortest: 2, wideEvery: 30 };
/** Seconds between two places that are compared for a cut. */
const STEP = 0.04;

/** The cameras that ran beside a recording without a picture. */
export const camerasBeside = (project: Pick<Project, 'assets' | 'together'>, assetId: string): Ran[] =>
  (project.assets[assetId]?.kind === 'audio' ? ranWith(project, assetId).filter((r) => project.assets[r.assetId]!.kind === 'video' && project.assets[r.assetId]!.width > 0) : []);

/**
 * Leaves out the cameras that ran beside a sound recorder which is there as well: the same is said in all of them, and their pictures come with its lines.
 * They stay when only they have been read.
 */
export function withoutCameras<T extends { id: string }>(project: Pick<Project, 'assets' | 'together'>, files: readonly T[], isRead: (id: string) => boolean): T[] {
  const here = new Set(files.map((f) => f.id));
  const beside = new Set(files.flatMap(({ id }) => {
    const cameras = camerasBeside(project, id).map((r) => r.assetId).filter((camera) => here.has(camera));
    return isRead(id) || !cameras.some(isRead) ? cameras : [];
  }));
  return files.filter(({ id }) => !beside.has(id));
}

/** Which of the voices a camera shows. One of which nobody knows whom it shows is taken for the one with everybody. */
function viewOf(project: Known, { assetId, shows }: Ran, voices: readonly string[], transcripts: Transcripts): Pick<View, 'assetId' | 'who' | 'wide'> {
  const seen = (): string[] => {
    const { always, angles } = whoIsIn(project, assetId, transcripts);
    const found = always ? [always.name] : angles.flatMap((a) => a.people.flatMap((p) => p.name ?? []));
    return found.length ? found : [namedIn(project.assets[assetId]!.name, voices) ?? []].flat();
  };
  const names = shows ?? seen();
  const who = voices.filter((voice) => names.some((name) => sameName(name, voice)));
  return { assetId, who, wide: !names.length || (who.length > 1 && who.length === voices.length) };
}

/** The cameras that ran during all of a piece, or else those that ran during a part of it. */
function runningIn(project: Known, { assetId, from, start, end }: Played): Ran[] {
  const own = ranWith(project, assetId).find((r) => r.assetId === assetId);
  const there = camerasBeside(project, assetId).map((camera) => ({ camera, first: sameMoment(own!, camera, from), last: sameMoment(own!, camera, from + end - start), length: project.assets[camera.assetId]!.duration }));
  const whole = there.filter(({ first, last, length }) => first > -STEP && last < length + STEP);
  return (whole.length ? whole : there.filter(({ first, last, length }) => last > GLIMPSE && first < length - GLIMPSE)).map(({ camera }) => camera);
}

/** Another camera that is shown for a while, until a second of the file it stands in for. Without `until` for the whole clip, of which hardly anything would be left. */
export interface StandIn { assetId: string; until?: number }

/** Seconds that another camera stays when nobody says otherwise. */
export const STAYS = 4;
/** Seconds: in a shorter shot another camera would only flash up. */
const SHORT = 1;

/** Finds the camera that can stand in for one at some place: the closest other picture of whoever speaks there, or that of everybody. */
function lookBeside(project: Known, transcripts: Transcripts, assetId: string): (part: Range, longest: number) => StandIn | null {
  const event = ranWith(project, assetId);
  const own = event.find((r) => r.assetId === assetId);
  const said = saidDuring(project, assetId, transcripts);
  const voices = [...new Set(said.flatMap((w) => w.speaker ?? []))];
  const views = event.flatMap((r): View[] => {
    const { kind, width, duration } = project.assets[r.assetId]!;
    return own && kind === 'video' && width > 0 ? [{ ...viewOf(project, r, voices, transcripts), start: sameMoment(r, own, 0), end: sameMoment(r, own, duration) }] : [];
  });
  const [turns, quiet] = [turnsByWords(said), calmest(new Float32Array(), STEP, said)];
  return (part, longest) => {
    const until = part.end - part.start < longest + RHYTHM.shortest ? undefined : quiet({ start: part.start + longest - 1, end: part.start + longest });
    const other = otherView(views, turns, assetId, { start: part.start, end: until ?? part.end });
    return other ? { assetId: other, ...(until === undefined ? {} : { until }) } : null;
  };
}

/** The same for the clips of a timeline, whichever cameras they are from. Null where no other one shows whoever speaks, or where it would only flash up. */
export function standIns(project: Known, transcripts: Transcripts, fps: number): (clip: Clip, longest?: number) => StandIn | null {
  const known = new Map<string, ReturnType<typeof lookBeside>>();
  return (clip, longest = STAYS) => {
    const { assetId } = clip;
    if (!assetId || clip.duration < SHORT * exactFps(fps)) return null;
    if (!known.has(assetId)) known.set(assetId, lookBeside(project, transcripts, assetId));
    return known.get(assetId)!(clipSource(clip, fps), longest);
  };
}

/** The jumps that another camera can hide: so much was cut out that people sit differently, and another one shows whoever goes on speaking. `back` as in `jumpsOn`. */
export function jumpsToHide(project: Known, seq: Sequence, transcripts: Transcripts, back = false): Jump[] {
  const standIn = standIns(project, transcripts, seq.fps);
  return seq.tracks.filter((t) => t.kind === 'video' && !t.hidden).flatMap((t) => smoothable(jumpsOn(t, project.assets, seq.fps, Infinity, back))).filter(({ to, missing }) => Math.abs(missing) >= MOVED && standIn(to));
}

/** Which camera is seen while pieces of such recordings are heard, in seconds of the timeline. Nothing where none of them ran. */
export function shotsBeside(project: Known, transcripts: Transcripts, played: readonly Played[], rhythm: Partial<Rhythm> = {}): Shot[] {
  const runs: { cameras: Ran[]; pieces: Played[] }[] = [];
  for (const piece of played) {
    const [cameras, last] = [runningIn(project, piece), runs.at(-1)];
    const before = last?.pieces.at(-1);
    const goesOn = before?.assetId === piece.assetId && Math.abs(before.end - piece.start) < 0.001 && cameras.length === last!.cameras.length && cameras.every((c) => last!.cameras.some((r) => r.assetId === c.assetId));
    if (goesOn) last!.pieces.push(piece);
    else runs.push({ cameras, pieces: [piece] });
  }
  return runs.flatMap(({ cameras, pieces }): Shot[] => {
    if (!cameras.length) return [];
    const range = { start: pieces[0]!.start, end: pieces.at(-1)!.end };
    const said = saidDuring(project, pieces[0]!.assetId, transcripts);
    const words = pieces.flatMap((p) => said.flatMap((word) => {
      const [start, end] = [Math.max(p.start, p.start + word.start - p.from), Math.min(p.end, p.start + word.end - p.from)];
      return end > start ? [{ ...word, start, end }] : [];
    }));
    const voices = [...new Set(said.flatMap((w) => w.speaker ?? []))];
    const cuts = pieces.slice(1).map((p) => p.start);
    const jumps = pieces.slice(1).flatMap((p, i) => {
      const missing = p.from - (pieces[i]!.from + pieces[i]!.end - pieces[i]!.start);
      return missing < -STEP || missing >= MOVED ? [p.start] : [];
    });
    const quiet = calmest(new Float32Array(), STEP, words);
    const calm = (room: Range): number => cuts.find((cut) => cut >= room.start && cut <= room.end) ?? quiet(room);
    const views = cameras.map((camera): View => ({ ...viewOf(project, camera, voices, transcripts), ...range }));
    // Another camera right beside a cut in the talk comes with that cut. In between, one moment of it would only flash up.
    const onCut = (at: number): number => {
      const near = cuts.reduce((best, cut) => (Math.abs(cut - at) < Math.abs(best - at) ? cut : best), Infinity);
      return Math.abs(near - at) < GLIMPSE ? near : at;
    };
    return decideShots(views, turnsByWords(words), range, { ...RHYTHM, ...rhythm }, calm, jumps).map(({ assetId, start, end }) => ({ assetId, start: onCut(start), end: onCut(end) })).filter((s) => s.end > s.start);
  });
}
