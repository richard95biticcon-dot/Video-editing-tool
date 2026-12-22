import { expect, it } from 'vitest';
import { takesOf, type Reel } from './tape';

const reel = (id: string, take: string, projectId: string, startedAt: number): Reel => ({ id, take, projectId, startedAt, name: 'Recording', what: 'camera', type: 'video/webm', seconds: 5, bytes: 100 });
const ids = (takes: Reel[][]) => takes.map((take) => take.map((r) => r.id));

it('keeps the files of one take together, and puts the newest take first', () => {
  expect(ids(takesOf([reel('old', 't1', 'p', 1), reel('screen', 't2', 'p', 5), reel('camera', 't2', 'p', 5)], 'p', null))).toEqual([['screen', 'camera'], ['old']]);
});
it('offers what is left of a deleted project, and never what waits for another one', () => {
  const reels = [reel('mine', 't1', 'p', 3), reel('waits', 't2', 'q', 2), reel('gone', 't3', 'deleted', 1)];
  expect(ids(takesOf(reels, 'p', ['p', 'q']))).toEqual([['mine'], ['gone']]);
  expect(ids(takesOf(reels, 'p', null))).toEqual([['mine']]);
});
