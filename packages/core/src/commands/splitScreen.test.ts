import { describe, expect, it } from 'vitest';
import { withPatches } from '../patch';
import { partOf } from '../pieces';
import { pictureSize, splitOf, splitsIn } from '../splitScreen';
import { checkSequence, clipEnd } from '../timeline';
import type { Project } from '../types';
import { Editor } from './testing';

interface Made { splits: { layout: string; start: number; end: number; parts: { clipId: string; name: string; part: string }[] }[] }
interface Apart { clips: { clipId: string; start: number; end: number; track: string }[] }

/** Somebody talks in the wide recording, all the way through, and nobody in the phone video. */
const TALK = { ast_wide: { words: Array.from({ length: 100 }, (_, i) => ({ text: `word${i}`, start: i * 0.55, end: i * 0.55 + 0.45 })) }, ast_tall: { words: [] } } as never;

/** A row of shots: 4 s of somebody talking, 3 s of a phone video, a picture for 3 s, and the talk again for 4 s. */
function row(closed = false): { e: Editor; talk: string; phone: string; still: string; last: string } {
  const e = new Editor({ transcripts: TALK });
  const add = (assetId: string, from: number, duration: number) => e.run('add_clip', { assetId, from, duration, mode: 'append' }).clipId;
  const ids = { talk: add('ast_wide', 0, 4), phone: add('ast_tall', 2, 3), still: add('ast_still', 0, 3), last: add('ast_wide', 30, 4) };
  if (closed) e.run('keep_closed_up', { on: true });
  return { e, ...ids };
}
const partsIn = (e: Editor, ...ids: string[]) => ids.map((id) => {
  const { x, y, width, height } = partOf(e.clip(id), pictureSize(e.project, e.clip(id))!, e.seq);
  return [x, y, width, height].map((n) => Math.round(n * 100) / 100 + 0);
});
/** What is seen of its corners and its border, in reference pixels: both grow with the picture. */
const edgesIn = (e: Editor, id: string) => {
  const { radius, stroke, transform: { scale, scaleX, scaleY } } = e.clip(id);
  const by = scale * Math.sqrt(scaleX * scaleY);
  return { round: radius * by, line: stroke.width * by };
};
const span = (e: Editor, id: string): [number, number] => [e.clip(id).start, clipEnd(e.clip(id))];
const linked = (e: Editor, ...ids: string[]) => new Set(ids.map((id) => e.clip(id).linkId)).size === 1 && !!e.clip(ids[0]!).linkId;

