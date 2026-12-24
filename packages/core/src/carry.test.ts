import { beforeEach, describe, expect, it } from 'vitest';
import { chaptersOf } from './chapters';
import { Editor } from './commands/testing';
import { undo } from './history';
import { sequenceDuration } from './timeline';

let e: Editor;
/** Names with their seconds, in the order of the timeline. */
const marks = (): string => e.seq.markers.map((m) => `${m.name} ${Math.round((m.at / e.seq.fps) * 100) / 100}`).join(', ');
const cut = (...ranges: [start: number, end: number][]) => e.run('delete_ranges', { ranges: ranges.map(([start, end]) => ({ start, end })) });
const mark = (name: string, at: number, kind = 'chapter') => e.run<{ markerId: string }>('add_marker', { at, name, kind });

beforeEach(() => {
  e = new Editor();
  e.run('add_clip', { assetId: 'ast_wide' });
  for (const [name, at] of [['A', 0], ['B', 20], ['C', 40]] as const) mark(name, at);
});

describe('chapters follow what is said in them', () => {
  it('when something before them is cut out, put in or moved', () => {
    cut([5, 8]);
    expect(marks()).toBe('A 0, B 17, C 37');
    e.run('add_clip', { assetId: 'ast_still', at: 0, duration: 2.5, mode: 'insert' });
    expect(marks()).toBe('A 2.5, B 19.5, C 39.5');
    // The first one begins with the video all the same: a title card is no chapter.
    expect(chaptersOf(e.seq)).toEqual([{ start: 0, title: 'A' }, { start: 19.5, title: 'B' }, { start: 39.5, title: 'C' }]);
    const parts = e.run<{ clipIds?: string[] }>('split_clip', { at: 39.5 });
    expect(parts).toBeDefined();
    e.run('move_clips', { clipIds: [e.track('main').clips.at(-1)!.id], to: 0, mode: 'insert' });
    expect(marks()).toBe('C 0, A 22.5, B 39.5');
  });

  it('when their beginning is cut out they begin with what is left of them', () => {
    cut([18, 25]);
    expect(marks()).toBe('A 0, B 18, C 33');
    cut([0, 3]);
    expect(marks()).toBe('A 0, B 15, C 30');
  });

  it('also when that is in the middle of a later shot', () => {
    e.run('split_clip', { at: 24 });
    e.run('split_clip', { at: 30 });
    e.run('split_clip', { at: 36 });
    cut([0, 32], [46, 60]);
    expect(marks()).toBe('B 0, C 8');
  });

  it('and go when nothing is left of them', () => {
    cut([19, 40.2]);
    expect(marks()).toBe('A 0, C 19');
    cut([0, 19]);
    expect(marks()).toBe('C 0');
    cut([10, 21]);
    expect(marks()).toBe('C 0');
  });

  it('so that a part that is kept has only its own', () => {
    cut([0, 25], [38, 60]);
    expect(marks()).toBe('B 0');
    // It holds for the whole video and divides nothing.
    expect(chaptersOf(e.seq)).toEqual([]);
    mark('D', 12);
    expect(chaptersOf(e.seq)).toEqual([{ start: 0, title: 'B' }, { start: 12, title: 'D' }]);
  });

  it('the last one too', () => {
    cut([39.8, 60]);
    expect(marks()).toBe('A 0, B 20');
  });

  it('when a shot is trimmed', () => {
    e.run('split_clip', { at: 20 });
    const [first, second] = e.track('main').clips;
    e.run('trim_clip', { clipId: first!.id, end: 15, ripple: 'all' });
    expect(marks()).toBe('A 0, B 15, C 35');
    e.run('trim_clip', { clipId: second!.id, startBy: 2, ripple: 'all' });
    expect(marks()).toBe('A 0, B 15, C 33');
  });

  it('stay where they are when the time stays and only the picture there is another one, or a hole', () => {
    e.run('split_clip', { at: 20 });
    e.run('split_clip', { at: 40 });
    const ids = e.track('main').clips.map((c) => c.id);
    e.run('nest_clips', { clipIds: [ids[1]!], name: 'Part' });
    expect(marks()).toBe('A 0, B 20, C 40');
    e.run('nest_clips', { clipIds: e.track('main').clips.map((c) => c.id), name: 'All' });
    expect(marks()).toBe('A 0, B 20, C 40');
  });

  it('in a sound without a picture as well', () => {
    e = new Editor();
    e.run('add_clip', { assetId: 'ast_wide' });
    e.run('detach_audio', { clipId: e.track('main').clips[0]!.id });
    e.run('delete_clips', { clipIds: [e.track('main').clips[0]!.id], alone: true });
    expect(e.track('main').clips).toEqual([]);
    for (const [name, at] of [['A', 0], ['B', 20], ['C', 40]] as const) mark(name, at);
    cut([18, 25]);
    expect(marks()).toBe('A 0, B 18, C 33');
    cut([17, 34]);
    expect(marks()).toBe('A 0, C 17');
    expect(sequenceDuration(e.seq)).toBe(36 * 30);
  });

  it('and in the pauses of a long shot that all go at once', () => {
    mark('D', 50.2);
    cut([3, 4], [10, 11], [19.5, 20.5], [30, 31], [50, 51], [55, 56]);
    expect(marks()).toBe('A 0, B 17.5, C 36, D 46');
  });

  it('and can be undone with the cut', () => {
    const { project } = e;
    cut([19, 41]);
    expect(marks()).toBe('A 0, C 19');
    e.project = undo(e.project, e.history)!.project;
    expect(marks()).toBe('A 0, B 20, C 40');
    expect(e.seq.markers).toEqual(project.sequences[e.seq.id]!.markers);
  });
});

describe('other markers', () => {
  it('notes and to-dos go along and are never lost, beats belong to the music', () => {
    mark('look', 30, 'note');
    mark('film it', 50, 'todo');
    mark('beat', 50, 'beat');
    cut([25, 35], [45, 60]);
    expect(marks()).toBe('A 0, B 20, look 25, C 30, film it 34.97, beat 50');
  });

  it('are left alone by edits that move nothing', () => {
    const { markers } = e.seq;
    e.run('set_audio', { clipIds: [e.track('main').clips[0]!.id], volume: -6 });
    expect(e.seq.markers).toBe(markers);
  });

  it('go where an edit of their own puts them', () => {
    const { markerId } = mark('D', 50);
    e.run('set_marker', { markerId, at: 55 });
    expect(marks()).toBe('A 0, B 20, C 40, D 55');
  });
});
