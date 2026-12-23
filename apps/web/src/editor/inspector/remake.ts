/** Following media that is being made for clips, and putting it where it belongs. */
import { allClips, exactFps, findClip, type Asset, type Clip, type Job } from '@cutroom/core';
import { create } from 'zustand';
import type { Made } from '../../ai/generate';
import { showError, toast, useApp } from '../../state/app';
import { getSequence, run, runTogether, select, settleJob, undo, useProjectStore, type RunOptions } from '../../state/project';
import { chooseTake, chooseWhole, giveVersion } from '../../takes/clip';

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

const inLibrary = (result: Asset): void => void toast(`"${result.name}" is in your library.`, { tone: 'ai', detail: 'The clip it was made for has changed, so it was not swapped in.' });

const newest = (): number | undefined => useProjectStore.getState().history.past.at(-1)?.id;

/**
 * Puts the result into the clip it was made for, unless that was removed or given other media in the meantime. What was there stays with the clip as
 * another take. `whole`: it was painted to fill the frame, so all of it is shown.
 */
export function swapIn(clipId: string, before: Asset, result: Asset, whole = false): void {
  const given = giveVersion(clipId, before.id, result.id, { whole });
  if (!given) return inLibrary(result);
  if (given === 'kept') return void toast(`"${result.name}" is ready.`, { tone: 'ai', life: 9000, detail: 'You chose another take of this clip in the meantime, so it stays with the clip as one more.', action: { label: 'Show it', run: () => void (whole ? chooseWhole : chooseTake)(clipId, result.id) } });
  const entry = newest();
  const back = () => {
    if (newest() === entry) undo();
    else if (findClip(getSequence(), clipId)?.clip.assetId === result.id) chooseTake(clipId, before.id);
  };
  toast(`"${result.name}" is in the clip now.`, { tone: 'ai', life: 9000, detail: `${whole ? 'It fills the frame, and all of what was there is seen. ' : ''}What was there before stays with the clip as another take.`, action: { label: 'Put it back', run: back } });
}

/** The sound of a video goes onto a track of its own first, so that the picture keeps its original. */
export function swapSound(clipId: string, before: Asset, result: Asset): void {
  const clip = findClip(getSequence(), clipId)?.clip;
  if (clip?.assetId !== before.id) return inLibrary(result);
  const own = clip.kind === 'audio' ? clip : allClips(getSequence()).map((c) => c.clip).find((c) => c.kind === 'audio' && c.linkId && c.linkId === clip.linkId && c.assetId === before.id);
  const done = runTogether('Clean up the voice', (options) => {
    const target = own?.id ?? run('detach_audio', { clipId }, options).output.clipId;
    run('keep_take', { clipIds: [target], assetId: result.id }, options);
  });
  if (done) toast('The clean voice is in.', { tone: 'ai', detail: own ? 'The original stays with the clip as another take.' : 'It is on a track of its own, linked to the picture. The original stays with it as another take.' });
}

/** Waits for something that was started, then does this with it. A task that fails is announced by the app itself. */
export function whenMade(made: Made, use: (result: Asset) => void): void {
  const failed = () => ['failed', 'cancelled'].includes(useApp.getState().jobs[made.jobId]?.status ?? '');
  made.done.then(use).catch((error) => failed() || showError(error));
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
