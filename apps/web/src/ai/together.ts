/**
 * Recordings of the same event: finds out by their sound how they lie on each other, then lines them up or makes one cut of
 * several cameras. Nothing moves when that is not sure.
 */
import {
  calmest, camerasOfShot, correctedWords, decideShots, findClip, knownMatch, levelsOf, MOST_AT_ONCE, sideBySide, turnsByMicrophone, turnsByMouths, turnsByWords, type Asset, type Clip, type Ran, type Range,
  type Rhythm, type Speaking, type View,
} from '@cutroom/core';
import { ApiFailure } from '../lib/api';
import { loadPeaks } from '../lib/media';
import type { Listened } from '../local/listening.worker';
import { listening, once } from '../local/run';
import { getProject, getSequence, run, useProjectStore } from '../state/project';
import { runTask } from '../state/tasks';
import { whenUsable } from '../state/uploads';
import { ensureFaces } from './actions';
import type { How } from './sound';

/** How a recording lies on the first one. */
export interface Fit {
  asset: Asset;
  /** Seconds into the first recording at which this one begins. */
  offset: number;
  pace: number;
  /** In how many places the sound of both was the same. Absent when it was known before. */
  places?: number;
}

const assetOf = (id: string | undefined): Asset | undefined => (id ? getProject().assets[id] : undefined);

async function listened({ id, name, hasAudio }: Asset, signal: AbortSignal): Promise<Listened> {
  if (!hasAudio) throw new ApiFailure('silent', `"${name}" has no sound, so it cannot be compared.`, 'Choose recordings that heard the same event.', 0);
  const { files } = await whenUsable(id, signal, (a) => Boolean(a.files.peaks && a.files.audio));
  return { name, audio: files.audio!, peaks: files.peaks! };
}

/** Where the others lie on the first recording. What the project knows already is not listened to again. `apart` are those that do not fit. */
export async function compareSound(first: Asset, others: Asset[], signal?: AbortSignal): Promise<{ fits: Fit[]; apart: Asset[] }> {
  const placed: Fit[] = [{ asset: first, offset: 0, pace: 1 }];
  let apart = others.filter((asset) => {
    const known = knownMatch(getProject(), first.id, asset.id);
    if (known) placed.push({ asset, ...known });
    return !known;
  });
  if (apart.length) {
    await runTask({ title: `Comparing the sound of ${others.length + 1} recordings`, kind: 'analyze', ...(signal ? { signal } : {}) }, (work) => once(listening(), work, async ({ call }) => {
      const files = new Map(await Promise.all([...placed.map((p) => p.asset), ...apart].map(async (a) => [a.id, await listened(a, work.signal)] as const)));
      // Somebody who came late may only have been recorded together with one that fits, so every one that fits is asked too.
      for (const on of placed) {
        for (const asset of apart) {
          work.progress((placed.length - 1) / others.length, `Comparing ${asset.name} with ${on.asset.name}`);
          const match = await call('match', [files.get(on.asset.id)!, files.get(asset.id)!]);
          if (!match) continue;
          placed.push({ asset, offset: on.offset + match.offset * on.pace, pace: on.pace * match.pace, places: match.places });
          apart = apart.filter((a) => a !== asset);
        }
      }
    })).done;
  }
  return { fits: placed.slice(1), apart };
}

// ---------------------------------------------------------------------------------------------------------------------
// Lining up on the timeline

export interface LinedUp {
  /** Whether anything had to go anywhere. */
  moved: boolean;
  fits: Fit[];
  apart: Asset[];
  /** Everything that is in its place now, what stayed included. */
  clipIds: string[];
  /** Pictures whose own sound is heard besides another recording of the same moment. */
  doubled: string[];
  notes: string[];
}

