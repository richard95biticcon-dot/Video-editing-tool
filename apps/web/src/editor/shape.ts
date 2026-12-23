/** Another shape for a timeline, or a copy in one, and the way out for footage that is cut off at its edges then. */
import { cutOffShots, shareInSight, type CommandInput, type Project, type Sequence } from '@cutroom/core';
import { followPeople } from '../ai/actions';
import { plural } from '../lib/format';
import { showError, toast } from '../state/app';
import { getProject, getSequence, run } from '../state/project';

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

function tell(title: string, otherwise: string): void {
  const seq = getSequence();
  const cut = cutOffIn(getProject(), seq);
  const action = cut?.tall ? { label: 'Show them whole', run: () => showWhole(seq.id) } : { label: 'Follow people', run: () => void followPeople().catch(showError) };
  toast(title, { tone: 'ok', detail: cut ? `${cutOffWords(cut)} ${otherwise}` : otherwise, life: 14_000, ...(filmed(seq) ? { action } : {}) });
}
const filmed = (seq: Sequence): boolean => seq.tracks.some((t) => t.clips.some((c) => c.kind === 'video' && c.assetId));

export function reshape(aspect: string): void {
  if (run('set_sequence', { aspect: aspect as Aspect }) && filmed(getSequence())) tell(`The frame is ${aspect} now.`, 'Footage that fills it is cut off at other sides than before, so people may be out of the picture.');
}

export function copyInShape(aspect: string): void {
  if (run('duplicate_sequence', { aspect: aspect as Aspect })) tell(`This is the ${aspect} version.`, 'The one it was made from stays as it is.');
}
