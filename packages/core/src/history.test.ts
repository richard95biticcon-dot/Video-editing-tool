import { describe, expect, it } from 'vitest';
import { Editor } from './commands/testing';
import { redo, undo, withoutLeftovers, withOpen } from './history';
import { timelinesOf } from './timeline';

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