/** Clips with sound of the open sequence, by the recording they come from. */
function byRecording(clipIds: string[]): Map<Asset, Clip[]> {
  const out = new Map<Asset, Clip[]>();
  for (const id of clipIds) {
    const clip = findClip(getSequence(), id)?.clip;
    const asset = assetOf(clip?.assetId);
    if (clip && asset?.hasAudio) out.set(asset, [...(out.get(asset) ?? []), clip]);
  }
  return out;
}

/** How many recordings with sound these clips are made of. */
export const recordingsIn = (clipIds: string[]): number => byRecording(clipIds).size;

/**
 * The recording that stays: a picture rather than a sound, on the main track rather than above it, the one that most of the cut
 * is made of, and then the first one on the timeline. Of sounds the longest, because the others are only heard beside it.
 */
function staying(recordings: Map<Asset, Clip[]>): [Asset, Clip[]] {
  const main = new Set(getSequence().tracks.find((t) => t.role === 'main')?.clips.map((c) => c.id));
  const worth = ([asset, clips]: [Asset, Clip[]]): number[] => {
    const picture = clips.some((c) => c.kind === 'video');
    return [Number(picture), Number(clips.some((c) => main.has(c.id))), picture ? clips.length : 0, picture ? -clips[0]!.start : asset.duration];
  };
  const better = (a: number[], b: number[]): boolean => {
    const at = a.findIndex((v, i) => v !== b[i]);
    return at >= 0 && a[at]! > b[at]!;
  };
  return [...recordings].reduce((best, next) => (better(worth(next), worth(best)) ? next : best));
}

/** Moves the clips of other recordings to where they belong beside the one that stays. Refuses when none of them fits. */
export async function lineUp(clipIds: string[], { run: how, signal }: How = {}): Promise<LinedUp> {
  const { id: sequenceId } = getSequence();
  const recordings = byRecording(clipIds);
  if (recordings.size < 2) throw new ApiFailure('invalid', 'Two recordings of the same event are needed.', 'Select the clip of the camera and that of the other camera or the separate sound.', 0);
  const [kept, pieces] = staying(recordings);
  const { fits, apart } = await compareSound(kept, [...recordings.keys()].filter((a) => a !== kept), signal);
  if (!fits.length) {
    const names = apart.map((a) => `"${a.name}"`).join(' and ');
    throw new ApiFailure('no_match', `Nothing was moved: the sound of ${names} does not fit "${kept.name}".`, 'Both must have heard the same thing at the same time for a few seconds. Check that they are of the same event, or line them up by hand.', 0);
  }
  if (getSequence().id !== sequenceId) throw new ApiFailure('invalid', 'Another sequence was opened while the sound was compared.', 'Open the one with the recordings and try again.', 0);
  const picture = pieces.find((c) => c.kind === 'video') ?? pieces[0]!;
  const others = fits.flatMap(({ asset, offset, pace }) => recordings.get(asset)!.map((c) => ({ clipId: c.id, offset, pace })));
  const { output, notes } = run('line_up', { clipId: picture.id, others }, { ...how, strict: true });
  const laid = output.laid.flatMap((l) => l.clipIds);
  const seq = getSequence();
  const heard = (ids: string[]) => ids.flatMap((id) => findClip(seq, id)?.clip ?? []).filter((c) => !c.audio.muted);
  const [mine, theirs] = [heard(output.kept), heard(laid)];
  const separate = [...mine, ...theirs].some((c) => c.kind === 'audio');
  return { moved: laid.length > 0, fits, apart, clipIds: [...output.kept, ...laid], doubled: (separate ? [...mine, ...theirs] : theirs).filter((c) => c.kind === 'video').map((c) => c.id), notes };
}

/** How far the clock of a recording runs away from that of the first one, in seconds per hour. */
const driftOf = ({ pace }: Fit): number => Math.abs(pace - 1) * 3600;

