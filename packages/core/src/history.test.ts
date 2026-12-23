import { describe, expect, it } from 'vitest';
import { Editor } from './commands/testing';
import { redo, undo, withOpen } from './history';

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
