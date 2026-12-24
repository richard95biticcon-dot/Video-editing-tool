import { describe, expect, it } from 'vitest';
import { overlap, titleSize } from './boxes';
import { captionWish } from './captionSeat';
import { coveredBy, takenBy } from './clearPlace';
import { Editor } from './commands/testing';
import { makeAsset } from './defaults';
import { areaFor, captionBand } from './safe';
import { facesAt } from './standing';
import type { Clip, FaceBox, TranscriptWord } from './types';

const EVERY = 0.2;
const TABLE: FaceBox[] = [{ x: 0.29, y: 0.45, w: 0.09, h: 0.16 }, { x: 0.69, y: 0.45, w: 0.09, h: 0.16 }];
/** Ana sits at the left of the table and Ben at the right. Then each of them is filmed from near. */
const SHOTS: { to: number; faces: FaceBox[]; voice: (second: number) => string }[] = [
  { to: 20, faces: TABLE, voice: (s) => (s < 10 ? 'Speaker 1' : 'Speaker 2') },
  { to: 30, faces: [{ x: 0.59, y: 0.45, w: 0.16, h: 0.29 }], voice: () => 'Speaker 2' },
  { to: 40, faces: [{ x: 0.43, y: 0.45, w: 0.16, h: 0.29 }], voice: () => 'Speaker 1' },
];
const shotAt = (second: number) => SHOTS.find((s) => second < s.to)!;
const WORDS: TranscriptWord[] = Array.from({ length: 80 }, (_, i) => ({ text: `word${i}`, start: i / 2, end: i / 2 + 0.4, speaker: shotAt(i / 2).voice(i / 2) }));

function talk(from: number, to: number): Editor {
  const e = new Editor({ transcripts: { ast_talk: { assetId: 'ast_talk', language: 'en', provider: 'test', words: WORDS } } });
  const faces = { interval: EVERY, samples: Array.from({ length: 200 }, (_, i) => shotAt(i * EVERY).faces) };
  e.project = { ...e.project, assets: { ...e.project.assets, ast_talk: makeAsset({ id: 'ast_talk', kind: 'video', name: 'Talk', duration: 40, fps: 30, hasAudio: true, width: 1920, height: 1080, faces, scenes: [20, 30] }) } };
  e.run('set_sequence', { aspect: '16:9' });
  e.run('add_clip', { assetId: 'ast_talk', from, to, at: 0, fit: 'cover' });
  e.run('name_speaker', { speaker: 'Speaker 1', name: 'Ana' });
  e.run('style_speaker', { speaker: 'Ana', about: 'Founder of a bakery with nine employees' });
  e.run('name_speaker', { speaker: 'Speaker 2', name: 'Ben' });
  return e;
}

const label = (e: Editor, name: string): Clip => e.seq.tracks.flatMap((t) => t.clips).find((c) => c.text?.text.startsWith(`*${name}`))!;
/** The edges of a label, as fractions of the frame. */
function edges(e: Editor, name: string) {
  const { cx, width, y, height } = takenBy(e.project, e.seq, label(e, name))!;
  const [left, right, bottom] = [(cx - width / 2) / e.seq.width, (cx + width / 2) / e.seq.width, 0.5 + y + height / 2 / e.seq.height];
  return { left, right, bottom, top: bottom - height / e.seq.height };
}

