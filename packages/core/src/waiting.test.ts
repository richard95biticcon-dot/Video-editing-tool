import { describe, expect, it } from 'vitest';
import { Editor } from './commands/testing';
import { clipEnd } from './timeline';

type Shot = [assetId: string, seconds: number, from?: number];

/** Silent shots one after another from the first frame, lines on a voice track, and music under all of it. */
function ad(shots: Shot[], lines: [at: number, seconds: number][], closed = true) {
  const e = new Editor();
  const ids = shots.map(([assetId, seconds, from = 10]) => {
    const { clipId } = e.run('add_clip', assetId === 'ast_still' ? { assetId, duration: seconds, mode: 'append' } : { assetId, from, to: from + seconds, mode: 'append' });
    if (assetId !== 'ast_still') e.run('set_audio', { clipIds: [clipId], muted: true });
    return clipId;
  });
  const voice = lines.map(([at, seconds]) => e.run('add_clip', { assetId: 'ast_voice', at, from: 0, to: seconds, role: 'voice' }).clipId);
  const total = shots.reduce((sum, [, seconds]) => sum + seconds, 0);
  const music = e.run('add_clip', { assetId: 'ast_music', at: 0, to: total, role: 'music' }).clipId;
  if (closed) e.run('keep_closed_up', { on: true });
  const at = (list: string[]) => list.map((id) => (e.clip(id) ? [e.clip(id).start / 30, clipEnd(e.clip(id)) / 30] : null));
  return { e, ids, voice, music, shots: () => at(ids), lines: () => at(voice), end: () => clipEnd(e.clip(music)) / 30 };
}

const three: Shot[] = [['ast_wide', 3], ['ast_wide', 2, 20], ['ast_wide', 3, 30]];

