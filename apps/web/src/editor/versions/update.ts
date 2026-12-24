/** Brings what was changed in one timeline into the others that belong to it. The work itself is the edit `update_versions`. */
import { allClips, clipSource, CommandError, exactFps, holdsWork, keepsPlaces, newsFor, openingEnd, runCommand, sameShape, sequenceDuration, versionsOf, type Project, type Sequence, type Version } from '@cutroom/core';
import { ensureFaces } from '../../ai/actions';
import { plural } from '../../lib/format';
import { toast } from '../../state/app';
import { getProject, run, runTogether, useProjectStore } from '../../state/project';

/** The timelines an update of this one is meant for. */
export const expected = (project: Project, from: Sequence): Version[] => versionsOf(project, from).filter((v) => v.expected);

const kindOf = (seqs: readonly Sequence[]): string => (seqs.every((s) => s.variant) ? 'ad' : 'version');
/** "5 ads" when all of them are ads, "5 versions" otherwise. */
export const countOf = (seqs: readonly Sequence[]): string => plural(seqs.length, kindOf(seqs));
/** What the buttons say that open the dialog: "Update the other 5 ads". */
export const updateLabel = (seqs: readonly Sequence[]): string => (seqs.length > 1 ? `Update the other ${countOf(seqs)}` : seqs.length ? `Update the other ${kindOf(seqs)}` : 'Update the others');

/** Whether an update from this one would replace somebody's work. Null when nobody knows. In another shape, what was put in its place there stays. */
export const holds = (from: Sequence, { seq, part }: Version): boolean | null => holdsWork(seq, part ?? 'body', keepsPlaces(from, seq) ? 'kept' : 'lost');
/** Those that are marked before anybody has said anything. Work by hand is only ever replaced by somebody who marks it. */
export const takenAnyway = (from: Sequence, v: Version): boolean => v.expected && v.step !== 'same' && holds(from, v) === false;

/** Those that do not have what was changed in this one last. One that somebody has worked on is meant to be different, so it is not among them. */
export const behind = (project: Project, from: Sequence): Sequence[] => expected(project, from).filter((v) => v.step === 'behind' && holds(from, v) === false).map((v) => v.seq);
/** The one that has changes this one does not have yet, the latest when there are several. */
export const ahead = (project: Project, seq: Sequence): Sequence | undefined => newsFor(project, seq).find(({ from, version }) => holds(from, version) === false)?.from;

export interface Outcome {
  /** Seconds of its own opening that stay. */
  kept: number;
  /** How many things stay where somebody has put them there. */
  places: number;
  /** How long it is afterwards. */
  seconds: number;
  notes: string[];
  /** Why it cannot be updated, although it belongs here. */
  problem: string | null;
}

const outcomes = new WeakMap<Project, Map<string, Outcome>>();

/** What an update would do to one version, tried on a copy. */
export function outcomeOf(project: Project, from: Sequence, { seq, part }: Version): Outcome {
  const known = outcomes.get(project) ?? new Map<string, Outcome>();
  outcomes.set(project, known);
  const key = `${from.id} ${seq.id}`;
  let outcome = known.get(key);
  if (!outcome) {
    const kept = part === 'body' ? openingEnd(seq) / exactFps(seq.fps) : 0;
    try {
      const { project: next, notes, output } = runCommand(project, 'update_versions', { from: from.id, to: [seq.id], part: part ?? 'body' }, { transcripts: useProjectStore.getState().transcripts });
      const after = next.sequences[seq.id]!;
      const { updated } = output as { updated: { keptPlaces?: number }[] };
      outcome = { kept, places: updated[0]?.keptPlaces ?? 0, seconds: sequenceDuration(after) / exactFps(after.fps), notes, problem: null };
    } catch (error) {
      if (!(error instanceof CommandError)) throw error;
      outcome = { kept, places: 0, seconds: sequenceDuration(seq) / exactFps(seq.fps), notes: [], problem: [error.message, error.hint].filter(Boolean).join(' ') };
    }
    known.set(key, outcome);
  }
  return outcome;
}

/** A frame of another shape cuts footage off at other sides, so whoever is in it has to be known first. */
export async function findPeople(from: Sequence, targets: readonly Sequence[], signal: AbortSignal): Promise<void> {
  if (targets.every((t) => sameShape(from, t))) return;
  const shots = allClips(from).map(({ clip }) => clip).filter((c) => c.kind === 'video' && c.assetId && c.fit === 'cover');
  // Without them the same part of every shot stays in the middle.
  await ensureFaces(shots.map((c) => c.assetId!), signal, (id) => shots.filter((c) => c.assetId === id).map((c) => clipSource(c, from.fps))).catch(() => {});
}

/** Updates all of these in one undo step. False when nothing was changed, as after `signal` called it off. */
export async function update(fromId: string, versions: readonly Version[], signal: AbortSignal): Promise<boolean> {
  const { id, sequences } = getProject();
  await findPeople(sequences[fromId]!, versions.map((v) => v.seq), signal);
  if (signal.aborted || getProject().id !== id || !getProject().sequences[fromId]) return false;
  const notes: string[] = [];
  const done = runTogether('Update versions', (how) => {
    // The other shapes first: other openings in those take over what somebody has put in its place there.
    for (const part of ['all', 'body'] as const) {
      const to = versions.filter((v) => v.part === part && getProject().sequences[v.seq.id]).map((v) => v.seq.id);
      if (to.length) notes.push(...run('update_versions', { from: fromId, to, part }, how).notes);
    }
  });
  if (!done) return false;
  toast(`${countOf(versions.map((v) => v.seq))} brought up to date.`, { tone: 'ok', detail: notes[0] ? [notes[0], notes.length > 1 && `${plural(notes.length - 1, 'more note')} like this.`].filter(Boolean).join(' ') : 'Look at them before they go out. Undo brings the old ones back.' });
  return true;
}

/** For timelines nobody marked: the first clip on the main track is the opening. */
export function markOpenings(seqs: readonly Sequence[]): boolean {
  const open = getProject().activeSequenceId;
  return runTogether('Mark the openings', (how) => {
    for (const seq of seqs) {
      const first = seq.tracks.find((t) => t.role === 'main')?.clips[0];
      if (!first) continue;
      run('activate_sequence', { sequenceId: seq.id }, how);
      run('set_clip', { clipIds: [first.id], beat: 'hook' }, how);
    }
    run('activate_sequence', { sequenceId: open }, how);
  });
}
