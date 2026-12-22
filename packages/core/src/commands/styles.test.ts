import { describe, expect, it } from 'vitest';
import { describeSequence } from '../describe';
import { undo } from '../history';
import { pieceOf, titleOf } from '../shelf';
import { differsIn, followedBy, followersOf, settingNames } from '../titleStyles';
import type { Clip, TitleStyle } from '../types';
import { clone } from '../util';
import { Editor } from './testing';

/** Three titles in one timeline and one in another with a slower frame rate. The first gave its look to the style "Big hook". */
function titles() {
  const e = new Editor();
  const add = (text: string, at: number, more = {}) => e.run('add_text', { text, at, preset: 'shout', ...more }).clipId;
  const [a, b, c] = [add('One', 0), add('Two', 4, { x: 0.2, y: -0.1, width: 0.5, style: { size: 90 } }), add('Three', 8)] as [string, string, string];
  const { styleId } = e.run<{ styleId: string }>('add_text_style', { clipId: a, name: 'Big hook' });
  e.run('follow_text_style', { clipIds: [b, c], styleId });
  const first = e.seq.id;
  const { sequenceId: second } = e.run<{ sequenceId: string }>('create_sequence', { name: 'Other', fps: 23.976 });
  const { clipId: d } = e.run('add_text', { text: 'Four', at: 0, follows: styleId });
  e.run('activate_sequence', { sequenceId: first });
  const any = (id: string): Clip => Object.values(e.project.sequences).flatMap((s) => s.tracks.flatMap((t) => t.clips)).find((clip) => clip.id === id)!;
  const style = (): TitleStyle => e.project.textStyles![styleId]!;
  return { e, a, b, c, d, styleId, second, any, style, look: (id: string) => any(id).text!.style };
}

/** What a title has of its own. */
const own = ({ start, duration, transform, text }: Clip) => clone({ start, duration, transform, words: text!.text, width: text!.width, size: text!.style.size });

