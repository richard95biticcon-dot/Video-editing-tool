import { describe, expect, it } from 'vitest';
import { Editor } from './commands/testing';
import { compare } from './compare';
import { clipEnd, findClip } from './timeline';

/** Three shots of 4 seconds. Over the second a title, b-roll and a sound on its cut; over the third a title; under all of it music. */
function film(closed: boolean) {
  const e = new Editor();
  const ids = [0, 10, 20].map((from) => e.run('add_clip', { assetId: 'ast_wide', from: from + 1, to: from + 5, mode: 'append' }).clipId) as [string, string, string];
  if (closed) e.run('keep_closed_up', { on: true });
  const one = e.run('add_text', { text: 'One', at: 5, duration: 1 }).clipId;
  const two = e.run('add_text', { text: 'Two', at: 9, duration: 1 }).clipId;
  const roll = e.run('add_clip', { assetId: 'ast_still', at: 6, duration: 1, role: 'broll', mode: 'overwrite' }).clipId;
  const whoosh = e.run('add_clip', { assetId: 'ast_voice', at: 7.8, from: 0, to: 0.6, role: 'sfx' }).clipId;
  const music = e.run('add_clip', { assetId: 'ast_music', at: 0, to: 12, role: 'music' }).clipId;
  const starts = () => Object.fromEntries(Object.entries({ one, two, roll, whoosh, music }).map(([name, id]) => [name, e.clip(id)?.start]));
  return { e, ids, starts, one, two };
}

describe.each([['kept closed', true], ['with gaps', false]])('what lies over a main track %s', (_, closed) => {
  it('goes along when a shot before it is trimmed', () => {
    const { e, ids, starts } = film(closed);
    e.run('trim_clip', { clipId: ids[0], endBy: -1, ripple: 'all' });
    expect(starts()).toEqual({ one: 120, two: 240, roll: 150, whoosh: 204, music: 0 });
  });

  it('stays with its own second when the beginning of its shot is trimmed', () => {
    const { e, ids, starts } = film(closed);
    e.run('trim_clip', { clipId: ids[1], startBy: 0.5, ripple: 'all' });
    expect(starts()).toEqual({ one: 135, two: 255, roll: 165, whoosh: 219, music: 0 });
  });

  it('goes with its shot, and closes up behind it even when something reaches over the cut', () => {
    const { e, ids, starts, two } = film(closed);
    // A long title over the cut between the first two shots.
    const long = e.run('add_text', { text: 'Long', at: 1, duration: 3.5 }).clipId;
    e.run('delete_clips', { clipIds: [ids[1]], ripple: 'all' });
    expect(e.clip(two).start).toBe(150);
    expect(starts().whoosh).toBe(114);
    expect(e.clip(long).start).toBe(30);
    expect(clipEnd(e.clip(ids[2]))).toBe(240);
  });

  it('makes room, and none of it lands on another', () => {
    const { e, ids, starts } = film(closed);
    e.run('trim_clip', { clipId: ids[1], endBy: 2, ripple: 'all' });
    expect(starts()).toEqual({ one: 150, two: 330, roll: 180, whoosh: 234, music: 0 });
    for (const { clips } of e.seq.tracks) clips.forEach((clip, i) => expect(clip.start).toBeGreaterThanOrEqual(i ? clipEnd(clips[i - 1]!) : 0));
  });

  it('says what went because something else is there now', () => {
    const { e, ids } = film(closed);
    e.run('add_text', { text: 'Under two', at: 8.2, duration: 0.8 });
    e.run('delete_clips', { clipIds: [ids[1]], ripple: 'all' });
    expect(e.seq.tracks.filter((t) => t.role === 'overlay').flatMap((t) => t.clips.map((c) => c.name))).toContain('Two');
    for (const { clips } of e.seq.tracks) clips.forEach((clip, i) => expect(clip.start).toBeGreaterThanOrEqual(i ? clipEnd(clips[i - 1]!) : 0));
  });
});