describe('two shots at once', () => {
  it('brings shots that follow each other to the same moment, as long as somebody talks', () => {
    for (const closed of [false, true]) {
      const { e, talk, phone, still, last } = row(closed);
      const { splits } = e.run<Made>('split_screen', { clipIds: [talk, phone] });
      expect(splits).toEqual([{ layout: 'stack', start: 0, end: 4, parts: [{ clipId: talk, name: 'wide.mp4', part: 'top' }, { clipId: phone, name: 'tall.mp4', part: 'bottom' }] }]);
      // The phone video shows a second more than before, and the row closes where it was.
      expect([span(e, talk), span(e, phone), span(e, still), span(e, last)]).toEqual([[0, 120], [0, 120], [120, 210], [210, 330]]);
      expect(partsIn(e, talk, phone)).toEqual([[0, 0, 1, 0.5], [0, 0.5, 1, 0.5]]);
      expect(linked(e, talk, phone)).toBe(true);
      expect([e.clip(talk).audio.muted, e.clip(phone).audio.muted]).toEqual([false, true]);
      expect(e.lastNotes).toEqual(['Only "wide.mp4" is heard.']);
      expect(checkSequence(e.seq, e.project)).toEqual([]);
    }
  });

  it('goes by who talks, also when that one comes later', () => {
    const { e, phone, still, last } = row();
    const { splits } = e.run<Made>('split_screen', { clipIds: [still, last], layout: 'corner' });
    // The picture stands behind for as long as the talk takes, in the row where the talk was.
    expect(splits[0]).toMatchObject({ start: 7, end: 11, parts: [{ name: 'still.png', part: 'behind' }, { name: 'wide.mp4', part: 'in the corner' }] });
    const [large, small] = splits[0]!.parts.map((p) => p.clipId);
    expect(partsIn(e, large!)[0]).toEqual([-0.39, 0, 1.78, 1]);
    expect(e.track('main').clips.at(-1)!.id).toBe(large);
    expect([span(e, large!), span(e, small!), span(e, phone)]).toEqual([[210, 330], [210, 330], [120, 210]]);
  });

  it('shares the frame only while both are there', () => {
    const e = new Editor({ transcripts: TALK });
    const talk = e.run('add_clip', { assetId: 'ast_wide', from: 0, duration: 10 }).clipId;
    const over = e.run('add_clip', { assetId: 'ast_tall', from: 1, duration: 3, at: 4, role: 'broll', mode: 'place' }).clipId;
    const { splits } = e.run<Made>('split_screen', { clipIds: [talk, over], layout: 'columns', share: 0.6 });
    expect(splits.map((s) => [s.start, s.end])).toEqual([[4, 7]]);
    expect(e.layout('main')).toEqual([[0, 120], [120, 210], [210, 300]]);
    const [before, during, after] = e.track('main').clips.map((c) => partsIn(e, c.id)[0]);
    expect([before, after]).toEqual([[-1.08, 0, 3.16, 1], [-1.08, 0, 3.16, 1]]);
    expect(during).toEqual([0, 0, 0.6, 1]);
    expect(partsIn(e, over)).toEqual([[0.6, 0, 0.4, 1]]);
    expect(splitsIn(e.project, e.seq)).toHaveLength(1);
  });

  it('refuses what it cannot do, and says what would work', () => {
    const { e, talk, phone, still, last } = row();
    expect(() => e.run('split_screen', { clipIds: [talk] })).toThrow('It takes two shots to share the frame.');
    expect(() => e.run('split_screen', { clipIds: [talk], layout: 'over' })).toThrow('does not share the frame with another shot');
    const fifth = e.run('add_clip', { assetId: 'ast_still', duration: 2, mode: 'append' }).clipId;
    expect(() => e.run('split_screen', { clipIds: [talk, phone, still, last, fifth] })).toThrow('5 shots cannot be shown at once.');
    const title = e.run('add_text', { text: 'Hello', at: 0, duration: 1 }).clipId;
    expect(() => e.run('split_screen', { clipIds: [talk, title] })).toThrow('"Hello" cannot share the frame.');
    expect(() => e.run('split_screen', { clipIds: [talk, phone], heard: [still] })).toThrow('is not one of these shots');
  });

  it('leaves a sound where somebody has put it', () => {
    const { e, talk, phone } = row();
    e.run('detach_audio', { clipId: phone });
    const sound = e.seq.tracks.flatMap((t) => t.clips).find((c) => c.kind === 'audio')!.id;
    e.run('move_clips', { clipIds: [sound], to: 0, alone: true });
    e.run('trim_clip', { clipId: sound, end: 1, alone: true });
    e.run('split_screen', { clipIds: [talk, phone] });
    expect(span(e, sound)).toEqual([0, 30]);
    expect(e.clip(sound).linkId).toBeUndefined();
  });
});

