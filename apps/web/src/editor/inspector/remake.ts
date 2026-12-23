/** Following media that is being made for clips, and putting it where it belongs. */
import { allClips, exactFps, findClip, type Asset, type Clip, type Job } from '@cutroom/core';
import { create } from 'zustand';
import type { Made } from '../../ai/generate';
import { clipsFor, filmsOf, giveParts, giveSound, timelineFor, type For } from '../../ai/newSound';
import { list } from '../../lib/format';
import { showError, toast, useApp } from '../../state/app';
import { getSequence, run, runTogether, select, settleJob, timelineWith, undo, useProjectStore, type RunOptions } from '../../state/project';
import { quietJobs } from '../../state/tasks';
import { chooseTake, chooseWhole, giveVersion } from '../../takes/clip';
import { openSection } from './section';

export const active = (job: Job): boolean => job.status === 'queued' || job.status === 'running';

/** Which task belongs to which form, so that it can be followed after looking at something else. */
const useStarted = create<Record<string, string>>(() => ({}));
export const follow = (key: string, jobId: string): void => useStarted.setState({ [key]: jobId });
export function useStartedJob(key: string): Job | undefined {
  const jobId = useStarted((s) => s[key]);
  return useApp((s) => {
    const job = jobId ? s.jobs[jobId] : undefined;
    return job && active(job) ? job : undefined;
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// Where the result goes

/** Says on which timeline the clips are, when that is not the open one. */
const elsewhere = (clipIds: readonly string[]): string => {
  const seq = timelineWith(clipIds[0]!);
  return seq && seq !== getSequence() ? `${clipIds.length > 1 ? 'The clips are' : 'The clip is'} on "${seq.name}". ` : '';
};

const inLibrary = (result: Asset): void => void toast(`"${result.name}" is in your library.`, { tone: 'ai', detail: 'The clip it was made for has changed, so it was not swapped in.' });

const newest = (): number | undefined => useProjectStore.getState().history.past.at(-1)?.id;
/** Takes back what has just gone into clips, also when other things were done since. */
function putBack(clipIds: readonly string[], before: Asset, result: Asset): { label: string; run: () => void } {
  const entry = newest();
  const back = () => {
    if (newest() === entry) return undo();
    const seq = timelineWith(clipIds[0]!);
    const still = seq ? clipIds.filter((id) => findClip(seq, id)?.clip.assetId === result.id) : [];
    if (still.length === 1) chooseTake(still[0]!, before.id);
    else if (still.length) run('keep_take', { assetId: before.id, clipIds: still }, { on: seq!.id });
  };
  return { label: 'Put it back', run: back };
}

/**
 * Puts the result into the clip it was made for, unless that was removed or given other media in the meantime. What was there stays with the clip as
 * another take. `whole`: it was painted to fill the frame, so all of it is shown.
 */
export function swapIn(clipId: string, before: Asset, result: Asset, whole = false): void {
  const given = giveVersion(clipId, before.id, result.id, { whole });
  if (!given) return inLibrary(result);
  if (given === 'kept') return void toast(`"${result.name}" is ready.`, { tone: 'ai', life: 9000, detail: 'You chose another take of this clip in the meantime, so it stays with the clip as one more.', action: { label: 'Show it', run: () => void (whole ? chooseWhole : chooseTake)(clipId, result.id) } });
  toast(`"${result.name}" is in the clip now.`, { tone: 'ai', life: 9000, detail: `${elsewhere([clipId])}${whole ? 'It fills the frame, and all of what was there is seen. ' : ''}What was there before stays with the clip as another take.`, action: putBack([clipId], before, result) });
}

/** The same for every clip that shows this part of a recording by now. */
export function swapEverywhere(where: For, before: Asset, result: Asset): void {
  if ('clipId' in where) return swapIn(where.clipId, before, result);
  const given: string[] = [];
  if (timelineFor(where)) runTogether('Cut out the background', (one) => {
    for (const id of clipsFor(where, (seq) => filmsOf(seq, before.id))) if (giveVersion(id, before.id, result.id, one) === 'shown') given.push(id);
  });
  if (!given.length) return inLibrary(result);
  toast(`"${result.name}" is in ${given.length === 1 ? 'the clip' : `${given.length} clips`} now.`, { tone: 'ai', life: 9000, detail: `${elsewhere(given)}What was there before stays with each of them as another take.`, action: putBack(given, before, result) });
}

/** Lays what was cut out over its clip with a line around it. The clip keeps its picture. Without a result the clip shows its cut-out already. */
export function lineAround(clipId: string, result?: Asset): void {
  const seq = timelineWith(clipId);
  if (!seq) return void (result && inLibrary(result));
  const line = run('line_around', { clipId, ...(result ? { assetId: result.id } : {}) }, { on: seq.id })?.output.clipId;
  if (!line) return;
  if (seq.id === getSequence().id) {
    select([line], 'replace', true);
    openSection('frame');
    openSection('frame.edges', true);
  }
  toast('A line goes around it now.', {
    tone: 'ai', life: 9000, detail: `${elsewhere([clipId])}It lies over the clip and moves with it. "Border" on the right makes it wider or gives it another colour.`,
    action: { label: 'Take it off', run: () => run('delete_clips', { clipIds: [line], alone: true }, { on: seq.id }) },
  });
}

const VOICES = { 'clean-voice': ['Clean up the voice', 'The clean voice is in.'], 'change-voice': ['Say it in another voice', 'The other voice is in.'] } as const;

/** Lets clips be heard with a voice that was made from their own. */
export function swapSound(where: For, before: Asset, result: Asset, what: keyof typeof VOICES): void {
  const [step, ready] = VOICES[what];
  const given = giveSound(where, before.id, result.id, step);
  if (!given) return inLibrary(result);
  const { clipIds, shown } = given;
  if (!shown) return void toast(`"${result.name}" is ready.`, { tone: 'ai', life: 9000, detail: 'You chose another take of this sound in the meantime, so it stays with the clip as one more.', action: { label: 'Play it', run: () => run('keep_take', { assetId: result.id, clipIds }) } });
  const several = clipIds.length > 1;
  toast(ready, {
    tone: 'ai', life: 9000, action: putBack(clipIds, before, result),
    detail: `${elsewhere(clipIds)}${several ? `All ${clipIds.length} clips of this recording play it. ` : ''}It is on a track for voices, linked to the picture. The original stays with ${several ? 'each of them' : 'it'} as another take.`,
  });
}

/** Puts the parts of a recording under its clips, each on a track of its own. */
export function layParts(where: For, before: Asset, parts: readonly Asset[]): void {
  const laid = giveParts(where, before.id, parts);
  if (!laid) return void toast(`The parts of "${before.name}" are in your library.`, { tone: 'ai', detail: 'They could not be put under the clip they were made for.' });
  const action = { label: 'Put it back', run: undo };
  const tracks = `${laid.tracks.length > 1 ? 'tracks' : 'track'} ${list(laid.tracks)}`;
  if (parts.length === 1) toast(`Only one part was found: "${parts[0]!.name}".`, { tone: 'ai', life: 9000, detail: `${elsewhere(laid.clipIds)}It is on the ${tracks}. Listen once whether anything is missing.`, action });
  else toast('Its sound is in parts now.', { tone: 'ai', life: 9000, detail: `${elsewhere(laid.clipIds)}They are on the ${tracks}. Turn one down or off, and the others stay.`, action });
}

/** Waits for something that was started, then does this with it. A task that fails is announced by the app itself. */
export function whenMade(made: Made, use: (result: Asset, all: readonly Asset[]) => void): void {
  const failed = () => ['failed', 'cancelled'].includes(useApp.getState().jobs[made.jobId]?.status ?? '');
  made.all.then((all) => use(all[0]!, all)).catch((error) => failed() || showError(error));
}

/** The same for what goes into a clip. The swap says where it went, so nothing else has to say that it is ready. */
export function swapWhenMade(made: Made, swap: (result: Asset, all: readonly Asset[]) => void): void {
  quietJobs.add(made.jobId);
  whenMade(made, swap);
}

/** Starts a fresh placeholder where a clip without media is. */
export function reserveInstead(clip: Clip, name: string, made: Made): void {
  const seq = getSequence();
  const fps = exactFps(seq.fps);
  const found = findClip(seq, clip.id);
  if (!found) return;
  const kind = clip.kind === 'audio' ? 'audio' : clip.kind === 'image' ? 'image' : 'video';
  // What was cut to the time of its place keeps that place as it is.
  const placed = found.clip.timed ? run('wait_again', { clipId: clip.id, jobId: made.jobId })
    : run('add_placeholder', { kind, at: found.clip.start / fps, duration: found.clip.duration / fps, jobId: made.jobId, name, trackId: found.track.id, mode: 'overwrite', ...(clip.beat ? { beat: clip.beat } : {}) });
  if (placed) select([placed.output.clipId]);
  // Quick ones can be finished before their place existed.
  const job = useApp.getState().jobs[made.jobId];
  if (job) settleJob(job);
}

type Place = { at: number; mode: 'overwrite' } & ({ trackId: string } | { role: 'main' });

/** Puts something where a card says that a shot is missing, and takes the card and its reminder away. `put` returns the new clip. */
export function fillShot(card: Clip, put: (place: Place, seconds: number, options: RunOptions & { strict: true }) => string): void {
  const seq = getSequence();
  const fps = exactFps(seq.fps);
  // The card lies on a plain colour, which keeps the place on the main track.
  const colour = allClips(seq).find(({ clip }) => clip.kind === 'solid' && clip.start === card.start && clip.duration === card.duration);
  const reminder = seq.markers.find((m) => m.kind === 'todo' && m.at === card.start && m.name.startsWith('Shot needed'));
  const beat = card.beat ?? colour?.clip.beat;
  let made = '';
  runTogether('Put in the missing shot', (options) => {
    made = put({ at: card.start / fps, mode: 'overwrite', ...(colour ? { trackId: colour.track.id } : { role: 'main' }) }, card.duration / fps, options);
    run('delete_clips', { clipIds: [card.id] }, options);
    if (reminder) run('remove_markers', { markerIds: [reminder.id] }, options);
    if (beat) run('set_clip', { clipIds: [made], beat }, options);
  });
  if (made) select([made]);
}

/** Somebody already speaks over this, so footage put here should not bring its own sound. */
export const spokenOver = (clip: Pick<Clip, 'start' | 'duration'>): boolean => getSequence().tracks.some((t) => t.role === 'voice' && t.clips.some((c) => c.enabled && !c.audio.muted && c.start < clip.start + clip.duration && c.start + c.duration > clip.start));
