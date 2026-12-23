import { describe, expect, it } from 'vitest';
import { runCommand, type CommandInput, type CommandName } from './commands';
import { startProject } from './defaults';
import { emptyHistory, record, undo, type History } from './history';
import { logOf } from './log';
import { rejoin, reunite } from './reunite';
import { Editor } from './commands/testing';
import type { Project } from './types';
import { clone } from './util';

/** A window with a project open, the way the app keeps it. */
class Window {
  history: History = emptyHistory();
  clock: number;
  constructor(public project: Project, private readonly name: string, start: number) {
    this.clock = start;
  }
  run<N extends CommandName>(name: N, input: CommandInput<N>): Record<string, unknown> {
    let n = 0;
    const result = runCommand(this.project, name, input, { newId: (prefix) => `${prefix}_${this.name}${this.clock}${n++}`, now: this.clock });
    this.history = record(this.history, result, { actor: 'human', now: this.clock, around: [this.project, result.project], inEditor: true });
    this.clock += 60_000;
    this.project = result.project;
    return result.output as Record<string, unknown>;
  }
  get seq() {
    return this.project.sequences[this.project.activeSequenceId]!;
  }
}

/** What comes back from the server is a copy. */
function windows() {
  const e = new Editor();
  const project = { ...startProject('edit'), assets: e.project.assets };
  const a = new Window(project, 'a', 1_000_000);
  const { sequenceId } = a.run('create_sequence', { name: 'Second', aspect: '1:1', activate: false });
  const base = clone(a.project);
  a.history = emptyHistory();
  return { base, first: base.activeSequenceId, second: sequenceId as string, mine: new Window(base, 'm', 2_000_000), theirs: new Window(clone(base), 't', 2_030_000) };
}

describe('one project in two windows', () => {
  it('goes together when each has changed another timeline, and each goes on looking at its own', () => {
    const { base, first, second, mine, theirs } = windows();
    mine.run('add_clip', { assetId: 'ast_wide', at: 0, duration: 4 });
    theirs.run('activate_sequence', { sequenceId: second });
    theirs.run('add_text', { text: 'Hello', at: 0, duration: 2 });
    theirs.run('set_ad_settings', { step: 'hooks' });
    const both = reunite(base, mine.project, clone(theirs.project))!;
    expect(both.own).toBe(true);
    expect(both.taken).toEqual([`sequences/${second}`]);
    expect(both.project.activeSequenceId).toBe(first);
    expect(both.project.sequences[first]).toEqual(mine.project.sequences[first]);
    expect(both.project.sequences[second]).toEqual(theirs.project.sequences[second]);
  });

  it('is only looked at in one of them, and then takes everything from the other one', () => {
    const { base, first, second, mine, theirs } = windows();
    mine.run('activate_sequence', { sequenceId: second });
    theirs.run('add_clip', { assetId: 'ast_wide', at: 0, duration: 4 });
    theirs.run('set_asset', { assetIds: ['ast_still'], name: 'Bottle' });
    const both = reunite(base, mine.project, clone(theirs.project))!;
    expect(both).toMatchObject({ own: false, taken: expect.arrayContaining([`sequences/${first}`, 'assets/ast_still']) });
    expect(both.taken).toHaveLength(2);
    expect(both.project.assets.ast_still!.name).toBe('Bottle');
    expect(both.project.activeSequenceId).toBe(second);
    // The timeline that is open here was deleted there.
    theirs.run('delete_sequence', { sequenceId: second });
    expect(reunite(base, mine.project, clone(theirs.project))!.project).toMatchObject({ activeSequenceId: first });
  });

  it('cannot be put together where both have changed the same timeline, but the same news in both is no change', () => {
    const { base, mine, theirs } = windows();
    for (const w of [mine, theirs]) w.run('add_assets', { assets: [{ ...base.assets.ast_wide!, id: 'ast_new', name: 'new.mp4' }] });
    expect(reunite(base, mine.project, clone(theirs.project))).toMatchObject({ own: false, taken: [] });
    mine.run('add_clip', { assetId: 'ast_new', at: 0, duration: 4 });
    expect(reunite(base, mine.project, clone(theirs.project))).toMatchObject({ own: true, taken: [] });
    theirs.run('add_clip', { assetId: 'ast_wide', at: 0, duration: 4 });
    expect(reunite(base, mine.project, clone(theirs.project))).toBeNull();
  });

  it('is left to a person when one has deleted what the other one uses', () => {
    const { base, mine, theirs } = windows();
    theirs.run('remove_assets', { assetIds: ['ast_tall'] });
    expect(reunite(base, mine.project, clone(theirs.project))!.project.assets.ast_tall).toBeUndefined();
    mine.run('add_clip', { assetId: 'ast_tall', at: 0, duration: 2 });
    expect(reunite(base, mine.project, clone(theirs.project))).toBeNull();
  });

  it('can still take back what was done here, but nothing that the other one has built on since', () => {
    const { base, first, second, mine, theirs } = windows();
    mine.run('activate_sequence', { sequenceId: second });
    mine.run('add_text', { text: 'One', at: 0, duration: 2 });
    mine.run('activate_sequence', { sequenceId: first });
    mine.run('add_clip', { assetId: 'ast_wide', at: 0, duration: 4 });
    // Saved here, taken over there and changed there.
    const [shared, before] = [clone({ ...mine.project, log: logOf(mine.history) }), mine.project];
    const other = new Window(shared, 'o', 3_000_000);
    other.run('activate_sequence', { sequenceId: second });
    other.run('add_text', { text: 'Two', at: 3, duration: 2 });
    const both = reunite(before, mine.project, clone(other.project))!;
    expect(both.own).toBe(false);
    const history = rejoin(mine.history, both.taken, [...shared.log!, ...logOf(other.history)]);
    expect(history.past.map((s) => s.title)).toEqual(mine.history.past.slice(-1).map((s) => s.title));
    expect(history.forgot).toBe(true);
    const back = undo(both.project, history)!.project;
    expect(back.sequences[first]!.tracks.flatMap((t) => t.clips)).toEqual(base.sequences[first]!.tracks.flatMap((t) => t.clips));
    expect(back.sequences[second]!.tracks.flatMap((t) => t.clips.map((c) => c.text?.text))).toEqual(['One', 'Two']);
    // Every line is on the list once.
    expect(logOf(history).map(({ at }) => at)).toEqual([...new Set(logOf(history).map(({ at }) => at))]);
    expect(logOf(history)).toHaveLength(3);
  });
});
