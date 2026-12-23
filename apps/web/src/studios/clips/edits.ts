/** What people do to a moment, as undoable edits. */
import { lineFrom, numbered, type ClipCandidate } from '@cutroom/core';
import { toast } from '../../state/app';
import { endLive, getProject, liveEdit, run, runTogether, useProjectStore, type RunOptions } from '../../state/project';
import { headlinesFrom, judge, titleFrom, type Judgement } from './finder';
import { endAt, halvesAt, stretchOf, type Line } from './moments';
import { listed, setClips, useClips } from './state';

type Times = Pick<ClipCandidate, 'start' | 'end'>;

const find = (id: string): ClipCandidate | undefined => getProject().clip.candidates.find((c) => c.id === id);
const LEAST = 1;

/** What the rules say about a moment with these ends, if it was them that judged it. What Claude wrote is thinned out by the edit itself. */
function judged({ assetId, origin, scores }: ClipCandidate, times: Times, lines: Line[]): Partial<Judgement> {
  if (origin === 'ai' || !Object.keys(scores).length) return {};
  const said = useProjectStore.getState().transcripts[assetId];
  return judge(lines, times, said && lineFrom(getProject(), said, times.start)) ?? {};
}

/** Moves one end while it is being dragged. Call `endLive` when it is let go. */
export function trim(id: string, edge: 'start' | 'end', seconds: number, lines: Line[]): void {
  const moment = find(id);
  if (!moment) return;
  const to = edge === 'start' ? Math.max(0, Math.min(seconds, moment.end - LEAST)) : Math.max(seconds, moment.start + LEAST);
  const times = { start: moment.start, end: moment.end, [edge]: to };
  liveEdit(`trim ${id} ${edge}`, [{ name: 'set_candidate', input: { candidateId: id, [edge]: to, ...judged(moment, times, lines) } }]);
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
  const about = { why, score, scores, warnings };
  const made = run('add_candidates', { assetId, candidates: [{ start, end, title, headline, hookLine, ...about, opening }] }, o).output.candidates[0]!;
  run('set_candidate', { candidateId: made.id, start, end, ...about }, o);
  return made.id;
}

const headlineOf = (lines: Line[], times: Times): string => {
  const inside = stretchOf(lines, times);
  return (inside && headlinesFrom(lines, inside, 1)[0]) ?? '';
};

/** Where no words give a moment its name, a number tells it from the others. */
const freshName = (name = 'My moment'): string => numbered(name, getProject().clip.candidates.map(({ title }) => ({ name: title })));

/** A moment marked by hand counts as kept: nobody marks one to throw it away. */
export function mark(assetId: string, start: number, last: number, text: string, lines: Line[]): void {
  let id = '';
  const end = endAt(lines, last);
  const ok = runTogether('Mark a moment', (o) => {
    id = add(o, { assetId, start, end, title: titleFrom(text) || freshName(), headline: headlineOf(lines, { start, end }), why: 'You marked this one yourself.' });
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

/** Cuts a moment in two before the line that is being said, or without a transcript exactly at the voice. */
export function split(id: string, at: number, lines: Line[]): void {
  const moment = find(id);
  if (!moment) return;
  const halves = halvesAt(moment, at, lines, LEAST);
  if (!halves) {
    if (lines.length) toast('This moment has only one sentence.', { detail: 'There is no place to split it.' });
    else toast('First go to the place where it should be split.', { detail: 'It has to be inside the moment, a second or more from both ends.' });
    return;
  }
  const first = { start: moment.start, end: halves.end };
  const rest = { start: halves.start, end: moment.end };
  // Nobody has judged the second half yet, so the rules do, unless there never was an opinion.
  const { why = '', ...marks } = { scores: {}, score: 0, warnings: [], ...judged({ ...moment, origin: 'human' }, rest, lines) };
  runTogether('Split the moment', (o) => {
    run('set_candidate', { candidateId: id, end: first.end, ...judged(moment, first, lines), ...(moment.opening && moment.opening.start >= first.end ? { opening: null } : {}) }, o);
    const other = add(o, { ...moment, ...rest, ...marks, title: titleFrom(halves.text) || freshName(moment.title), headline: headlineOf(lines, rest), hookLine: halves.text, why: `The second half of "${moment.title}". ${why}`.trim(), opening: null });
    if (moment.status === 'kept') run('set_candidate', { candidateId: other, status: 'kept' }, o);
  });
}

/** The moment that comes next in the recording. */
export const following = (moment: ClipCandidate): ClipCandidate | undefined =>
  getProject().clip.candidates.filter((c) => c.assetId === moment.assetId && c.id !== moment.id && c.status !== 'rejected' && c.status !== 'made' && c.start >= moment.start).sort((a, b) => a.start - b.start)[0];

/** Joins two moments, with everything that is said between them. */
export function join(id: string, lines: Line[]): void {
  const moment = find(id);
  const next = moment && following(moment);
  if (!moment || !next) return;
  const end = Math.max(moment.end, next.end);
  runTogether('Join two moments', (o) => {
    run('set_candidate', { candidateId: id, end, ...judged(moment, { start: moment.start, end }, lines), ...(next.score > moment.score ? { headline: next.headline || moment.headline } : {}) }, o);
    run('remove_ideas', { ids: [next.id] }, o);
  });
}

export function openOn(id: string, line: Pick<Line, 'start' | 'end'> | null): void {
  run('set_candidate', { candidateId: id, opening: line && { start: line.start, end: line.end } });
}
