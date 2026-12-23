/** What everything that watches a film has in common: how far it is, what came of it, and what follows already. */
import { clockTime, exactFps, type Clip, type Job } from '@cutroom/core';
import { Crosshair, X } from 'lucide-react';
import { lostWords, type Followed, type Ways } from '../../ai/seeing';
import { showError, toast, useApp } from '../../state/app';
import { getSequence, undo, useSequence } from '../../state/project';
import { cancelJob } from '../../state/tasks';
import { seek } from '../../state/transport';
import { Button, IconButton, Progress } from '../../ui';
import { useCorrections } from '../preview/mark';
import { ChoiceRow, plain } from './fields';
import { active } from './remake';
import { Part } from './section';
import own from './seeing.module.css';

const looksAt = (job: Job, assetIds: readonly (string | null | undefined)[]): boolean => job.provider === 'local' && job.kind === 'analyze' && active(job) && !!job.assetId && assetIds.includes(job.assetId);

/** Work that is going on, how far it is, and the way out. `share` is 0 until it has begun. */
export function Going({ message, share, ai, onCancel }: { message: string; share: number | null; ai?: boolean | undefined; onCancel?: (() => void) | undefined }) {
  return (
    <Part className={own.looking}>
      <p><span>{message}</span>{!!share && <b>{Math.round(share * 100)}%</b>}</p>
      <Progress value={share} {...(ai ? { tone: 'ai' as const } : {})} />
      {onCancel && <div><Button size="sm" onClick={onCancel}>Cancel</Button></div>}
    </Part>
  );
}

/** How far the look at a film is. This browser does one at a time. */
export function Looking({ assetIds, ai }: { assetIds: readonly (string | null | undefined)[]; ai?: boolean }) {
  const job = useApp((s) => Object.values(s.jobs).find((j) => looksAt(j, assetIds)));
  return (
    <Going
      message={job?.message ?? (job?.status === 'queued' ? 'Waiting for its turn' : 'Looking at the film')} share={job?.status === 'running' ? job.progress : 0} ai={ai}
      onCancel={job && (() => void cancelJob(job.id).catch(showError))}
    />
  );
}

/** What can be done where something was lost for good. */
export interface Offer {
  label: string;
  run: () => void;
}

/** Marks it again at the moment it was lost. */
export const markAgain = ({ lost }: Followed, again: () => void, label = 'Mark it again there'): Offer | undefined => {
  const covered = lost.find((l) => l.why === 'covered' && l.back === undefined);
  return covered && { label, run: () => { go(covered.at); again(); } };
};

const go = (at: number) => seek(Math.round(at * exactFps(getSequence().fps)));

/** Says what came of following something, and offers what to do next. */
export function tell(what: string, done: Followed, offer?: Offer): void {
  const [odd] = done.unsure;
  toast(`${what} from ${clockTime(done.from)} to ${clockTime(done.to)}.`, {
    tone: odd === undefined ? 'ok' : 'info', life: 12000, detail: lostWords(done),
    action: offer ?? (odd !== undefined ? { label: 'Look there', run: () => go(odd) }
      : { label: 'Undo', run: undo }),
  });
}

/** Something that follows already: goes to where it begins, goes on from here, and ends it. */
export function Follower({ name, from, to, onGoOn, end, onEnd }: { name: string; from: number; to: number; onGoOn?: () => void; end: string; onEnd: () => void }) {
  const fps = useSequence((s) => exactFps(s.fps));
  return (
    <div>
      <button type="button" title="Go to where it begins" onClick={() => seek(from)}><span>{name}</span><small>{clockTime(from / fps)} to {clockTime(to / fps)}</small></button>
      {onGoOn && <IconButton size="sm" label="Mark it again at the playhead, and go on from there" icon={<Crosshair size={13} />} onClick={onGoOn} />}
      <IconButton size="sm" label={end} icon={<X size={13} />} onClick={onEnd} />
    </div>
  );
}

const CORRECTIONS = [
  { value: 'all' as const, label: 'Everywhere', title: 'What you move is put right for the whole path' },
  { value: 'on' as const, label: 'From here on', title: 'For something that slipped here. What comes before the playhead stays as it is' },
];
/** Where a change by hand counts, for something that goes along already. */
export function CorrectionsRow() {
  const onwards = useCorrections((s) => s.onwards);
  return <ChoiceRow label="Corrections" words="correct drift slipped moved corner" options={CORRECTIONS} property={plain<'all' | 'on'>(onwards ? 'on' : 'all', (v) => useCorrections.setState({ onwards: v === 'on' }), () => {})} />;
}

export type Direction = 'both' | 'on' | 'back';
const DIRECTIONS = [
  { value: 'both' as const, label: 'All of it', title: 'From this moment to both ends of the clip' }, { value: 'back' as const, label: 'Before', title: 'From this moment back to the start of the clip' },
  { value: 'on' as const, label: 'After', title: 'From this moment on to the end of the clip' },
];
export const waysOf = (direction: Direction): Ways => ({ back: direction !== 'on', on: direction !== 'back' });

export function DirectionRow({ direction, onChange }: { direction: Direction; onChange: (direction: Direction) => void }) {
  return <ChoiceRow label="Follow it" words="direction forwards backwards" options={DIRECTIONS} property={plain<Direction>(direction, onChange, () => {})} />;
}