describe('titles that follow a style', () => {
  it('all take over what was changed on one of them, in every timeline, in one step', () => {
    const { e, a, b, c, d, styleId, any, look } = titles();
    const before = clone(e.project.sequences);
    const kept = [a, b, c, d].map((id) => own(any(id)));
    e.run('set_text', { clipIds: [a], style: { font: 'Inter', weight: 700, fill: '#ff8800', size: 44, box: { mode: 'block', color: '#112233', padX: 40 } } });
    e.run('set_motion', { clipIds: [a], in: { id: 'fade', seconds: 0.5 } });
    const changed = clone(e.project.sequences);
    expect(differsIn(any(a), e.project.textStyles![styleId]!, 30).length).toBeGreaterThan(3);
    const steps = e.history.past.length;

    expect(e.run('set_text_style', { styleId, fromClipId: a })).toMatchObject({ titles: 4, timelines: 2, name: 'Big hook' });
    expect(e.history.past.length).toBe(steps + 1);
    for (const id of [a, b, c, d]) {
      expect(look(id)).toMatchObject({ font: 'Inter', weight: 700, fill: '#ff8800', box: { mode: 'block', color: '#112233', padX: 40 } });
      expect(any(id).motionIn).toMatchObject({ id: 'fade', duration: id === d ? 12 : 15 });
    }
    expect([b, c, d].map((id) => own(any(id)))).toEqual(kept.slice(1));
    expect(look(a).size).toBe(44);

    const back = undo(e.project, e.history)!;
    expect(back.project.sequences).toEqual(changed);
    expect(back.project.sequences).not.toEqual(before);
    expect(back.project.textStyles![styleId]!.style.fill).toBe('#ffffff');
  });

  it('change with the style itself, and keep what they were given on their own', () => {
    const { e, a, b, c, styleId, look } = titles();
    e.run('set_text', { clipIds: [b], style: { fill: '#00ccff' } });
    e.run('set_text_style', { styleId, style: { font: 'Bebas Neue' } });
    expect([a, b, c].map((id) => look(id).font)).toEqual(['Bebas Neue', 'Bebas Neue', 'Bebas Neue']);
    expect([a, b, c].map((id) => look(id).fill)).toEqual(['#ffffff', '#00ccff', '#ffffff']);
    // A colour for all is meant for this one too.
    e.run('set_text_style', { styleId, style: { fill: '#ff0000' } });
    expect([a, b, c].map((id) => look(id).fill)).toEqual(['#ff0000', '#ff0000', '#ff0000']);
    e.run('set_text_style', { styleId, style: { size: 300, fillTo: '#0000ff' } });
    expect([a, b, c].map((id) => look(id).size)).toEqual([168, 90, 168]);
    expect(look(b).fillTo).toBe('#0000ff');
    e.run('set_text_style', { styleId, style: { fillTo: null } });
    expect('fillTo' in look(b)).toBe(false);
  });

  it('stay as they are on tracks that nobody, or not the AI, may change', () => {
    const { e, a, b, styleId, look } = titles();
    const trackOf = (id: string) => e.seq.tracks.find((t) => t.clips.some((c) => c.id === id))!.id;
    const other = e.run<{ trackId: string }>('add_track', { kind: 'video', role: 'overlay' }).trackId;
    e.run('move_clips', { clipIds: [b], trackId: other });
    expect(trackOf(b)).not.toBe(trackOf(a));
    e.run('set_track', { trackId: trackOf(b), aiLocked: true });
    expect(e.run('set_text_style', { styleId, style: { fill: '#00ff00' } }, { actor: 'ai' })).toMatchObject({ titles: 3 });
    expect([look(a).fill, look(b).fill]).toEqual(['#00ff00', '#ffffff']);
    expect(e.lastNotes.join()).toMatch(/One title stayed as before, on locked or protected tracks: "Overlay 2" in "Sequence 1"/);
    e.run('set_text_style', { styleId, style: { fill: '#0000ff' } });
    expect(look(b).fill).toBe('#0000ff');
    e.run('set_track', { trackId: trackOf(b), locked: true });
    e.run('set_text_style', { styleId, style: { fill: '#ffff00' } });
    expect([look(a).fill, look(b).fill]).toEqual(['#ffff00', '#0000ff']);
  });

  it('stop when that is wanted, and look as they did', () => {
    const { e, a, b, styleId, any, look } = titles();
    const before = clone(look(b));
    e.run('follow_text_style', { clipIds: [b], styleId: null });
    expect(look(b)).toEqual(before);
    expect(followedBy(e.project, any(b))).toBeUndefined();
    e.run('set_text_style', { styleId, style: { fill: '#ff0000' } });
    expect([look(a).fill, look(b).fill]).toEqual(['#ff0000', '#ffffff']);
  });

  it('take back what was changed on them', () => {
    const { e, b, styleId, any, style } = titles();
    const kept = own(any(b));
    e.run('set_text', { clipIds: [b], style: { fill: '#123456', italic: true, stroke: { width: 3 } } });
    e.run('set_motion', { clipIds: [b], in: null, loop: { id: 'pulse' } });
    expect(settingNames(differsIn(any(b), style(), 30))).toEqual(['italics', 'colour', 'outline', 'entrance', 'movement']);
    e.run('follow_text_style', { clipIds: [b], styleId });
    expect(differsIn(any(b), style(), 30)).toEqual([]);
    expect(any(b).motionLoop).toBeUndefined();
    expect(own(any(b))).toEqual(kept);
  });

  it('are not called changed because of a frame rate, a short length or something that cannot be seen', () => {
    const { e, a, c, d, styleId, any, style } = titles();
    e.run('set_text_style', { styleId, in: { id: 'write', seconds: 0.9 } });
    e.run('trim_clip', { clipId: c, end: 8.5 });
    expect(differsIn(any(d), style(), 23.976)).toEqual([]);
    expect(differsIn(any(c), style(), 30)).toEqual([]);
    e.run('set_text', { clipIds: [c], style: { box: { color: '#ff0000' }, shadow: { enabled: true } } });
    expect(differsIn(any(c), style(), 30)).toEqual([]);
    // And a short title that hands on its colour does not hand on its short entrance.
    e.run('set_text', { clipIds: [c], style: { fill: '#ff0000' } });
    e.run('set_text_style', { styleId, fromClipId: c });
    expect(any(a).motionIn).toEqual({ id: 'write', duration: 27, strength: 1 });
    expect(style().in).toEqual({ id: 'write', seconds: 0.9, strength: 1 });
  });

  it('go on in copies of a timeline and in both halves of a split title', () => {
    const { e, a, styleId } = titles();
    e.run('split_clip', { at: 1, clipIds: [a] });
    e.run('duplicate_sequence', { aspect: '1:1' });
    expect(followersOf(e.project, styleId)).toHaveLength(9);
  });
});