describe('changing a shared frame', () => {
  const made = () => {
    const x = row();
    x.e.run('split_screen', { clipIds: [x.talk, x.phone] });
    return x;
  };

  it('keeps what is not named', () => {
    const { e, talk, phone } = made();
    e.run('split_screen', { clipIds: [phone], line: 12, color: '#ff8800', share: 0.65 });
    e.run('split_screen', { clipIds: [talk], round: 20 });
    expect(splitOf(e.project, e.seq, talk)!.look).toMatchObject({ layout: 'stack', line: 12, color: '#ff8800', round: 20 });
    expect(splitOf(e.project, e.seq, talk)!.look!.share).toBeCloseTo(0.65, 2);
    e.run('split_screen', { clipIds: [talk], layout: 'columns' });
    expect(splitOf(e.project, e.seq, talk)!.look).toMatchObject({ layout: 'columns', line: 12, color: '#ff8800' });
    expect(span(e, talk)).toEqual(span(e, phone));
  });

  it('changes who is where with the order of the ids', () => {
    const { e, talk, phone } = made();
    e.run('split_screen', { clipIds: [phone, talk] });
    expect(partsIn(e, phone, talk)).toEqual([[0, 0, 1, 0.5], [0, 0.5, 1, 0.5]]);
    // Who is heard has nothing to do with that.
    expect([e.clip(talk).audio.muted, e.clip(phone).audio.muted]).toEqual([false, true]);
  });

  it('takes a third one in, and gives everybody the same share', () => {
    const { e, talk, phone, still } = made();
    const { splits } = e.run<Made>('split_screen', { clipIds: [talk, phone, still] });
    expect(splits[0]!.parts.map((p) => p.part)).toEqual(['top', 'middle', 'bottom']);
    expect(partsIn(e, talk, phone, still).map((p) => p[3])).toEqual([0.33, 0.33, 0.33]);
    expect(span(e, still)).toEqual([0, 120]);
    expect(linked(e, talk, phone, still)).toBe(true);
  });

  it('puts the large one below the small ones', () => {
    const { e, talk, phone } = made();
    const { splits } = e.run<Made>('split_screen', { clipIds: [phone, talk], layout: 'corner', corner: 'top-left', shape: 'circle', line: 6, color: '#ffffff' });
    const [large, small] = splits[0]!.parts.map((p) => p.clipId);
    // The phone video fills the frame now, on the main track, where the talk was.
    expect([e.clip(large!).assetId, e.clip(small!).assetId]).toEqual(['ast_tall', 'ast_wide']);
    expect(e.track('main').clips[0]!.id).toBe(large);
    const [x, y, width, height] = partsIn(e, small!)[0]!;
    expect([x! < 0.1, y! < 0.2, Math.abs((width! * 9) / 16 - height!) < 0.02]).toEqual([true, true, true]);
    expect(e.clip(small!).stroke.color).toBe('#ffffff');
    expect(edgesIn(e, small!).line).toBeCloseTo(6, 1);
    expect([e.clip(large!).audio.muted, e.clip(small!).audio.muted]).toEqual([true, false]);
  });

  it('draws corners and borders as thick as asked, however large the picture is drawn', () => {
    const { e, talk, phone } = made();
    e.run('split_screen', { clipIds: [talk], round: 30, focus: [{ clipId: phone, x: 0.5, y: 0.5, zoom: 2.5 }] });
    for (const id of [talk, phone]) expect(edgesIn(e, id).round, id).toBeCloseTo(30, 1);
    for (const shape of ['own', 'square', 'circle'] as const) {
      const { splits } = e.run<Made>('split_screen', { clipIds: [talk], layout: 'corner', shape, line: 8, round: 30, share: 0.3 });
      const small = splits[0]!.parts[1]!.clipId;
      expect(edgesIn(e, small).line, shape).toBeCloseTo(8, 1);
      // Half its width is what makes a square round.
      expect(edgesIn(e, small).round, shape).toBeCloseTo(shape === 'circle' ? (0.3 * 1080) / 2 : 30, 0);
      e.run('replace_media', { clipIds: [small], assetId: e.clip(small).assetId === 'ast_still' ? 'ast_tall' : 'ast_still' });
      expect(edgesIn(e, small).line, shape).toBeCloseTo(8, 1);
      expect(splitOf(e.project, e.seq, small)!.look).toMatchObject({ layout: 'corner', line: 8 });
    }
  });

  it('lets anybody be heard, and shows the spot that matters', () => {
    const { e, talk, phone } = made();
    e.run('split_screen', { clipIds: [talk], heard: [talk, phone], focus: [{ clipId: talk, x: 0.2, y: 0.5 }] });
    expect([e.clip(talk).audio.muted, e.clip(phone).audio.muted]).toEqual([false, false]);
    // The wide picture has 1080 of its 1920 columns in sight at this height, so a spot at a fifth of it lies to the left of the middle.
    const { transform, crop } = e.clip(talk);
    expect(crop.left).toBeLessThan(crop.right);
    expect(Math.abs(transform.x + (0.5 - (crop.left + (1 - crop.left - crop.right) / 2)))).toBeGreaterThan(0);
    expect(partsIn(e, talk)).toEqual([[0, 0, 1, 0.5]]);
    e.run('split_screen', { clipIds: [talk], focus: [{ clipId: talk, x: 0.2, y: 0.5, zoom: 2 }] });
    expect(e.clip(talk).crop.left).toBeGreaterThan(crop.left);
    expect(partsIn(e, talk)).toEqual([[0, 0, 1, 0.5]]);
  });

  it('silences nothing on a track that nobody may change', () => {
    for (const shut of ['locked', 'aiLocked'] as const) {
      const actor = shut === 'aiLocked' ? 'ai' : 'human';
      const e = new Editor({ transcripts: TALK });
      const phone = e.run('add_clip', { assetId: 'ast_tall', from: 2, duration: 4 }).clipId;
      const talk = e.run('add_clip', { assetId: 'ast_wide', from: 0, duration: 4, at: 6, role: 'broll' }).clipId;
      const { clipId: sound } = e.run('detach_audio', { clipId: phone });
      const { id: trackId } = e.seq.tracks.find((t) => t.clips.some((c) => c.id === sound))!;
      e.run('set_track', { trackId, [shut]: true });
      e.run('split_screen', { clipIds: [talk, phone] }, { actor });
      expect(e.clip(sound).audio.muted).toBe(false);
      expect(e.lastNotes).toEqual(['"tall.mp4" is still heard as well, because its sound lies on a track that nobody may change.']);
      const before = e.project;
      expect(() => e.run('split_screen', { clipIds: [talk], heard: [talk] }, { actor })).toThrow(shut === 'locked' ? 'is locked' : 'is protected from AI edits');
      expect(e.project).toBe(before);
      e.run('split_screen', { clipIds: [talk], heard: [talk, phone] }, { actor });
      // What it was asked for is there already on the locked track, and the other one may change.
      e.run('split_screen', { clipIds: [talk], heard: [phone] }, { actor });
      expect([e.clip(talk).audio.muted, e.clip(sound).audio.muted]).toEqual([true, false]);
    }
  });

  it('takes it apart: over each other', () => {
    const { e, talk, phone } = made();
    const { clips } = e.run<Apart>('split_screen', { clipIds: [phone], layout: 'over' });
    expect(clips.map((c) => [c.clipId, c.start, c.end])).toEqual([[talk, 0, 4], [phone, 0, 4]]);
    expect(partsIn(e, talk, phone)).toEqual([[-1.08, 0, 3.16, 1], [0, 0, 1, 1]]);
    expect(e.lastNotes).toEqual(['"tall.mp4" lies over "wide.mp4" now and covers it.']);
    expect(splitOf(e.project, e.seq, talk)).toBeNull();
    // From here on each of them goes its own way.
    e.run('trim_clip', { clipId: phone, end: 2 });
    expect([span(e, talk), span(e, phone)]).toEqual([[0, 120], [0, 60]]);
  });

  it('takes it apart: one after the other, the lowest one first', () => {
    for (const closed of [false, true]) {
      const { e, talk, phone, still, last } = row(closed);
      e.run('split_screen', { clipIds: [phone, talk, still] });
      const { clips } = e.run<Apart>('split_screen', { clipIds: [talk], layout: 'row' });
      expect(clips.map((c) => [c.clipId, c.start, c.end])).toEqual([[talk, 0, 4], [phone, 4, 8], [still, 8, 12]]);
      expect(e.track('main').clips.map((c) => [c.id, ...span(e, c.id)])).toEqual([[talk, 0, 120], [phone, 120, 240], [still, 240, 360], [last, 360, 480]]);
      for (const id of [talk, phone, still]) expect(partsIn(e, id)[0]![3]).toBe(1);
      expect(splitsIn(e.project, e.seq)).toEqual([]);
      expect(checkSequence(e.seq, e.project)).toEqual([]);
    }
  });
});

