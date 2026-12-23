/** Says so when a new timeline has taken the shape of its first shot, or has not. Many videos made here are upright, however they were filmed. */
import { allClips, aspectOf, frameFor, type Asset, type Project, type Sequence } from '@cutroom/core';
import { toast } from '../state/app';
import { getProject, run, useProjectStore } from '../state/project';

type Size = Pick<Sequence, 'width' | 'height'>;
const shape = ({ width, height }: Size): string => aspectOf(width, height);

/** The films on a timeline, the first one first. */
const filmsOn = ({ assets }: Project, seq: Sequence): Asset[] =>
  allClips(seq).filter(({ clip }) => clip.kind === 'video').sort((a, b) => a.clip.start - b.clip.start).flatMap(({ clip }) => assets[clip.assetId ?? ''] ?? []);

/** Offers another shape than the one the timeline has. It is as good an hour later, unless the timeline is gone or has it by then. */
function offer(said: string, seq: Sequence, { width, height }: Size, label: string): void {
  const change = () => {
    const now = getProject().sequences[seq.id];
    if (now && (now.width !== width || now.height !== height)) run('set_sequence', { sequenceId: seq.id, width, height });
  };
  toast(said, { life: 20_000, lasting: true, detail: `${seq.width} × ${seq.height}, ${seq.fps} frames per second.`, action: { label, run: change } });
}

/** Watches until the returned function is called. */
export function watchFirstShot(): () => void {
  return useProjectStore.subscribe(({ project, history }, { project: before }) => {
    if (!project || project === before || project.id !== before?.id) return;
    const was = before.sequences[project.activeSequenceId];
    const seq = project.sequences[project.activeSequenceId]!;
    // Somebody who chooses the shape in the settings changes no track.
    if (!was?.asShot || seq.asShot || seq.tracks === was.tracks) return;
    const [first, ...others] = filmsOn(project, seq);
    if (!first) return;
    const several = others.some((film) => film.id !== first.id);
    const [then, now, own] = [shape(was), shape(seq), shape(frameFor(first))];
    if (then !== now) offer(`The video is ${now} now, like ${several ? 'most of its shots' : 'its first shot'}.`, seq, was, `Keep it ${then}`);
    // An assistant has been told, and decides.
    else if (own !== now && !several && history.past.at(-1)?.actor !== 'ai') offer(`The video stays ${now}, like most of your films.`, seq, frameFor(first), `Make it ${own}`);
  });
}
