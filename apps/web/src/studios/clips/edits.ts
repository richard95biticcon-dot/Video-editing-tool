/** What people do to a moment, as undoable edits. */
import type { ClipCandidate } from '@cutroom/core';
import { toast } from '../../state/app';
import { endLive, getProject, liveEdit, run, runTogether, type RunOptions } from '../../state/project';
import { headlinesFrom, titleFrom } from './finder';
import { stretchOf, type Line } from './moments';
import { listed, setClips, useClips } from './state';

const find = (id: string): ClipCandidate | undefined => getProject().clip.candidates.find((c) => c.id === id);
const LEAST = 1;

/** Moves one end while it is being dragged. Call `endLive` when it is let go. */
export function trim(id: string, edge: 'start' | 'end', seconds: number, lines: Line[]): void {
  const moment = find(id);
  if (!moment) return;
  const to = edge === 'start' ? Math.min(seconds, moment.end - LEAST) : Math.max(seconds, moment.start + LEAST);
  const opens = edge === 'start' ? lines.find((l) => l.end > to + 0.05)?.text : undefined;
  liveEdit(`trim ${id} ${edge}`, [{ name: 'set_candidate', input: { candidateId: id, [edge]: Math.max(0, to), ...(opens ? { hookLine: opens.slice(0, 500) } : {}) } }]);
}

/** The same in one go, from a button or a key. */
export function setEdge(id: string, edge: 'start' | 'end', seconds: number, lines: Line[]): void {
  trim(id, edge, seconds, lines);
  endLive();
}

/** The neighbour to look at when this one leaves the list. */
function neighbour(id: string): string | null {
  const { show, sort } = useClips.getState();
  const moment = find(id);
  const list = listed(getProject().clip.candidates, moment?.assetId, show, sort);
  const at = list.findIndex((c) => c.id === id);
  return (list[at + 1] ?? list[at - 1])?.id ?? null;
}

export function decide(id: string, status: 'suggested' | 'kept' | 'rejected'): void {
  const moment = find(id);
  if (!moment) return;
  if (moment.status === 'made') {
    toast('This moment is already a clip.', { detail: 'Delete the clip in the last step to change your mind.' });
    return;
  }
  const next = moment.status === status ? 'suggested' : status;
  const { show } = useClips.getState();
  const leaves = (next === 'rejected' && show !== 'rejected') || (show === 'kept' && next !== 'kept') || (show === 'rejected' && next !== 'rejected');
  const after = leaves ? neighbour(id) : id;
  run('set_candidate', { candidateId: id, status: next });
  setClips({ chosen: after });
}

export function remove(id: string): void {
  const after = neighbour(id);
  run('remove_ideas', { ids: [id] });
  setClips({ chosen: after });
}

/** Adds a moment exactly as marked. `add_candidates` alone would move its ends to the nearest sentence. */
function add(o: RunOptions & { strict: true }, moment: Pick<ClipCandidate, 'assetId' | 'start' | 'end' | 'title'> & Partial<ClipCandidate>): string {
  const { assetId, start, end, title, headline = '', hookLine = '', why = '', score = 0, scores = {}, warnings = [], opening = null } = moment;
  const made = run('add_candidates', { assetId, candidates: [{ start, end, title, headline, hookLine, why, score, scores, warnings, opening }] }, o).output.candidates[0]!;
  run('set_candidate', { candidateId: made.id, start, end }, o);
  return made.id;
}

const headlineOf = (lines: Line[], times: Pick<ClipCandidate, 'start' | 'end'>): string => {
  const inside = stretchOf(lines, times);
  return (inside && headlinesFrom(lines, inside, 1)[0]) ?? '';
};

/** A moment marked by hand counts as kept: nobody marks one to throw it away. */
export function mark(assetId: string, start: number, end: number, text: string, lines: Line[]): void {
  let id = '';
  const ok = runTogether('Mark a moment', (o) => {
    id = add(o, { assetId, start, end, title: titleFrom(text) || 'My moment', headline: headlineOf(lines, { start, end }), hookLine: text.slice(0, 500), why: 'You marked this one yourself.' });
    run('set_candidate', { candidateId: id, status: 'kept' }, o);
  });
  if (ok) setClips({ chosen: id, show: 'open' });
}

/** A second version of the same moment, to post on another day with another opening. */
export function duplicate(id: string): void {
  const moment = find(id);
  if (!moment) return;
  let copy = '';
  if (runTogether('Copy the moment', (o) => {
    copy = add(o, { ...moment, title: `${moment.title}, other version`.slice(0, 200) });
    run('set_candidate', { candidateId: copy, status: 'kept' }, o);
  })) setClips({ chosen: copy });
}

/** Cuts a moment in two before the line that is being said. */
export function split(id: string, at: number, lines: Line[]): void {
  const moment = find(id);
  if (!moment) return;
  const inside = lines.filter((l) => l.start > moment.start + LEAST && l.start < moment.end - LEAST);
  const second = inside.reduce<Line | null>((best, l) => (!best || Math.abs(l.start - at) < Math.abs(best.start - at) ? l : best), null);
  const before = second && lines[lines.indexOf(second) - 1];
  if (!second || !before || before.end <= moment.start) {
    toast('This moment has only one sentence.', { detail: 'There is no place to split it.' });
    return;
  }
  runTogether('Split the moment', (o) => {
    run('set_candidate', { candidateId: id, end: before.end, ...(moment.opening && moment.opening.start >= before.end ? { opening: null } : {}) }, o);
    const other = add(o, { ...moment, start: second.start, title: titleFrom(second.text), headline: headlineOf(lines, { start: second.start, end: moment.end }), hookLine: second.text, why: `The second half of "${moment.title}".`, opening: null });
    if (moment.status === 'kept') run('set_candidate', { candidateId: other, status: 'kept' }, o);
  });
}

/** The moment that comes next in the recording. */
export const following = (moment: ClipCandidate): ClipCandidate | undefined =>
  getProject().clip.candidates.filter((c) => c.assetId === moment.assetId && c.id !== moment.id && c.status !== 'rejected' && c.status !== 'made' && c.start >= moment.start).sort((a, b) => a.start - b.start)[0];

/** Joins two moments, with everything that is said between them. */
export function join(id: string): void {
  const moment = find(id);
  const next = moment && following(moment);
  if (!moment || !next) return;
  runTogether('Join two moments', (o) => {
    run('set_candidate', { candidateId: id, end: Math.max(moment.end, next.end), ...(next.score > moment.score ? { headline: next.headline || moment.headline } : {}) }, o);
    run('remove_ideas', { ids: [next.id] }, o);
  });
}

export function openOn(id: string, line: Pick<Line, 'start' | 'end'> | null): void {
  run('set_candidate', { candidateId: id, opening: line && { start: line.start, end: line.end } });
}