describe('a title style', () => {
  it('starts new titles with its look, size and place', () => {
    const { e, b, styleId } = titles();
    e.run('set_clip', { clipIds: [b], scale: 1.5, rotation: -4 });
    const { styleId: price } = e.run<{ styleId: string }>('add_text_style', { clipId: b, name: 'Price' });
    const made = e.clip(e.run('add_text', { text: 'New', at: 20, follows: price }).clipId);
    expect(made.text).toMatchObject({ text: 'New', width: 0.5, follows: price, style: { size: 90, font: 'Anton' } });
    expect(made.transform).toMatchObject({ x: 0.2, scale: 1.5, rotation: -4 });
    expect(made.motionIn?.id).toBe('slam');
    const placed = e.clip(e.run('add_text', { text: 'There', at: 25, follows: styleId, y: 0.3, in: null }).clipId);
    expect(placed.transform.y).toBe(0.3);
    expect(placed.motionIn).toBeUndefined();
    expect(() => e.run('add_text', { text: 'X', at: 0, follows: 'sty_nothing' })).toThrow(/No title style/);
  });

  it('leaves its titles as they look when it goes, and undo brings everything back', () => {
    const { e, b, styleId, any, look } = titles();
    const before = clone(look(b));
    expect(e.run('remove_text_style', { styleId })).toMatchObject({ removed: 'Big hook', titles: 4 });
    expect(look(b)).toEqual(before);
    expect(any(b).text).not.toHaveProperty('follows');
    expect(e.project.textStyles).toEqual({});
    expect(followersOf(undo(e.project, e.history)!.project, styleId)).toHaveLength(4);
  });

  it('has a name of its own', () => {
    const { e, b, styleId, any } = titles();
    expect(() => e.run('add_text_style', { clipId: b, name: 'big hook' })).toThrow(/already/);
    const other = e.run<{ styleId: string; name: string }>('add_text_style', { clipId: b });
    expect(other.name).toBe('Two');
    expect(any(b).text!.follows).toBe(other.styleId);
    expect(() => e.run('set_text_style', { styleId: other.styleId, name: 'BIG HOOK' })).toThrow(/already/);
    e.run('set_text_style', { styleId, name: 'Big Hook' });
    expect(e.project.textStyles![styleId]!.name).toBe('Big Hook');
  });

  it('is told to the AI together with who follows it, and in what they differ', () => {
    const { e, b, styleId } = titles();
    e.run('set_text', { clipIds: [b], style: { fill: '#00ccff' } });
    const text = describeSequence(e.project, e.seq);
    expect(text).toContain(`title styles of the project: ${styleId} "Big hook" (Anton, followed by 4)`);
    expect(text).toMatch(new RegExp(`"Two" follows ${styleId} except for colour at 0.2,-0.1`));
    expect(text).toMatch(new RegExp(`"One" follows ${styleId} at `));
  });

  it('is for titles, and stays in its project', () => {
    const { e, b, styleId } = titles();
    const { clipId } = e.run('add_clip', { assetId: 'ast_still', at: 0 });
    expect(() => e.run('follow_text_style', { clipIds: [clipId], styleId })).toThrow(/not a title/);
    expect(titleOf(e.clip(b), 30)).not.toHaveProperty('follows');
    expect(JSON.stringify(pieceOf(e.project, e.seq, [b]))).not.toContain(styleId);
  });
});
