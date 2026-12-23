/** The takes that stay with a clip: going through them, giving it others, and what was made for it. */
import { canReplace, clipEnd, findClip, lieFull, type Clip } from '@cutroom/core';
import type { Made } from '../ai/generate';
import { targets } from '../editor/actions';
import { groundFor } from '../editor/inspector/clips';
import { pickAssets } from '../kit';
import { toast } from '../state/app';
import { getProject, getSequence, run, runTogether, timelineWith, type RunOptions } from '../state/project';
import { currentFrame, seek } from '../state/transport';

const clipOf = (clipId: string): Clip | undefined => findClip(getSequence(), clipId)?.clip;

/** Where the picture is elsewhere, it goes to the clip. Nobody can choose between takes that are not seen. */
function watch(clipId: string): void {
  const clip = clipOf(clipId);
  const at = currentFrame();
  if (clip && (at < clip.start || at >= clipEnd(clip))) seek(clip.start);
}

/** The next take, or the one before, of what is selected or lies at the playhead. */
export function switchTake(back = false): void {
  const clipIds = targets();
  const had = clipIds.some((id) => clipOf(id)?.takes);
  if (!clipIds.length) toast('Select a clip first.', { detail: 'Then this goes through its takes.' });
  const [first] = (clipIds.length && run('next_take', { clipIds, back })?.output.switched) || [];
  if (!first) return;
  watch(first.clipId);
  if (!had) toast(`This is take ${first.take} of ${first.of}.`, { detail: 'Your library has other versions of this shot. They stay with the clip now.' });
}

export function chooseTake(clipId: string, assetId: string): void {
  const on = timelineWith(clipId)?.id;
  if (run('keep_take', { assetId, clipIds: [clipId] }, on ? { on } : {})) watch(clipId);
}

/** Lets the person pick files to keep with a clip as its takes. */
export async function addTakes(clipId: string): Promise<void> {
  const clip = clipOf(clipId);
  if (!clip) return;
  const own = clip.takes?.map((t) => t.assetId) ?? [clip.assetId!];
  const { id: projectId } = getProject();
  const picked = await pickAssets({
    title: `Other takes of "${clip.name}"`, about: 'They stay with the clip, and one key goes from one to the next. What it shows now does not change.',
    kinds: clip.kind === 'audio' ? ['audio', 'video'] : ['video', 'image'], multiple: true, fits: (a) => !own.includes(a.id) && canReplace(a, clip.kind === 'audio'),
  });
  if (picked.length && getProject().id === projectId) run('set_takes', { clipId, assetIds: [...own, ...picked] });
}

// ---------------------------------------------------------------------------------------------------------------------
// What was made for a clip

/** Shows a version that was painted to fill the frame. All of it is seen: what moved, enlarged or cut the one before is over. One step, or part of a larger one. */
export function chooseWhole(clipId: string, assetId: string, how: RunOptions = {}): boolean {
  const show = (options: RunOptions & { strict: true }) => {
    run('keep_take', { assetId, clipIds: [clipId] }, options);
    const seq = timelineWith(clipId)!;
    const { clip } = findClip(seq, clipId)!;
    run('set_clip', { clipIds: [clipId], ...lieFull(clip, getProject().assets[assetId]!, groundFor(seq, clip)) }, options);
  };
  if (!how.group) return runTogether('Paint beyond the edges', (one) => show({ ...how, ...one }));
  show({ ...how, strict: true });
  return true;
}

/**
 * Gives a clip a new version of something it shows, and shows it, unless somebody chose another take in the meantime. The version stays with the
 * clip when that is undone. The clip can be on a timeline that is not open. Null when it is gone or was given other media. `whole`: it was painted
 * to fill the frame.
 */
export function giveVersion(clipId: string, before: string, made: string, { whole, ...how }: RunOptions & { whole?: boolean | undefined } = {}): 'shown' | 'kept' | null {
  const seq = timelineWith(clipId);
  const clip = seq && findClip(seq, clipId)!.clip;
  if (!clip || (clip.assetId !== before && !clip.takes?.some((t) => t.assetId === before))) return null;
  const there = { ...how, on: seq.id };
  if (!run('join_takes', { clipId, assetIds: [made] }, there)) return null;
  if (clip.assetId !== before) return 'kept';
  return (whole ? chooseWhole(clipId, made, there) : run('keep_take', { assetId: made, clipIds: [clipId] }, there)) ? 'shown' : 'kept';
}

/** Several versions that were ordered for one place stay with the clip there, already while they are being made. */
export function joinVersions(clipId: string, versions: readonly Made[]): void {
  if (versions.length < 2) return;
  const join = (assetIds: string[]) => {
    const on = timelineWith(clipId)?.id;
    if (on && assetIds.length) run('join_takes', { clipId, assetIds }, { on });
  };
  join(versions.flatMap(({ asset }) => asset?.id ?? []));
  for (const { asset, done } of versions) if (!asset) done.then(({ id }) => join([id]), () => {});
}
