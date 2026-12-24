import { describe, expect, it } from 'vitest';
import { Editor } from './commands/testing';
import { emptyHistory, lasting, nextOn, record, redo, STEPS_LAST_MS, undo, withoutLeftovers, withOpen, type History } from './history';
import { runCommand } from './commands';
import { logOf } from './log';
import { timelinesOf } from './timeline';
import type { Project } from './types';

function back(e: Editor): void {
  const { project, history } = undo(e.project, e.history)!;
  Object.assign(e, { project, history });
}

describe('a step that is taken back while the timeline it made is open', () => {
  it('opens the one a scene lay on', () => {
    const e = new Editor();
    const home = e.seq.id;
    const { sequenceId } = e.run<{ sequenceId: string }>('add_ready_scene', { scene: 'name', at: 0 });
    // Opening it is no step of its own.
    e.run('activate_sequence', { sequenceId });
    back(e);
    expect(e.project.sequences[sequenceId]).toBeUndefined();
    expect(e.project.activeSequenceId).toBe(home);
  });

  it('opens the one a version was made from', () => {
    const e = new Editor();
    const pattern = e.seq.id;
    e.run('add_text', { text: 'Only {price}', at: 0 });
    e.run('create_sequence', { name: 'Another' });
    e.run('activate_sequence', { sequenceId: pattern });
    const { sequences } = e.run<{ sequences: { sequenceId: string }[] }>('fill_table', { rows: [{ price: '€49' }] });
    e.run('activate_sequence', { sequenceId: sequences[0]!.sequenceId });
    back(e);
    expect(e.project.activeSequenceId).toBe(pattern);
  });

  it('holds for what is done again, too', () => {
    const e = new Editor();
    const home = e.seq.id;
    const { sequenceId } = e.run<{ sequenceId: string }>('create_sequence', { name: 'Second', activate: false });
    e.run('delete_sequence', { sequenceId });
    back(e);
    e.run('activate_sequence', { sequenceId });
    expect(redo(e.project, e.history)!.project.activeSequenceId).toBe(home);
  });

  it('leaves a project alone that has one open, and never opens a scene by itself', () => {
    const e = new Editor();
    expect(withOpen(e.project)).toBe(e.project);
    const home = e.seq.id;
    e.run('add_ready_scene', { scene: 'name', at: 0 });
    expect(withOpen({ ...e.project, activeSequenceId: 'seq_gone' }).activeSequenceId).toBe(home);
  });
});

describe('scenes that nothing shows any more', () => {
  const add = (e: Editor) => e.run<{ clipId: string; sequenceId: string }>('add_ready_scene', { scene: 'name', at: 0 });

  it('stay as long as they can be brought back, and are gone the next time the project is opened', () => {
    const e = new Editor();
    const [kept, gone] = [add(e), add(e)];
    e.run('create_sequence', { name: 'Not used yet', activate: false });
    expect(withoutLeftovers(e.project)).toBe(e.project);
    e.run('delete_clips', { clipIds: [gone.clipId] });
    expect(e.project.sequences[gone.sequenceId]).toBeDefined();
    const opened = withoutLeftovers(e.project);
    expect(Object.keys(opened.sequences)).toEqual(Object.keys(e.project.sequences).filter((id) => id !== gone.sequenceId));
    expect(opened.sequences[kept.sequenceId]).toBe(e.project.sequences[kept.sequenceId]);
    expect(timelinesOf(opened)).toEqual(timelinesOf(e.project));
  });

  it('stay when one of them is open, or lies in a timeline that does', () => {
    const e = new Editor();
    const { clipId, sequenceId } = add(e);
    e.run('nest_clips', { clipIds: [clipId], name: 'Inside' });
    expect(withoutLeftovers(e.project)).toBe(e.project);
    const other = add(e);
    e.run('delete_clips', { clipIds: [other.clipId] });
    e.run('activate_sequence', { sequenceId: other.sequenceId });
    expect(withoutLeftovers(e.project).sequences).toHaveProperty(other.sequenceId);
    expect(withoutLeftovers(e.project).sequences).toHaveProperty(sequenceId);
  });
});

/** Somebody in the editor, where every step knows the timeline that was open. */
class Person {
  project: Project;
  history: History = emptyHistory();
  inEditor = true;
  private ids = 0;

  constructor(from = new Editor()) {
    this.project = from.project;
  }

