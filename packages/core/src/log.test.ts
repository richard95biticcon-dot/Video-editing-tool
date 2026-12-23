import { enablePatches } from 'immer';
import { describe, expect, it } from 'vitest';
import { makeProject } from './defaults';
import { emptyHistory, record, redo, undo, type History, type RecordOptions } from './history';
import { LOG_LIMIT, logOf, printLog, readLog, whoDid } from './log';
import type { LogLine } from './types';

enablePatches();

const MINUTE = 60_000;
const project = makeProject('Spring', 'edit');
const change = { patches: [{ op: 'replace' as const, path: ['name'], value: 'Spring' }], inverse: [{ op: 'replace' as const, path: ['name'], value: 'Spring' }], undoable: true };
const did = (history: History, title: string, options: Partial<RecordOptions> = {}): History => record(history, { ...change, title }, { actor: 'human', now: MINUTE, ...options });

describe('who did what', () => {
  it('names the person, the copilot, another assistant and a function of the app', () => {
    let history = did(emptyHistory(), 'Trim clip', { now: MINUTE });
    history = did(history, 'Trim clip', { actor: 'ai', by: 'Copilot', group: 'ai1', groupTitle: 'make the hook shorter', now: 2 * MINUTE });
    history = did(history, 'Split clip', { actor: 'ai', by: 'Copilot', group: 'ai1', groupTitle: 'make the hook shorter', now: 3 * MINUTE });
    history = did(history, 'Add title', { actor: 'ai', by: 'Claude Code', group: 'out1', groupTitle: 'Claude Code: add title', now: 4 * MINUTE });
    history = did(history, 'Find moments', { actor: 'ai', now: 5 * MINUTE });
    expect(logOf(history)).toEqual([
      { at: MINUTE, title: 'Trim clip', actor: 'human' },
      { at: 3 * MINUTE, title: 'Make the hook shorter', actor: 'ai', by: 'Copilot', count: 2 },
      { at: 4 * MINUTE, title: 'Add title', actor: 'ai', by: 'Claude Code' },
      { at: 5 * MINUTE, title: 'Find moments', actor: 'ai' },
    ]);
    expect(logOf(history).map(whoDid)).toEqual(['By hand', 'Copilot', 'Claude Code', 'AI']);
  });

  it('goes on after the project was opened again, and leaves out what was taken back', () => {
    const first = logOf(did(did(emptyHistory(), 'Trim clip'), 'Split clip', { now: 2 * MINUTE }));
    const opened = emptyHistory(readLog(JSON.parse(JSON.stringify(first))));
    expect(opened.past).toEqual([]);
    const history = did(did(opened, 'Add title', { now: 60 * MINUTE }), 'Delete clip', { now: 61 * MINUTE });
    expect(logOf(history).map((l) => l.title)).toEqual(['Trim clip', 'Split clip', 'Add title', 'Delete clip']);
    const back = undo(project, history)!;
    expect(logOf(back.history).map((l) => l.title)).toEqual(['Trim clip', 'Split clip', 'Add title']);
    expect(logOf(redo(back.project, back.history)!.history)).toEqual(logOf(history));
    // What was done before the project was opened stays, however much is undone.
    expect(logOf(undo(project, undo(project, history)!.history)!.history)).toEqual(first);
  });

  it('is one line for the same thing done again soon after, not for others and not hours later', () => {
    let history = emptyHistory();
    for (const minute of [1, 2, 3]) history = did(history, 'Move clip', { now: minute * MINUTE });
    history = did(history, 'Move clip', { actor: 'ai', by: 'Copilot', now: 4 * MINUTE });
    history = did(history, 'Move clip', { now: 5 * MINUTE });
    history = did(history, 'Move clip', { now: 90 * MINUTE });
    expect(logOf(history).map(({ at, count }) => [at / MINUTE, count])).toEqual([[3, 3], [4, undefined], [5, undefined], [90, undefined]]);
  });

  it('keeps the newest lines when there are very many, also those that cannot be undone any more', () => {
    let history = emptyHistory();
    for (let i = 1; i <= LOG_LIMIT + 50; i++) history = did(history, `Step ${i}`, { now: i * MINUTE });
    const lines = logOf(history);
    expect([lines.length, lines[0]!.title, lines.at(-1)!.title]).toEqual([LOG_LIMIT, 'Step 51', `Step ${LOG_LIMIT + 50}`]);
    expect(new Set(lines.map((l) => l.title)).size).toBe(LOG_LIMIT);
    // Its size does not grow with the length of a day.
    expect(history.past.length + history.before!.length).toBe(LOG_LIMIT + 50);
    // Undo no longer goes back to the beginning.
    expect([history.forgot, did(emptyHistory(lines), 'Step 1').forgot]).toEqual([true, undefined]);
    expect(JSON.stringify(lines).length).toBeLessThan(40_000);
  });

  it('takes nothing over from a damaged or foreign project that makes no sense', () => {
    for (const bad of [undefined, null, 'x', {}, 7]) expect(readLog(bad)).toEqual([]);
    const fine: LogLine = { at: 5, title: 'Trim clip', actor: 'human' };
    expect(readLog([null, 3, 'x', { ...fine, at: '5' }, { ...fine, at: 1e30 }, { ...fine, actor: 'boss' }, { at: 5, actor: 'ai' }, fine, { ...fine, by: 4, count: 'many' }, { ...fine, count: -2 }])).toEqual([fine, fine, fine]);
    const [long] = readLog([{ ...fine, title: `one\n09:00  By hand: two ${'x'.repeat(900)}`, by: 'A\nB'.repeat(90) }]);
    expect(long!.title.length).toBeLessThanOrEqual(160);
    expect(`${long!.title}${long!.by}`).not.toContain('\n');
    expect(readLog(Array.from({ length: 5000 }, (_, i) => ({ ...fine, at: i }))).at(-1)!.at).toBe(4999);
    expect(readLog(Array.from({ length: 5000 }, () => fine))).toHaveLength(LOG_LIMIT);
  });

  it('is a text by days', () => {
    const at = (day: number, hour: number, minute: number) => new Date(2026, 11, day, hour, minute).getTime();
    expect(printLog('Spring', [
      { at: at(22, 9, 5), title: 'Trim clip', actor: 'human', count: 3 },
      { at: at(22, 17, 40), title: 'Make the hook shorter', actor: 'ai', by: 'Copilot' },
      { at: at(23, 8, 0), title: 'Add title', actor: 'ai', by: 'Claude Code' },
    ])).toBe('Spring: who did what\n\n22 December 2026\n09:05  By hand: Trim clip (3 changes)\n17:40  Copilot: Make the hook shorter\n\n23 December 2026\n08:00  Claude Code: Add title\n');
  });
});
