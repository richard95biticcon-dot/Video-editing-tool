/** Keeps people in the picture: finds out where they are and who they are, then frames them. */
import { allClips, alongside, clipEnd, clipSource, framesToSeconds, knownMatch, shareInSight, type CommandInput, type Sequence } from '@cutroom/core';
import { getProject, getSequence, run } from '../state/project';
import { ensureFaces, measure } from './actions';
import type { How } from './sound';
import { ensureWho } from './who';

/** Seconds. To look through a longer film for what moves would take minutes. */
const WATCHED = 1200;

/** What the frame can go with in these clips: faces, whose they are, and in films without any whatever moves. Without clip ids: in every video on the sequence. Free. */
export async function ensureSubjects(seq: Sequence, clipIds?: readonly string[], signal?: AbortSignal): Promise<void> {
  const clips = allClips(seq).map(({ clip }) => clip).filter((c) => c.kind === 'video' && c.assetId && (!clipIds || clipIds.includes(c.id)));
  const ids = [...new Set(clips.map((c) => c.assetId!))];
  await ensureFaces(ids, signal, (id) => clips.filter((c) => c.assetId === id).map((c) => clipSource(c, seq.fps)));
  await ensureWho(ids, signal);
  const faceless = ids.flatMap((id) => getProject().assets[id] ?? []).filter((a) => a.status === 'ready' && a.duration <= WATCHED && !a.worth?.along && !a.faces?.samples.some((found) => found.length) && shareInSight(a, seq) < 0.98);
  // Without it, such a shot only shows its middle.
  await Promise.all(faceless.map(({ id }) => measure(id, ['worth'], signal).catch(() => signal?.throwIfAborted())));
}

/** The same for what another camera filmed while clips are there, before it is shown in them or beside them. Only where a part of its picture stays out of sight. */
export async function ensureOther({ assetId, clipIds, from = 0, to = Infinity, beside }: CommandInput<'show_camera'>, seq: Sequence, signal?: AbortSignal): Promise<void> {
  const project = getProject();
  const camera = project.assets[assetId];
  const cut = beside || (!!camera && shareInSight(camera, seq) < 0.98);
  const seconds = (frame: number) => framesToSeconds(frame, seq.fps);
  const films = allClips(seq).flatMap(({ clip }) => (clip.kind === 'video' && clip.assetId && (clipIds ? clipIds.includes(clip.id) : seconds(clipEnd(clip)) > from && seconds(clip.start) < to) ? [{ ...clip, assetId: clip.assetId }] : []));
  // Whoever is seen already gets less room then.
  if (beside) await ensureSubjects(seq, films.map((c) => c.id), signal);
  const ranges = films.flatMap((clip) => {
    if (!camera) return [];
    const { crop: { left, right, top, bottom }, transform: { scale } } = clip;
    const match = cut || scale > 1.02 || left + right + top + bottom > 0.02 ? knownMatch(project, clip.assetId, assetId) : undefined;
    const there = match && alongside(clip, clip, match, camera.duration, seq.fps);
    return there ? [clipSource(there, seq.fps)] : [];
  });
  if (!ranges.length) return;
  await ensureFaces([assetId], signal, () => ranges);
  await ensureWho([assetId], signal);
}

/** Keeps people in the picture by panning with them, and where nobody is seen what moves. Without clip ids: every video on the open sequence. */
export async function followPeople(input: CommandInput<'auto_reframe'> = {}, { run: how, signal }: How = {}): Promise<boolean> {
  const seq = getSequence();
  await ensureSubjects(seq, input.clipIds, signal);
  return run('auto_reframe', input, { ...how, on: seq.id }) !== null;
}
