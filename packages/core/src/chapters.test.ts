import { describe, expect, it } from 'vitest';
import { chapterList, chaptersOf, chaptersUnseen, chapterTitle } from './chapters';
import { Editor } from './commands/testing';

/** A minute of video with chapters at these seconds. */
function film(...marks: [at: number, name?: string][]): Editor {
  const e = new Editor();
  e.run('add_clip', { assetId: 'ast_wide', at: 0 });
  for (const [at, name = ''] of marks) e.run('add_marker', { at, name, kind: 'chapter' });
  return e;
}

describe('chapters', () => {
  it('are the markers of that kind, in the order of the video', () => {
    const e = film([31, 'The lease'], [0, 'Eleven pounds'], [54.5, ' One question ']);
    for (const kind of ['note', 'beat', 'todo'] as const) e.run('add_marker', { at: 10, name: 'No chapter', kind });
    expect(chaptersOf(e.seq)).toEqual([{ start: 0, title: 'Eleven pounds' }, { start: 31, title: 'The lease' }, { start: 54.5, title: 'One question' }]);
    expect(chapterList(chaptersOf(e.seq))).toBe('0:00 Eleven pounds\n0:31 The lease\n0:54 One question');
    expect(chaptersOf(new Editor().seq)).toEqual([]);
  });

  it('cover the video from its first second, also when the first was set later', () => {
    expect(chaptersOf(film([12, 'The lease']).seq)).toEqual([{ start: 0, title: 'Intro' }, { start: 12, title: 'The lease' }]);
    expect(chaptersOf(film([0.4, 'The lease'], [20, 'Six']).seq)).toEqual([{ start: 0, title: 'The lease' }, { start: 20, title: 'Six' }]);
  });

  it('begin at the cut before their first word, so that a card there hides the new shot from its first frame', () => {
    const e = new Editor();
    for (const from of [0, 20, 40]) e.run('add_clip', { assetId: 'ast_wide', mode: 'append', role: 'main', from, to: from + 10 });
    for (const [at, kind] of [[10.2, 'chapter'], [20.6, 'chapter'], [10.2, 'note']] as const) e.run('add_marker', { at, name: `${kind} ${at}`, kind });
    expect(e.seq.markers.map((m) => [m.name, m.at])).toEqual([['chapter 10.2', 300], ['note 10.2', 306], ['chapter 20.6', 618]]);
  });

  it('have a number where nobody gave a name, and there is one for a frame', () => {
    expect(chaptersOf(film([0], [20, 'Six'], [40]).seq).map((c) => c.title)).toEqual(['Chapter 1', 'Six', 'Chapter 3']);
    expect(chaptersOf(film([0, 'Start'], [20, 'Six'], [20]).seq).map((c) => c.title)).toEqual(['Start', 'Six']);
  });

  it('begin anew for a stretch of the video, with the one that is running there', () => {
    const { seq } = film([0, 'Start'], [20, 'Six'], [40, 'Last']);
    const rate = seq.fps;
    expect(chaptersOf(seq, { from: 25 * rate, to: 50 * rate })).toEqual([{ start: 0, title: 'Six' }, { start: 15, title: 'Last' }]);
    expect(chaptersOf(film([30, 'Late']).seq, { from: 0, to: 10 * rate })).toEqual([]);
  });

  it('are none when one holds for the whole video, such as in a short part of a long one', () => {
    const { seq } = film([0, 'Start'], [20, 'Six'], [40, 'Last']);
    expect(chaptersOf(seq, { from: 21 * seq.fps, to: 39 * seq.fps })).toEqual([]);
    expect(chaptersOf(film([4, 'The lease']).seq)).toEqual([]);
  });

  it('begin with the video when only a title card comes before the first', () => {
    expect(chaptersOf(film([2.5, 'The lease'], [20, 'Six']).seq)).toEqual([{ start: 0, title: 'The lease' }, { start: 20, title: 'Six' }]);
  });

  it('are left out by YouTube when there are few or one is short, and that is said', () => {
    const why = (seconds: number, ...marks: Parameters<typeof film>) => chaptersUnseen(chaptersOf(film(...marks).seq), seconds);
    expect(why(60, [0, 'A'], [20, 'B'])).toMatch(/3 or more/);
    expect(why(60, [0, 'A'], [20, 'B'], [40, 'C'])).toBeNull();
    expect(why(60, [0, 'A'], [20, 'B'], [29, 'C'])).toMatch(/shorter than 10 seconds, like "B"/);
    expect(why(45, [0, 'A'], [20, 'B'], [40, 'C'])).toMatch(/like "C"/);
  });

  it('are named after the first sentence that is said there', () => {
    expect(chapterTitle('And nobody left. Not one of them.')).toBe('And nobody left');
    expect(chapterTitle('What would you tell yourself back then? I would ask one question')).toBe('What would you tell yourself back then?');
    expect(chapterTitle('That was the moment I realised that I had been hiding the numbers from the only people who could help me')).toBe('That was the moment I realised that I had been hiding the');
    expect(chapterTitle('It cost 84.5 thousand pounds, and')).toBe('It cost 84.5 thousand pounds, and');
    expect(chapterTitle('a'.repeat(80))).toHaveLength(60);
    expect(chapterTitle('')).toBe('');
  });

  it('name full seconds: one that begins a frame before counts as that second', () => {
    expect(chapterList([{ start: 0, title: 'A' }, { start: 59.97, title: 'B' }, { start: 3725.4, title: 'C' }])).toBe('0:00 A\n1:00 B\n1:02:05 C');
  });
});

describe('the kind of a marker', () => {
  it('has a colour of its own, until somebody chooses one', () => {
    const e = film();
    const { markerId } = e.run('add_marker', { at: 3 }) as { markerId: string };
    const color = () => e.seq.markers[0]!.color;
    const note = color();
    e.run('set_marker', { markerId, kind: 'chapter' });
    const chapter = color();
    expect(chapter).not.toBe(note);
    e.run('set_marker', { markerId, name: 'The lease' });
    expect([color(), e.seq.markers[0]!.kind]).toEqual([chapter, 'chapter']);
    e.run('set_marker', { markerId, color: '#ffffff' });
    e.run('set_marker', { markerId, kind: 'beat' });
    expect(color()).toBe('#ffffff');
  });
});