describe('two cutaways over a talk', () => {
  it('share the frame over it, and follow each other over it afterwards', () => {
    const e = new Editor({ transcripts: TALK });
    const talk = e.run('add_clip', { assetId: 'ast_wide', from: 0, duration: 12 }).clipId;
    const add = (assetId: string, at: number) => e.run('add_clip', { assetId, from: 0, duration: 2, at, role: 'broll', mode: 'place' }).clipId;
    const [phone, still] = [add('ast_tall', 3), add('ast_still', 5)];
    e.run('split_screen', { clipIds: [phone, still] });
    expect([span(e, phone), span(e, still), span(e, talk)]).toEqual([[90, 150], [90, 150], [0, 360]]);
    expect(e.track('main').clips).toHaveLength(1);
    const { clips } = e.run<Apart>('split_screen', { clipIds: [still], layout: 'row' });
    expect(clips.map((c) => [c.clipId, c.start, c.end, c.track])).toEqual([[phone, 3, 5, 'B-roll'], [still, 5, 7, 'B-roll']]);
    expect(e.layout('main')).toEqual([[0, 360]]);
  });
});

describe('what lay over the shots', () => {
  it('goes into the part of its shot, and what lay over both of them comes along once', () => {
    const { e, talk, phone } = row();
    const first = e.run('add_text', { text: 'Before', at: 1, duration: 1 }).clipId;
    const second = e.run('add_text', { text: 'After', at: 5, duration: 1 }).clipId;
    e.run('split_screen', { clipIds: [talk, phone] });
    expect(e.seq.tracks.flatMap((t) => t.clips).filter((c) => c.kind === 'text')).toHaveLength(2);
    expect([e.clip(first).transform.y < 0, e.clip(second).transform.y > 0]).toEqual([true, true]);
    expect(e.clip(second).start).toBeLessThan(120);
  });

  it('leaves the timeline as it was after an undo', () => {
    const { e, talk, phone, still } = row(true);
    const was = JSON.parse(JSON.stringify(e.project)) as Project;
    e.run('split_screen', { clipIds: [talk, phone, still], layout: 'grid', line: 8 });
    const back = withPatches(e.project, e.history.past.at(-1)!.inverse);
    expect({ ...JSON.parse(JSON.stringify(back)), updatedAt: 0 }).toEqual({ ...was, updatedAt: 0 });
  });
});