/** How sure it is, in words a person can act on. */
export function sureness(fits: Fit[]): string {
  const heard = fits.flatMap((f) => (f.places === undefined ? [] : [f.places]));
  const least = Math.min(...heard);
  const drift = Math.max(...fits.map(driftOf));
  const sure = !heard.length ? 'They were compared before.' : least >= 3 ? `This is sure: their sound is the same in ${least} places.` : `Their sound is the same in ${least === 1 ? 'one place' : `${least} places`}. Play a sentence to check it.`;
  return `${sure}${drift > 0.02 ? ` The clocks run ${drift.toFixed(drift < 1 ? 2 : 1)} s an hour apart, which is evened out.` : ''}`;
}

// ---------------------------------------------------------------------------------------------------------------------
// One cut from several cameras

export interface CameraPlan {
  name?: string;
  /** `shows`: who is in the picture, by the names that `by` gives them. Nobody in particular: everybody. */
  cameras: { assetId: string; shows: string[] }[];
  /** How it is found out who speaks. People are known by the file of their microphone, by their name in the transcript, or by the file of their camera. */
  by: { microphones: string[] } | { transcript: string } | 'mouths';
  /** What people are called who are known by a file. The project remembers whom a camera shows, for name labels and for whoever the picture follows. */
  called?: Record<string, string>;
  /** The recordings that are heard. */
  sounds: string[];
  rhythm: Rhythm;
  /** Shows the cameras of everybody next to each other where a view of all of them is wanted and no camera has one. */
  sideBySide?: boolean;
  /** Seconds that whoever begins to speak is heard before they are seen. */
  voiceFirst?: number;
}

export interface CamerasCut {
  sequenceId: string;
  shots: number;
  seconds: number;
  fits: Fit[];
  /** Cameras that show one person who is never heard or seen to speak. Everybody else is shown instead. */
  silent: Asset[];
  /** Whether views of everybody were put together from several cameras. */
  shared: boolean;
  /** Clips that show the middle of their picture until somebody has looked for faces there. */
  inTheMiddle?: string[];
}

/** Seconds between two looks at how loud it is. */
const STEP = 0.01;

/** The voices that the transcript of a recording tells apart, by name. */
export const speakersIn = (assetId: string): string[] => [...new Set(correctedWords(getProject(), assetId, useProjectStore.getState().transcripts[assetId]?.words ?? []).flatMap((w) => w.speaker ?? []))];