describe.each([['kept closed', true], ['with gaps', false]])('the voice keeps the time, %s', (_, closed) => {
  it('lets the other shot under a line fill the time of the one that goes', () => {
    // The second line runs over the second and the third shot.
    const four: Shot[] = [...three, ['ast_wide', 3, 40]];
    const later = ad(four, [[0, 2.8], [3, 4.8], [8, 2.8]], closed);
    later.e.run('delete_clips', { clipIds: [later.ids[2]], ripple: 'all' });
    expect(later.shots()).toEqual([[0, 3], [3, 8], null, [8, 11]]);
    expect(later.lines()).toEqual([[0, 2.8], [3, 7.8], [8, 10.8]]);
    expect(later.e.lastNotes[0]).toContain('is seen longer');

    const first = ad(four, [[0, 2.8], [3, 4.8], [8, 2.8]], closed);
    first.e.run('delete_clips', { clipIds: [first.ids[1]], ripple: 'all' });
    expect(first.shots()).toEqual([[0, 3], null, [3, 8], [8, 11]]);
    // It is seen from two seconds earlier on, so the rest of it stays with its words.
    expect(first.e.clip(first.ids[2]!).sourceIn).toBeCloseTo(28);
    expect(first.lines()).toEqual([[0, 2.8], [3, 7.8], [8, 10.8]]);
  });

  it('takes the line of a shot along when the whole scene goes, and the music ends with the picture', () => {
    const { e, ids, shots, lines, end } = ad(three, [[0, 2.8], [3, 1.8], [5, 2.8]], closed);
    e.run('delete_clips', { clipIds: [ids[1]], ripple: 'all' });
    expect(shots()).toEqual([[0, 3], null, [3, 6]]);
    expect(lines()).toEqual([[0, 2.8], null, [3, 5.8]]);
    expect(end()).toBe(6);
  });

  it('brings the next shot sooner when one gets shorter under its line', () => {
    const { e, ids, shots, lines, end } = ad(three, [[0, 2.8], [3, 1.8], [5, 2.8]], closed);
    e.run('trim_clip', { clipId: ids[0], endBy: -1, ripple: 'all' });
    expect(shots()).toEqual([[0, 2], [2, 5], [5, 8]]);
    expect(lines()).toEqual([[0, 2.8], [3, 4.8], [5, 7.8]]);
    expect(end()).toBe(8);
    // The line is over by now, so from here on everything comes sooner.
    e.run('trim_clip', { clipId: ids[2], endBy: -0.1, ripple: 'all' });
    expect(end()).toBe(7.9);
  });

  it.each([-0.5, 0.5])('leaves the length alone when a cut is moved by %s s under a line', (by) => {
    // One line over both shots, and another one over the last.
    const { e, ids, shots, lines, end } = ad(three, [[0, 4.9], [5, 2.8]], closed);
    e.run('roll_edit', { clipId: ids[1], by });
    expect(shots()).toEqual([[0, 3 + by], [3 + by, 5], [5, 8]]);
    e.run('roll_edit', { clipId: ids[2], by });
    e.run('slide_clip', { clipId: ids[1], by: by / 2 });
    expect(shots()).toEqual([[0, 3 + by * 1.5], [3 + by * 1.5, 5 + by * 1.5], [5 + by * 1.5, 8]].map((shot) => shot.map((at) => expect.closeTo(at, 1))));
    expect([lines(), end()]).toEqual([[[0, 4.9], [5, 7.8]], 8]);
  });

  it('waits for the line over a shot whose own sound lies beside it, and keeps the breath before the next one', () => {
    const { e, ids, shots, lines } = ad(three, [[0, 2.8], [3, 1.8], [5, 2.8]], closed);
    e.run('set_audio', { clipIds: [ids[0]], muted: false });
    const own = e.run('detach_audio', { clipId: ids[0] }).clipId;
    e.run('trim_clip', { clipId: ids[0], endBy: -1, ripple: 'all' });
    expect([shots(), lines()]).toEqual([[[0, 2], [2, 5], [5, 8]], [[0, 2.8], [3, 4.8], [5, 7.8]]]);
    expect(clipEnd(e.clip(own))).toBe(60);
  });

  it('never brings back what was split off and taken out', () => {
    const { e, ids, shots, lines } = ad(three, [[0, 2.8], [3, 1.8], [5, 2.8]], closed);
    const { newClipIds } = e.run<{ newClipIds: string[] }>('split_clip', { at: 2, clipIds: [ids[0]] });
    e.run('delete_clips', { clipIds: newClipIds, ripple: 'all' });
    expect(shots()).toEqual([[0, 2], [2, 5], [5, 8]]);
    expect(lines()).toEqual([[0, 2.8], [3, 4.8], [5, 7.8]]);
  });

  it('keeps every shot with its words under one long recording', () => {
    const { e, ids, shots, lines, end } = ad([...three, ['ast_still', 2]], [[0, 6]], closed);
    e.run('delete_clips', { clipIds: [ids[1]], ripple: 'all' });
    expect(shots()).toEqual([[0, 5], null, [5, 8], [8, 10]]);
    e.run('trim_clip', { clipId: ids[0], endBy: -1, ripple: 'all' });
    expect(shots()).toEqual([[0, 4], null, [4, 8], [8, 10]]);
    expect([lines(), end()]).toEqual([[[0, 6]], 10]);
  });

  it('does not end the picture before the voice', () => {
    const { e, ids, shots, lines, end } = ad(three, [[0, 6]], closed);
    e.run('trim_clip', { clipId: ids[2], endBy: -1, ripple: 'all' });
    expect(end()).toBe(7);
    e.run('delete_clips', { clipIds: [ids[2]], ripple: 'all' });
    expect(shots()).toEqual([[0, 3], [3, 6], null]);
    expect([lines(), end()]).toEqual([[[0, 6]], 6]);
  });

  it('says so when no shot has footage for the time', () => {
    // The tall film is ten seconds long and all of it is seen. In the next one somebody talks.
    const { e, ids, lines } = ad([['ast_tall', 10, 0], ['ast_wide', 2, 20], ['ast_wide', 3, 0]], [[0, 5.8], [6, 5.8]], closed);
    e.run('set_audio', { clipIds: [ids[2]], muted: false });
    e.run('delete_clips', { clipIds: [ids[1]], ripple: 'all' });
    expect(e.lastNotes[0]).toMatch(/speaks for 2s longer than there is picture/);
    expect(lines()).toEqual([[0, 5.8], [6, 11.8]]);
    expect(e.clip(ids[2]!).duration).toBe(90);
  });

  it('begins a card sooner with everything on it, and gives the time back when the card goes', () => {
    const { e, ids, shots } = ad([['ast_wide', 3], ['ast_still', 4], ['ast_still', 4]], [[0, 2.8], [3, 3.8], [7, 3.8]], closed);
    const title = e.run('add_text', { text: 'Same bottle', at: 0, duration: 3 }).clipId;
    const label = e.run('add_text', { text: '24 hours cold', at: 3, duration: 4 }).clipId;
    const span = (id: string) => [e.clip(id).start / 30, clipEnd(e.clip(id)) / 30];
    e.run('trim_clip', { clipId: ids[0], endBy: -1.5, ripple: 'all' });
    expect(shots()).toEqual([[0, 1.5], [1.5, 7], [7, 11]]);
    expect([span(title), span(label)]).toEqual([[0, 1.5], [1.5, 7]]);
    e.run('delete_clips', { clipIds: [ids[1]], ripple: 'all' });
    expect(shots()).toEqual([[0, 3], null, [3, 7]]);
    expect([e.clip(label), span(title)]).toEqual([undefined, [0, 3]]);
  });

  it('lets a label that ended with a shot still end with it, and leaves one that did not', () => {
    const { e, ids } = ad([['ast_still', 3], ['ast_wide', 2], ['ast_still', 3]], [[0, 4.8], [5, 2.8]], closed);
    const [whole, short] = [e.run('add_text', { text: 'Whole', at: 0.5, duration: 2.5 }).clipId, e.run('add_text', { text: 'Short', at: 0.5, duration: 1, y: 0.3 }).clipId];
    e.run('delete_clips', { clipIds: [ids[1]], ripple: 'all' });
    expect(clipEnd(e.clip(ids[0]!))).toBe(150);
    expect([clipEnd(e.clip(whole)), clipEnd(e.clip(short))]).toEqual([150, 45]);
  });
});

