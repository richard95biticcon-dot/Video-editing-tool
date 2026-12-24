/** Another shape for a timeline, or a copy in one, and the way out for footage that is cut off at its edges then. */
import { allClips, cutOffShots, shareInSight, type CommandInput, type Project, type Sequence } from '@cutroom/core';
import { followPeople } from '../ai/framing';
import { plural } from '../lib/format';
import { toast } from '../state/app';
import { getProject, getSequence, run, undo } from '../state/project';
import { startWork } from './inspector/work';

type Aspect = NonNullable<CommandInput<'duplicate_sequence'>['aspect']>;

export interface CutOff {
  shots: number;
  /** How much of their picture is in sight, for the one in the middle. */
  percent: number;
  /** Most of them lose their top and bottom. No camera move that follows people brings that back. */
  tall: boolean;
}

/** The shots that lose most of their picture at the edges of the frame, or null. */
export function cutOffIn(project: Project, seq: Sequence): CutOff | null {
  const films = cutOffShots(project, seq).map((c) => project.assets[c.assetId!]!);
  if (!films.length) return null;
  const shares = films.map((film) => shareInSight(film, seq)).sort((a, b) => a - b);
  const tall = films.filter((film) => film.width / film.height < seq.width / seq.height).length;
  return { shots: films.length, percent: Math.round(shares[Math.floor(shares.length / 2)]! * 100), tall: tall * 2 > films.length };
}

export const cutOffWords = ({ shots, percent }: CutOff): string => (shots === 1 ? `One shot shows only ${percent}% of its picture.` : `${plural(shots, 'shot')} show only ${percent}% of their picture.`);

/** Those shots whole, on a blurred copy of themselves. */
export function showWhole(on = getSequence().id): void {
  const done = run('show_whole', {}, { on });
  if (done) toast(`${done.output.clipIds.length === 1 ? 'One shot is' : `${done.output.clipIds.length} shots are`} shown whole.`, { tone: 'ok', detail: 'A blurred copy fills the rest of the frame. "Fill" under Position and size takes one back.' });
}

/** How the pictures of the films lie in the frame. */
const lying = (seq: Sequence): string[] => allClips(seq).flatMap(({ clip }) => (clip.kind === 'video' ? JSON.stringify([clip.id, clip.transform, clip.keyframes]) : []));

/** Those shots with their people in the frame, or with what moves where no face is seen. To look for them takes a while, so it says when it is done. */
export async function keepInShot(signal?: AbortSignal): Promise<void> {
  const before = getSequence();
  const was = new Set(lying(before));
  if (!(await followPeople({}, signal ? { signal } : {}))) return;
  const moved = lying(getProject().sequences[before.id] ?? before).filter((way) => !was.has(way)).length;
  const detail = 'The frame goes with faces, and where none is seen with what moves.';
  if (!moved) toast('No shot had to move.', { tone: 'ok', detail });
  else toast(moved === 1 ? 'One shot shows another part of its picture now.' : `${moved} shots show another part of their picture now.`, { tone: 'ok', detail, action: { label: 'Undo', run: undo } });
}

function tell(title: string, otherwise: string): void {
  const seq = getSequence();
  const cut = cutOffIn(getProject(), seq);
  const action = cut?.tall ? { label: 'Show them whole', run: () => showWhole(seq.id) } : { label: 'Follow people', run: () => startWork('jobs.follow', keepInShot) };
  toast(title, { tone: 'ok', detail: cut ? `${cutOffWords(cut)} ${otherwise}` : otherwise, life: 14_000, ...(filmed(seq) ? { action } : {}) });
}
const filmed = (seq: Sequence): boolean => seq.tracks.some((t) => t.clips.some((c) => c.kind === 'video' && c.assetId));

export function reshape(aspect: string): void {
  if (run('set_sequence', { aspect: aspect as Aspect }) && filmed(getSequence())) tell(`The frame is ${aspect} now.`, 'Footage that fills it is cut off at other sides than before, so people may be out of the picture.');
}

export function copyInShape(aspect: string): void {
  if (run('duplicate_sequence', { aspect: aspect as Aspect })) tell(`This is the ${aspect} version.`, 'The one it was made from stays as it is.');
}
