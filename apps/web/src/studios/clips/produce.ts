/** From kept moments to finished clips: fetches what is missing, then builds. */
import { facesKnown, momentRanges, runCommand, type ClipCandidate, type CommandOutput, type Project, type Transcripts } from '@cutroom/core';
import { create } from 'zustand';
import { ensureFaces, ensureTranscripts } from '../../ai/actions';
import { findCamera } from '../../ai/inset';
import { ensureLevels } from '../../ai/levels';
import { ensureShots } from '../../ai/shots';
import { plural } from '../../lib/format';
import { showError, toast } from '../../state/app';
import { getProject, run } from '../../state/project';
import { openTimeline } from '../visit';
import type { Look } from './Screen';
import { goTo } from './state';

/** What is being done right now, in words, and a way to stop it. */
export const useProducing = create<{ now: { doing: string; stop: () => void } | null }>(() => ({ now: null }));

/** Following a face needs to know where the faces are in this moment. */
export function needsFaces({ clip, assets }: Pick<Project, 'clip' | 'assets'>, moment: ClipCandidate): boolean {
  const asset = assets[moment.assetId];
  return (clip.recipe.layout === 'follow' || clip.recipe.layout === 'split') && asset?.kind === 'video' && !facesKnown(asset, momentRanges(moment));
}

/** Showing camera and screen apart needs to know where the small camera picture is. */
export function needsCamera({ clip, assets }: Pick<Project, 'clip' | 'assets'>, moment: ClipCandidate): boolean {
  const asset = assets[moment.assetId];
  return clip.recipe.layout === 'screen' && asset?.kind === 'video' && !asset.inset;
}

/** Looks for the camera picture in the recordings of these moments. False when one of them does not seem to have any. */
export async function findCameras(moments: ClipCandidate[], signal?: AbortSignal): Promise<boolean> {
  let all = true;
  for (const assetId of new Set(moments.filter((m) => needsCamera(getProject(), m)).map((m) => m.assetId))) {
    const parts = moments.filter((m) => m.assetId === assetId).flatMap((m) => momentRanges(m));
    all = (await findCamera(assetId, { parts, ...(signal ? { signal } : {}) })) !== null && all;
  }
  return all;
}

/** What could not be done, out of the notes of `build_clips`: those begin with the name of the clip. The others only say what was done. */
export const shortfalls = (notes: string[]): string[] => [...new Set(notes.flatMap((note) => /^".*?": (.+)$/s.exec(note)?.[1]?.replace(/^./, (c) => c.toUpperCase()) ?? []))];

/** Locates people in these moments. False when that did not work, which the task list has announced. */
export async function findPeople(moments: ClipCandidate[], signal?: AbortSignal): Promise<boolean> {
  try {
    await ensureFaces(moments.map((m) => m.assetId), signal, (id) => moments.filter((m) => m.assetId === id).flatMap((m) => momentRanges(m)));
    return true;
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error;
    return false;
  }
}

/** Fetches what these moments still need, such as where people are in the picture, and then cuts. `cut` answers with what it says and what could not be done. */
async function produce(chosen: ClipCandidate[], cut: () => { done: string; notes: string[] }): Promise<void> {
  if (useProducing.getState().now || !chosen.length) return;
  const control = new AbortController();
  const say = (doing: string) => useProducing.setState({ now: { doing, stop: () => control.abort() } });
  const projectId = getProject().id;
  const assetIds = [...new Set(chosen.map((c) => c.assetId))];
  say('Getting ready');
  try {
    const { recipe } = getProject().clip;
    let unheard = '';
    if (recipe.captions || recipe.removeFillers) {
      say('Listening to the recording');
      try {
        if (!(await ensureTranscripts(assetIds, { signal: control.signal, quiet: 'also failures' }))) return;
      } catch (error) {
        control.signal.throwIfAborted();
        // The clips are worth having without words, too. They can be made again once there are some.
        if ((error as Error).name !== 'AbortError') unheard = (error as Error).message;
      }
    }
    say('Finding loud and quiet passages');
    await ensureLevels(assetIds, control.signal);
    if (assetIds.some((id) => getProject().assets[id]?.hasVideo && !getProject().assets[id]!.scenes)) {
      say('Finding where the camera changes');
      await ensureShots(assetIds, control.signal);
    }
    const unseen = chosen.filter((moment) => needsFaces(getProject(), moment));
    if (unseen.length) {
      say('Finding people in the picture');
      await findPeople(unseen, control.signal);
    }
    if (chosen.some((moment) => needsCamera(getProject(), moment))) {
      say('Finding the camera picture');
      await findCameras(chosen, control.signal);
    }
    control.signal.throwIfAborted();
    if (getProject().id !== projectId) return;
    say(`Cutting ${plural(chosen.length, 'clip')}`);
    // Lets the button show what is going on before the work starts.
    await new Promise((resolve) => setTimeout(resolve, 30));
    const { done, notes } = cut();
    goTo('review');
    const missing = [unheard, ...shortfalls(notes)].filter(Boolean);
    toast(done, { tone: missing.length ? 'info' : 'ok', ...(missing.length ? { detail: missing.join(' ') } : {}) });
  } catch (error) {
    showError(error);
  } finally {
    useProducing.setState({ now: null });
  }
}

const momentsFor = (ids: string[]): ClipCandidate[] => getProject().clip.candidates.filter((c) => ids.includes(c.id));

/** One new clip for each of these moments. One that is a clip already gets another version, and the first one stays as it is. */
export const makeClips = (candidateIds: string[]): Promise<void> => produce(momentsFor(candidateIds), () => {
  const { output, notes } = run('build_clips', { candidateIds }, { strict: true });
  return { done: `${plural(output.sequences.length, 'clip')} made.`, notes };
});

/** Makes a finished clip once more, from its moment and the style as they are now. What somebody has done on its timeline is lost, so ask before: see Again.tsx. */
export const renewClip = ({ id, sequenceId }: ClipCandidate): Promise<void> => produce(momentsFor([id]), () => {
  const { output: { left }, notes } = run('renew_clips', { sequenceIds: [sequenceId!], anyway: true }, { strict: true });
  if (left[0]) throw new Error(`"${left[0].name}" stays as it is. ${left[0].reason}`);
  openTimeline(sequenceId!);
  return { done: 'The clip was made again.', notes };
});

export interface Preview {
  look: Look | null;
  seconds: number;
  notes: string[];
}

/** What the recipe would make of a moment, without touching the project. */
export function lookAt(project: Project, transcripts: Transcripts, candidateId: string): Preview {
  let n = 0;
  try {
    // The same ids every time, so the player keeps the video it has already opened.
    const { project: next, output, notes } = runCommand(project, 'build_clips', { candidateIds: [candidateId] }, { transcripts, newId: (prefix) => `${prefix}_look${n++}` });
    const [made] = (output as CommandOutput<'build_clips'>).sequences;
    return { look: { project: next, sequenceId: made!.sequenceId, subject: candidateId }, seconds: made!.seconds, notes };
  } catch (error) {
    return { look: null, seconds: 0, notes: [(error as Error).message] };
  }
}
