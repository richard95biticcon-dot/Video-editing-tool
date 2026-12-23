/** Following media that is being made for clips, and putting it where it belongs. */
import { allClips, exactFps, findClip, type Asset, type Clip, type Job } from '@cutroom/core';
import { create } from 'zustand';
import { sourceRange } from '../../ai/actions';
import type { Made } from '../../ai/generate';
import { showError, toast, useApp } from '../../state/app';
import { getSequence, run, runTogether, select, settleJob, undo, useProjectStore, type RunOptions } from '../../state/project';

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

/** A result that covers all of its source lines up with it; one made from a part starts with that part. */
const startIn = (clip: Clip, before: Asset, result: Asset): number => (before.duration > 0 && Math.abs(result.duration - before.duration) < 0.12 ? clip.sourceIn : 0);

const inLibrary = (result: Asset): void => void toast(`"${result.name}" is in your library.`, { tone: 'ai', detail: 'The clip it was made for has changed, so it was not swapped in.' });

const clipWith = (clipId: string, assetId: string): Clip | null => {
  const clip = findClip(getSequence(), clipId)?.clip;
  return clip?.assetId === assetId ? clip : null;
};

/** Where a spoken line that was used whole has to end so that a longer take is heard whole too. Null: leave the length alone. */
function endFor(clip: Clip, before: Asset, result: Asset, fps: number): number | null {
  const { from, to } = sourceRange(clip, fps);
  const whole = clip.kind === 'audio' && clip.speed > 0 && from < 0.1 && to > before.duration - 0.1;
  return whole && result.duration > to - from ? clip.start / fps + result.duration / clip.speed : null;
}

const newest = (): number | undefined => useProjectStore.getState().history.past.at(-1)?.id;

/** Puts the result into the clip it was made for, unless that was removed or given other media in the meantime. */
export function swapIn(clipId: string, before: Asset, result: Asset): void {
  const clip = clipWith(clipId, before.id);
  if (!clip) return inLibrary(result);
  const { sourceIn } = clip;
  const end = endFor(clip, before, result, exactFps(getSequence().fps));
  const done = runTogether('Replace media', (options) => {
    run('replace_media', { clipIds: [clipId], assetId: result.id, from: startIn(clip, before, result) }, options);
    if (end !== null) run('trim_clip', { clipId, end }, options);
  });
  if (!done) return;
  const entry = newest();
  const back = () => {
    if (newest() === entry) undo();
    else if (clipWith(clipId, result.id)) run('replace_media', { clipIds: [clipId], assetId: before.id, from: sourceIn });
  };
  toast(`"${result.name}" is in the clip now.`, { tone: 'ai', life: 9000, detail: 'What was there before is still in your library.', action: { label: 'Put it back', run: back } });
}

/** The sound of a video goes onto a track of its own first, so that the picture keeps its original. */
export function swapSound(clipId: string, before: Asset, result: Asset): void {
  const clip = clipWith(clipId, before.id);
  if (!clip) return inLibrary(result);
  const from = startIn(clip, before, result);
  const own = clip.kind === 'audio' ? clip : allClips(getSequence()).map((c) => c.clip).find((c) => c.kind === 'audio' && c.linkId && c.linkId === clip.linkId && c.assetId === before.id);
  const done = runTogether('Clean up the voice', (options) => {
    const target = own?.id ?? run('detach_audio', { clipId }, options).output.clipId;
    run('replace_media', { clipIds: [target], assetId: result.id, from }, options);
  });
  if (done) toast('The clean voice is in.', { tone: 'ai', detail: own ? 'The original is still in your library.' : 'It is on a track of its own, linked to the picture.' });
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