describe('sound in a track of its own', () => {
  it('moves exactly as far as its picture, once, when the picture before it is trimmed', () => {
    for (const closed of [true, false]) {
      const e = new Editor();
      const ids = [0, 10, 20].map((from) => e.run('add_clip', { assetId: 'ast_wide', from: from + 1, to: from + 5, mode: 'append' }).clipId) as [string, string, string];
      const sounds = ids.map((id) => e.run('detach_audio', { clipId: id }).clipId) as [string, string, string];
      if (closed) e.run('keep_closed_up', { on: true });
      e.run('trim_clip', { clipId: ids[0], startBy: 1, ripple: 'all' });
      expect(sounds.map((id) => e.clip(id).start), String(closed)).toEqual([0, 90, 210]);
      e.run('delete_clips', { clipIds: [ids[1]], ripple: 'all' });
      expect(e.clip(sounds[1])).toBeUndefined();
      expect([e.clip(ids[2]).start, e.clip(sounds[2]).start], String(closed)).toEqual([90, 90]);
    }
  });
});

describe('copies in a row without gaps', () => {
  /** Three shots of three seconds with a title each. The second one is cut out together with its title. */
  function cut() {
    const e = new Editor();
    const ids = [0, 10, 20].map((from) => e.run('add_clip', { assetId: 'ast_wide', from, to: from + 3, mode: 'append' }).clipId) as [string, string, string];
    ['One', 'Two', 'Three'].forEach((text, i) => e.run('add_text', { text, at: i * 3 + 0.5, duration: 2 }));
    e.run('keep_closed_up', { on: true });
    const before = e.seq;
    e.run('delete_clips', { clipIds: [ids[1]] });
    const left = new Set(e.seq.tracks.flatMap((t) => t.clips.map((c) => c.id)));
    const from = { ...before, markers: [], tracks: before.tracks.map((t) => ({ ...t, clips: t.clips.filter((c) => !left.has(c.id)) })) };
    const titles = () => e.seq.tracks.flatMap((t) => t.clips.filter((c) => c.text).map((c): [string, number] => [c.text!.text, c.start])).sort((a, b) => a[1] - b[1]);
    const seconds = () => e.track('main').clips.map((c) => c.sourceIn);
    return { e, ids, from, titles, seconds };
  }

  it.each([[0, [10, 0, 20], ['Two', 'One', 'Three']], [2.2, [0, 10, 20], ['One', 'Two', 'Three']], [9, [0, 20, 10], ['One', 'Three', 'Two']]] as const)('puts a scene back at the cut nearest to %s s, with its title', (at, order, names) => {
    const { e, from, titles, seconds } = cut();
    e.run('paste_clips', { from, at });
    expect(seconds()).toEqual(order);
    expect(e.layout('main')).toEqual([[0, 90], [90, 180], [180, 270]]);
    expect(titles()).toEqual(names.map((name, i) => [name, 15 + i * 90]));
    expect(e.seq.tracks.filter((t) => t.role === 'overlay')).toHaveLength(1);
  });

  it('puts a duplicate behind the original, and what comes later makes room', () => {
    const { e, ids, titles, seconds } = cut();
    e.run('duplicate_clips', { clipIds: [ids[0]] });
    expect(seconds()).toEqual([0, 0, 20]);
    expect(titles()).toEqual([['One', 15], ['Three', 195]]);
  });
});