describe('without gaps', () => {
  it('lets two shots under one line change places, and the line stays', () => {
    const { e, ids, shots, lines } = ad(three, [[0, 4.8], [5, 2.8]]);
    e.run('move_clips', { clipIds: [ids[1]], to: 0 });
    expect(shots()).toEqual([[2, 5], [0, 2], [5, 8]]);
    expect(lines()).toEqual([[0, 4.8], [5, 7.8]]);
  });

  it('takes the lines along when their shots change places', () => {
    const { e, ids, shots, lines, end } = ad(three, [[0, 2.8], [3, 1.8], [5, 2.8]]);
    e.run('move_clips', { clipIds: [ids[2]], to: 0 });
    expect(shots()).toEqual([[3, 6], [6, 8], [0, 3]]);
    expect(lines()).toEqual([[3, 5.8], [6, 7.8], [0, 2.8]]);
    expect(end()).toBe(8);
  });
});

describe('music', () => {
  it('ends with the picture when that gets longer, as far as the file goes, and stays when it never did', () => {
    const { e, ids, end, music } = ad(three, []);
    e.run('trim_clip', { clipId: ids[2], endBy: 2 });
    expect(end()).toBe(10);
    e.run('trim_clip', { clipId: music, endBy: -3 });
    e.run('trim_clip', { clipId: ids[2], endBy: -2 });
    expect(end()).toBe(7);
    e.run('delete_clips', { clipIds: ids });
    expect(end()).toBe(7);
  });
});