/** Lines the recordings up, finds out who speaks when, and makes a sequence that shows whoever that is. */
export async function cutCameras({ name, cameras, by, called = {}, sounds, rhythm, sideBySide: joined = false, voiceFirst = 0 }: CameraPlan, { run: how, signal }: How = {}): Promise<CamerasCut> {
  const { id: projectId } = getProject();
  const decisive = by === 'mouths' ? [] : 'transcript' in by ? [by.transcript] : by.microphones;
  const [first, ...others] = [...new Set([...cameras.map((c) => c.assetId), ...decisive, ...sounds])].map((id) => {
    const asset = assetOf(id);
    if (!asset) throw new ApiFailure('not_found', 'One of the recordings is no longer in the library.', 'Choose them again.', 404);
    return asset;
  }) as [Asset, ...Asset[]];
  const { fits, apart } = await compareSound(first, others, signal);
  if (apart.length) throw new ApiFailure('no_match', `The sound of ${apart.map((a) => `"${a.name}"`).join(' and ')} does not fit "${first.name}", so nothing was made.`, 'Take it out of the list if it is of something else. Every recording must have heard the same event.', 0);

  const all = new Map([{ asset: first, offset: 0, pace: 1 }, ...fits].map(({ asset, offset, pace }) => [asset.id, { at: offset, pace, end: offset + asset.duration * pace }]));
  const ran = (id: string) => all.get(id)!;
  const reach = (ids: string[]): Range => ({ start: Math.min(...ids.map((id) => ran(id).at)), end: Math.max(...ids.map((id) => ran(id).end)) });
  const [seen, heard] = [reach(cameras.map((c) => c.assetId)), reach(sounds)];
  const range = { start: Math.max(seen.start, heard.start), end: Math.min(seen.end, heard.end) };

  const levels = new Map(await Promise.all([...new Set([...decisive, ...sounds])].map(async (id) => [id, levelsOf(await loadPeaks(assetOf(id)!.files.peaks!), ran(id), range, STEP)] as const)));
  const { transcripts } = useProjectStore.getState();
  const words = (id: string) => correctedWords(getProject(), id, transcripts[id]?.words ?? []).map((w) => ({ ...w, start: ran(id).at + w.start * ran(id).pace, end: ran(id).at + w.end * ran(id).pace }));
  const turns = await turnsOf(by, { cameras, range, levels, words, ran }, signal);
  if (!turns.length) throw new ApiFailure('invalid', by === 'mouths' ? 'No mouth was seen to move.' : 'Nobody was heard to speak.', 'Choose another way of finding out who speaks.', 0);
  const silent = cameras.filter(({ shows }) => shows.length && !turns.some((t) => shows.includes(t.who))).map(({ assetId }) => assetOf(assetId)!);

  const heardWords = [...new Set([...decisive, ...sounds])].flatMap(words).sort((a, b) => a.start - b.start).map((w) => ({ start: w.start - range.start, end: w.end - range.start }));
  const together = [...levels.values()].reduce((sum, next) => sum.map((db, i) => Math.max(db, next[i]!)));
  const quiet = calmest(together, STEP, heardWords);
  const views = cameras.map(({ assetId, shows }): View => ({ assetId, who: shows, wide: !shows.length, start: ran(assetId).at, end: ran(assetId).end }));
  const both = joined && !views.some((v) => v.wide) ? sideBySide(views, MOST_AT_ONCE) : null;
  const shots = decideShots(both ? [...views, both] : views, turns, range, rhythm, ({ start, end }) => range.start + quiet({ start: start - range.start, end: end - range.start }));
  if (getProject().id !== projectId) throw new DOMException('Another project was opened', 'AbortError');
  const namesOn = (assetId: string): string[] | undefined => {
    const names = cameras.find((c) => c.assetId === assetId)?.shows.map((who) => (by !== 'mouths' && 'transcript' in by ? who : called[who]));
    return names?.every((n) => n !== undefined) ? names : undefined;
  };
  const recordings = [...all].map(([assetId, { at, pace }]): Ran => {
    const shows = namesOn(assetId);
    return { assetId, at, pace, ...(shows ? { shows } : {}) };
  });
  const { output } = run('cut_cameras', { recordings, shots: shots.map(camerasOfShot), sounds, voiceFirst, ...(name ? { name } : {}) }, { ...how, strict: true });
  return { ...output, fits, silent, shared: shots.some((s) => s.assetId === both?.assetId) };
}

interface Heard {
  cameras: CameraPlan['cameras'];
  range: Range;
  levels: Map<string, Float32Array>;
  words: (id: string) => (Range & { speaker?: string })[];
  ran: (id: string) => Pick<Ran, 'at' | 'pace'>;
}

async function turnsOf(by: CameraPlan['by'], { cameras, range, levels, words, ran }: Heard, signal?: AbortSignal): Promise<Speaking[]> {
  if (by === 'mouths') {
    const close = cameras.filter((c) => c.shows.length).map((c) => c.assetId);
    await ensureFaces(close, signal, (id) => [{ start: 0, end: assetOf(id)!.duration }], 0, true);
    return turnsByMouths(close.map((id) => ({ who: id, faces: assetOf(id)!.faces!, ...ran(id) })), range);
  }
  if ('transcript' in by) return turnsByWords(words(by.transcript));
  const turns = turnsByMicrophone(by.microphones.map((id) => ({ who: id, level: levels.get(id)! })), STEP);
  return turns.map((t) => ({ ...t, start: t.start + range.start, end: t.end + range.start }));
}