describe('a scene is one thing', () => {
  /** Three cards of 3 s: a colour with the product and a label on it. */
  function cards() {
    const e = new Editor();
    const ids = [0, 1, 2].map((i) => {
      const card = e.run('add_solid', { color: '#112233', at: i * 3, duration: 3, role: 'main', mode: 'append' }).clipId;
      const product = e.run('add_clip', { assetId: 'ast_still', at: i * 3, duration: 3, role: 'broll' }).clipId;
      const label = e.run('add_text', { text: `Label ${i}`, at: i * 3, duration: 3 }).clipId;
      return { card, product, label };
    });
    e.run('keep_closed_up', { on: true });
    const span = (id: string) => { const c = e.seq.tracks.flatMap((t) => t.clips).find((x) => x.id === id); return c && [c.start, c.start + c.duration]; };
    const spans = () => ids.map(({ card, product, label }) => [span(card), span(product), span(label)]);
    const alike = (...of: (readonly [number, number] | undefined)[]) => of.map((s) => [s, s, s]);
    return { e, ids, span, spans, alike };
  }

  it('gets shorter and longer as a whole, and gives everything back', () => {
    const { e, ids, spans, alike } = cards();
    const before = e.seq;
    e.run('trim_clip', { clipId: ids[1]!.card, endBy: -1.5 });
    expect(spans()).toEqual(alike([0, 90], [90, 135], [135, 225]));
    e.run('trim_clip', { clipId: ids[1]!.card, endBy: 3 });
    expect(spans()).toEqual(alike([0, 90], [90, 225], [225, 315]));
    e.run('trim_clip', { clipId: ids[0]!.card, startBy: 1 });
    expect(spans()).toEqual(alike([0, 60], [60, 195], [195, 285]));
    const { differences } = compare(before, e.seq, e.project);
    expect(differences.map((d) => d.what)).toEqual(['Colour #112233', 'Colour #112233']);
    e.run('take_back', { from: before, ids: differences.map((d) => d.id) });
    expect(spans()).toEqual(alike([0, 90], [90, 180], [180, 270]));
  });

  it('ends where a piece of it was cut off', () => {
    const { e, ids, spans, alike } = cards();
    const { newClipIds } = e.run<{ newClipIds: string[] }>('split_clip', { at: 4, clipIds: [ids[1]!.card] });
    expect(spans()[1]!.slice(1)).toEqual([[90, 180], [90, 180]]);
    e.run('delete_clips', { clipIds: newClipIds });
    expect(spans()).toEqual(alike([0, 90], [90, 120], [120, 210]));
  });

  it('keeps what runs over several shots over all of them, however many there are', () => {
    const { e, ids, span } = cards();
    const logo = e.run('add_text', { text: 'Halden', at: 0, duration: 9, trackId: e.run<{ trackId: string }>('add_track', { kind: 'video', name: 'Logo' }).trackId }).clipId;
    e.run('delete_clips', { clipIds: [ids[1]!.card] });
    expect(span(logo)).toEqual([0, 180]);
    e.run('add_clip', { assetId: 'ast_wide', at: 3, from: 10, to: 14, role: 'main', mode: 'insert' });
    expect(span(logo)).toEqual([0, 300]);
    e.run('delete_clips', { clipIds: [ids[2]!.card] });
    expect(span(logo)).toEqual([0, 210]);
  });

  it('leaves a title over the opening its time, as far as the next words let it', () => {
    const { e, ids, span } = cards();
    e.run('delete_clips', { clipIds: [ids[0]!.label, ids[1]!.label] });
    const title = e.run('add_text', { text: 'We do not do interviews', at: 0, duration: 5, trackId: findClip(e.seq, ids[2]!.label)!.track.id }).clipId;
    e.run('trim_clip', { clipId: ids[0]!.card, endBy: -1 });
    expect(span(title)).toEqual([0, 150]);
    // The label of the third card is nearer now, and it belongs to its card.
    e.run('delete_clips', { clipIds: [ids[1]!.card] });
    expect([span(title), span(ids[2]!.label)]).toEqual([[0, 60], [60, 150]]);
    const other = cards();
    const over = other.e.run('add_text', { text: 'Interviews', at: 0, duration: 5, trackId: other.e.run<{ trackId: string }>('add_track', { kind: 'video', name: 'Title' }).trackId }).clipId;
    other.e.run('delete_clips', { clipIds: [other.ids[1]!.card] });
    expect(other.span(over)).toEqual([0, 150]);
    other.e.run('delete_clips', { clipIds: [other.ids[2]!.card] });
    expect(other.span(over)).toEqual([0, 90]);
  });

  it('lets something short begin with its shot, and keeps it inside', () => {
    const e = new Editor();
    const [one] = [0, 10].map((from) => e.run('add_clip', { assetId: 'ast_wide', from, to: from + 6, mode: 'append' }).clipId) as [string, string];
    const name = e.run('add_text', { text: 'Maya', at: 0, duration: 2 }).clipId;
    const late = e.run('add_text', { text: 'Look', at: 3, duration: 2.5 }).clipId;
    e.run('keep_closed_up', { on: true });
    const span = (id: string) => [e.clip(id).start, clipEnd(e.clip(id))];
    e.run('trim_clip', { clipId: one, startBy: 1 });
    expect([span(name), span(late)]).toEqual([[0, 60], [60, 135]]);
    e.run('trim_clip', { clipId: one, endBy: -1.5 });
    expect([span(name), span(late)]).toEqual([[0, 60], [60, 105]]);
  });
});