describe('the labels of people', () => {
  it('begin at the same edge and end at the same height, however long the names are', () => {
    const e = talk(20, 40);
    e.run('add_name_labels', {});
    const [ana, ben] = [edges(e, 'Ana'), edges(e, 'Ben')];
    expect(ben.left).toBeCloseTo(0.05, 3);
    expect(ana.left).toBeCloseTo(ben.left, 3);
    expect(ana.bottom).toBeCloseTo(ben.bottom, 3);
    expect(ana.bottom).toBeGreaterThan(0.8);
    expect(ana.top).toBeLessThan(ben.top);
    // One that is made later goes where the others are.
    e.run('set_clip', { clipIds: [label(e, 'Ben').id], y: 0.4 });
    const { bottom } = edges(e, 'Ben');
    e.run('delete_clips', { clipIds: [label(e, 'Ana').id] });
    e.run('add_name_labels', {});
    expect(edges(e, 'Ana').bottom).toBeCloseTo(bottom, 3);
  });

  it('stand on the side of the person when somebody else is in the picture', () => {
    const e = talk(0, 20);
    e.run('add_name_labels', {});
    expect(edges(e, 'Ana').left).toBeCloseTo(0.05, 3);
    expect(edges(e, 'Ben').right).toBeCloseTo(0.95, 3);
    expect(edges(e, 'Ben').bottom).toBeCloseTo(edges(e, 'Ana').bottom, 3);
  });

  it('stay at their edge when a name gets longer', () => {
    const e = talk(0, 20);
    e.run('add_name_labels', {});
    const before = [edges(e, 'Ana').left, edges(e, 'Ben').right];
    e.run('style_speaker', { speaker: 'Ana', about: 'Baker' });
    e.run('name_speaker', { speaker: 'Ben', name: 'Ben Okonkwo-Hartmann' });
    expect(edges(e, 'Ana').left).toBeCloseTo(before[0]!, 3);
    expect(edges(e, 'Ben').right).toBeCloseTo(before[1]!, 3);
  });

  it('get room above the captions, which make way for them in upright video and stay there', () => {
    const e = talk(20, 40);
    e.run('set_sequence', { aspect: '9:16' });
    e.run('auto_reframe', {});
    e.run('add_captions', { preset: 'punch' });
    const look = () => e.track('captions').captionStyle!;
    const usual = look().y;
    e.run('add_name_labels', {});
    const clear = () => {
      for (const name of ['Ana', 'Ben']) {
        for (const kind of ['face', 'chin', 'captions'] as const) expect(coveredBy(e.project, e.seq, label(e, name), [kind]).share, `${name} on ${kind}`).toBeLessThan(0.02);
        expect(edges(e, name).bottom * e.seq.height).toBeLessThan(captionBand(look(), e.seq).cy);
        expect(edges(e, name).left).toBeCloseTo(areaFor(e.project, e.seq)!.left, 3);
      }
    };
    clear();
    expect(look().y).toBeGreaterThan(usual);
    expect(captionWish(e.project, e.seq, e.track('captions'))).toBe(usual);
    e.run('add_captions', { preset: 'punch' });
    clear();
  });

  it('make way for captions that somebody has put somewhere', () => {
    const e = talk(20, 40);
    e.run('set_sequence', { aspect: '9:16' });
    e.run('auto_reframe', {});
    e.run('add_captions', { preset: 'punch' });
    e.run('set_caption_style', { style: { y: 0.17 } });
    e.run('add_name_labels', {});
    expect(e.track('captions').captionStyle!.y).toBe(0.17);
    for (const name of ['Ana', 'Ben']) expect(coveredBy(e.project, e.seq, label(e, name), ['face', 'captions']).share).toBeLessThan(0.02);
  });

  it('are as well placed in another shape, and do not hang over its edge', () => {
    const e = talk(20, 40);
    e.run('add_name_labels', {});
    const wide = e.project.activeSequenceId;
    e.run('duplicate_sequence', { aspect: '9:16' });
    for (const name of ['Ana', 'Ben']) {
      const { left, right, bottom } = edges(e, name);
      expect([left >= 0.05, right <= 0.98, bottom > 0.7 && bottom <= 0.8001], `${name} ${left} ${right} ${bottom}`).toEqual([true, true, true]);
    }
    expect(e.project.activeSequenceId).not.toBe(wide);
  });

  it('stand on the picture with the person when there are two above each other', () => {
    const e = talk(0, 20);
    e.run('set_sequence', { aspect: '9:16' });
    e.run('auto_reframe', { both: 'always' });
    e.run('add_name_labels', {});
    for (const name of ['Ana', 'Ben']) {
      const clip = label(e, name);
      const { cx, y, width, height } = takenBy(e.project, e.seq, clip)!;
      const box = { cx, cy: (0.5 + y) * e.seq.height, width, height, rotation: 0 };
      for (const face of facesAt(e.project, e.seq, clip.start + 5)) expect(overlap(box, face)).toBe(0);
    }
    const halves = ['Ana', 'Ben'].map((name) => (edges(e, name).bottom <= 0.5 ? 'upper' : 'lower'));
    expect(new Set(halves).size).toBe(2);
  });
});

describe('a lower third written by hand', () => {
  it('stands where the names of people do, unless it is given a place', () => {
    const e = talk(20, 40);
    e.run('add_text', { text: '*Dora*\nAsks from the audience', at: 1, duration: 3, preset: 'lower-third' });
    expect(edges(e, 'Dora').left).toBeCloseTo(0.05, 3);
    expect(edges(e, 'Dora').bottom).toBeCloseTo(0.853, 2);
    const { clipId } = e.run('add_text', { text: '*Emil*\nBaker', at: 5, duration: 3, preset: 'lower-third', y: -0.2 });
    expect(e.clip(clipId).transform.y).toBe(-0.2);
  });
});

describe('a title at the side of a wide frame', () => {
  it('comes into the frame of a narrow one', () => {
    const e = talk(20, 30);
    const { clipId } = e.run('add_text', { text: 'Nine people complained', at: 0, duration: 3, preset: 'headline', style: { size: 60 }, x: -0.3, y: -0.3 });
    const { width } = titleSize(e.clip(clipId), e.seq);
    expect(0.2 - width / 2 / e.seq.width).toBeGreaterThan(0);
    e.run('duplicate_sequence', { aspect: '9:16' });
    const copy = e.seq.tracks.flatMap((t) => t.clips).find((c) => c.text)!;
    const taken = takenBy(e.project, e.seq, copy)!;
    expect(taken.cx - taken.width / 2).toBeGreaterThanOrEqual(0);
  });
});