  run<T = unknown>(name: string, input: unknown, group?: string): T {
    const before = this.project;
    const result = runCommand(before, name, input, { newId: (prefix) => `${prefix}_h${++this.ids}` });
    this.project = result.project;
    this.history = record(this.history, result, { actor: 'human', now: ++this.ids * 10_000, around: [before, result.project], inEditor: this.inEditor, ...(group ? { group } : {}) });
    return result.output as T;
  }

  open(sequenceId: string): void {
    this.run('activate_sequence', { sequenceId });
  }

  go(way: 'undo' | 'redo'): string | undefined {
    const { entry } = nextOn(way, this.project, this.history);
    if (entry) Object.assign(this, (({ project, history }) => ({ project, history }))((way === 'undo' ? undo : redo)(this.project, this.history, entry)!));
    return entry?.title;
  }

  /** Two timelines, with the second one open. */
  second(): [string, string] {
    const first = this.project.activeSequenceId;
    this.run('set_sequence', { name: 'First' });
    const { sequenceId } = this.run<{ sequenceId: string }>('create_sequence', { name: 'Second' });
    return [first, sequenceId];
  }

  texts = (id: string): string[] => this.project.sequences[id]!.tracks.flatMap((t) => t.clips.flatMap((c) => c.text?.text ?? []));
}

describe('undo on the timeline that is open', () => {
  it('leaves what was done on another one since, and nobody is carried there', () => {
    const p = new Person();
    const [first, second] = p.second();
    p.run('add_text', { text: 'two', at: 0 });
    p.open(first);
    p.run('add_text', { text: 'one', at: 0 });
    p.open(second);
    p.run('add_text', { text: 'three', at: 4 });
    p.open(first);
    expect(p.go('undo')).toBe('Add text');
    expect([p.texts(first), p.texts(second)]).toEqual([[], ['two', 'three']]);
    expect(p.project.activeSequenceId).toBe(first);
    expect(p.go('redo')).toBe('Add text');
    expect(p.texts(first)).toEqual(['one']);
    p.open(second);
    p.go('undo');
    p.go('undo');
    expect([p.texts(first), p.texts(second)]).toEqual([['one'], []]);
    // The next one made this timeline, so it goes, and the one before is open again.
    p.go('undo');
    expect(p.project.sequences[second]).toBeUndefined();
    expect(p.project.activeSequenceId).toBe(first);
  });

  it('comes to the same as if the others had never been there', () => {
    const p = new Person();
    const [first, second] = p.second();
    p.open(first);
    const was = p.project.sequences;
    for (let i = 0; i < 6; i++) {
      p.open([first, second][i % 2]!);
      p.run('add_text', { text: `${i}`, at: i });
    }
    p.open(first);
    for (let i = 0; i < 3; i++) p.go('undo');
    expect(p.project.sequences[first]).toEqual(was[first]);
    expect(p.texts(second)).toEqual(['1', '3', '5']);
    for (let i = 0; i < 3; i++) p.go('redo');
    expect(p.texts(first)).toEqual(['0', '2', '4']);
    expect(p.history.future).toEqual([]);
  });

  it('reaches what lies in it, and what is no part of any timeline', () => {
    const p = new Person();
    const [first, second] = p.second();
    p.open(first);
    const { sequenceId } = p.run<{ sequenceId: string }>('add_ready_scene', { scene: 'name', at: 0 });
    p.open(sequenceId);
    p.run('add_text', { text: 'inside', at: 0 });
    // Inside the scene the step that laid it there is not to be seen.
    expect(p.go('undo')).toBe('Add text');
    expect(p.go('undo')).not.toBe('Add text');
    p.go('redo');
    p.open(first);
    p.go('redo');
    expect(p.texts(sequenceId)).toContain('inside');
    p.open(first);
    expect(p.go('undo')).toBe('Add text');
    p.open(second);
    p.run('create_bin', { name: 'Shots' });
    p.open(first);
    p.go('undo');
    expect(Object.keys(p.project.bins)).toHaveLength(0);
  });

  it('does not take away what a studio made as a whole, but what it changed there', () => {
    const p = new Person();
    const [first] = p.second();
    p.inEditor = false;
    const { sequenceId } = p.run<{ sequenceId: string }>('create_sequence', { name: 'Made by the studio' });
    p.inEditor = true;
    expect(p.go('undo')).toBeUndefined();
    p.inEditor = false;
    p.run('add_text', { text: 'new', at: 0 });
    p.inEditor = true;
    p.open(first);
    p.open(sequenceId);
    expect(p.go('undo')).toBe('Add text');
    expect(p.project.sequences[sequenceId]).toBeDefined();
  });

  it('waits when something that stays builds on it', () => {
    const p = new Person();
    const [first, second] = p.second();
    p.open(first);
    p.run('add_text', { text: 'both', at: 0 }, 'one step');
    p.open(second);
    // The same step went to the other one, too.
    p.run('add_text', { text: 'both', at: 0 }, 'one step');
    p.run('add_text', { text: 'more', at: 4 });
    p.open(first);
    const { entry, held } = nextOn('undo', p.project, p.history);
    expect(entry).toBeUndefined();
    expect(held).toMatchObject({ count: 2, where: '2 timelines' });
  });

  it('never leaves a clip behind whose timeline is gone', () => {
    const p = new Person();
    const [first, second] = p.second();
    p.open(first);
    p.run('add_text', { text: 'one', at: 0 });
    const { sequenceId } = p.run<{ sequenceId: string }>('duplicate_sequence', { name: 'Opening' });
    p.open(second);
    p.run('add_sequence', { sequenceId, at: 0 });
    p.open(first);
    // The copy was made here, but the other timeline needs it. What was done here before does not have to wait for that.
    expect(p.go('undo')).toBe('Add text');
    expect([p.texts(first), p.texts(sequenceId)]).toEqual([[], ['one']]);
    p.open(second);
    p.go('undo');
    p.open(first);
    expect(p.go('undo')).toBe('Duplicate sequence');
    expect(p.project.sequences[sequenceId]).toBeUndefined();
  });

  it('is named in the list, where there are several timelines', () => {
    const p = new Person();
    p.run('add_text', { text: 'alone', at: 0 });
    const [first] = p.second();
    p.run('add_text', { text: 'two', at: 0 });
    p.open(first);
    p.run('add_text', { text: 'one', at: 4 });
    expect(logOf(p.history).map(({ title, where }) => [title, where])).toEqual([
      ['Add text', undefined], ['Sequence settings', undefined], ['New sequence', '"Second"'], ['Add text', '"Second"'], ['Add text', '"First"'],
    ]);
  });
});

describe('what is kept of the steps for the next time', () => {
  const now = 1_800_000_000_000;
  const step = (id: number, days: number, changes = 1): History['past'][number] => {
    const patches = Array.from({ length: changes }, () => ({ op: 'set' as const, path: ['name'], value: 'x' }));
    return { id, title: `Step ${id}`, actor: 'human', at: now - days * 86_400_000, count: 1, patches, inverse: patches, parts: ['name'], whole: [], on: [] };
  };
  const ids = (steps: History['past']) => steps.map(({ id }) => id);

  it('is all of it, and the lines of what came before', () => {
    const before = [{ at: now - 9e8, title: 'Long ago', actor: 'human' as const }];
    expect(lasting({ past: [step(1, 2), step(2, 1)], future: [step(3, 0)], nextId: 4, before }, now)).toEqual({ past: [step(1, 2), step(2, 1)], future: [step(3, 0)], nextId: 4, before, forgot: true });
  });

  it('leaves out what is too old: the files that such a step removed are gone for good soon', () => {
    const kept = lasting({ past: [step(1, 8), step(2, 6), step(3, 5), step(4, 0)], future: [], nextId: 5 }, now);
    expect([ids(kept.past), kept.before?.map(({ title }) => title)]).toEqual([[3, 4], ['Step 1', 'Step 2']]);
    expect(STEPS_LAST_MS).toBe(6 * 86_400_000);
  });

  it('leaves out the oldest when it is too much, and never one in between', () => {
    const kept = lasting({ past: [step(1, 0), step(2, 0, 60_000), step(3, 0), step(4, 0, 50_000)], future: [step(5, 0)], nextId: 6 }, now);
    expect([ids(kept.past), ids(kept.future), kept.before?.length]).toEqual([[3, 4], [5], 2]);
  });

  it('is only undone from then on: nothing new is folded into it', () => {
    const e = new Editor();
    const move = (options: Partial<Parameters<typeof record>[2]>) => {
      const result = runCommand(e.project, 'add_text', { text: 'Hi', at: 0 });
      Object.assign(e, { project: result.project, history: record(e.history, result, { actor: 'human', now, ...options }) });
    };
    move({ group: 'h1' });
    move({ group: 'h1' });
    expect(e.history.past.map(({ count }) => count)).toEqual([2]);
    e.history = { ...e.history, past: e.history.past.map((one) => ({ ...one, kept: true })) };
    move({ group: 'h1' });
    move({ group: 'h1' });
    expect(e.history.past.map(({ count }) => count)).toEqual([2, 2]);
    back(e);
    back(e);
    expect(e.seq.tracks.flatMap((t) => t.clips)).toEqual([]);
  });
});
