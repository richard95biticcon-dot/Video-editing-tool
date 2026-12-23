import { describe, expect, it } from 'vitest';
import { makeAsset } from '../defaults';
import { cameraScreenOf, partOf, pieceShown } from '../pieces';
import { captionHeight } from '../safe';
import { clipEnd, findClip } from '../timeline';
import type { Clip, FaceBox, TranscriptWord } from '../types';
import { textHeight } from './graphics';
import { Editor } from './testing';

const EVERY = 0.2;
const SIZE = { width: 1920, height: 1080 };
/** Seconds in which somebody talks: the one on the left (0), the one on the right (1). */
type Turn = [who: 0 | 1, from: number, to: number];

const box = (x: number, talk: number): FaceBox => ({ x, y: 0.4, w: 0.1, h: 0.17, talk });
const faces = (seconds: number, turns: Turn[], [left, right]: [number, number]) => ({
  interval: EVERY,
  samples: Array.from({ length: Math.ceil(seconds / EVERY) }, (_, i) => [left, right].map((x, who) => box(x, turns.some(([w, from, to]) => w === who && i * EVERY >= from && i * EVERY < to) ? 0.5 : 0.02))),
});

/** The left one, both at once, the right one. */
const TALK: Turn[] = [[0, 0, 13], [1, 8, 20]];
/** A word every half second, sentences of three seconds, and a rest before 8 and 13. */
const WORDS: TranscriptWord[] = Array.from({ length: 40 }, (_, i) => ({ text: `word${i}${i % 6 === 5 ? '.' : ''}`, start: i * 0.5 + (i === 16 || i === 26 ? 0.2 : 0), end: i * 0.5 + (i === 15 || i === 25 ? 0.3 : 0.49) }));

function session(turns: Turn[] = TALK, at: [number, number] = [0.25, 0.75], fields: object = {}): Editor {
  const transcripts = { ast_talk: { assetId: 'ast_talk', language: 'en', provider: 'test', words: WORDS } };
  const e = new Editor({ transcripts });
  e.project = { ...e.project, assets: { ...e.project.assets, ast_talk: makeAsset({ id: 'ast_talk', kind: 'video', name: 'Talk', duration: 20, fps: 30, hasAudio: true, ...SIZE, faces: faces(20, turns, at), ...fields } as never) } };
  return e;
}

const add = (e: Editor, input: object = {}): string => e.run('add_clip', { assetId: 'ast_talk', at: 0, fit: 'cover', ...input }).clipId;
const videos = (e: Editor): Clip[] => e.seq.tracks.filter((t) => t.role !== 'captions').flatMap((t) => t.clips.filter((c) => c.kind === 'video')).sort((a, b) => a.start - b.start);
const base = (e: Editor): Clip[] => e.track('main').clips;
/** The part of the frame a clip fills, in pixels, and the piece of the picture that is in it. */
const part = (e: Editor, clip: Clip): number[] => {
  const { x, y, width, height } = partOf(clip, SIZE, e.seq);
  return [x * e.seq.width, y * e.seq.height, (x + width) * e.seq.width, (y + height) * e.seq.height].map(Math.round);
};
const middle = (clip: Clip): number => pieceShown(clip).x + pieceShown(clip).width / 2;

describe('whoever speaks', () => {
  it('fills the frame, and both do while they talk at once', () => {
    const e = session();
    const id = add(e);
    e.run('auto_reframe', { both: true });
    expect(e.track('main').clips.map((c) => [c.start, clipEnd(c), c.fit])).toEqual([[0, 243, 'cover'], [243, 393, 'contain'], [393, 600, 'cover']]);
    const [one, two, three] = base(e);
    expect(one!.id).toBe(id);
    expect([one!.transform.x, three!.transform.x].map(Math.sign)).toEqual([1, -1]);
    const other = videos(e).find((c) => c.start === 243 && c.id !== two!.id)!;
    expect([part(e, two!), part(e, other)]).toEqual([[0, 0, 1080, 960], [0, 960, 1080, 1920]]);
    expect(middle(two!)).toBeCloseTo(0.25, 1);
    expect(middle(other)).toBeCloseTo(0.75, 1);
    expect(other.linkId).toBe(two!.linkId);
    expect([two!.audio.muted, other.audio.muted]).toEqual([false, true]);
    expect(videos(e)).toHaveLength(4);
  });

  it('is followed one at a time when that is wanted', () => {
    const e = session([[0, 0, 8], [1, 8, 20]]);
    add(e);
    expect(e.run('auto_reframe', {})).toEqual({ reframed: 1 });
    expect(videos(e)).toHaveLength(1);
    // The cut from one to the other comes in the rest before a word.
    expect(videos(e)[0]!.keyframes['transform.x']!.map((k) => [k.t, k.ease])).toEqual([[0, 'linear'], [242, 'hold'], [243, 'linear']]);
  });

  it('is decided for all clips of a recording together', () => {
    const e = session([[0, 0, 10], [1, 10, 20]]);
    // The person on the left is a little larger, and would be shown wherever a clip begins without a word.
    add(e, { from: 0, to: 9 });
    for (const [from, to] of [[10, 10.6], [11.2, 11.8], [13, 20]]) add(e, { from, to, mode: 'append' });
    e.run('auto_reframe', { both: true });
    expect(base(e).map((c) => Math.sign(c.transform.x))).toEqual([1, -1, -1, -1]);
  });

  it('stands beside the other one in a wide frame that is tighter than the picture', () => {
    const e = session(TALK, [0.1, 0.9], { width: 2560, height: 1080 });
    e.run('set_sequence', { aspect: '16:9' });
    add(e);
    e.run('auto_reframe', { both: true });
    const [, two] = base(e);
    const pair = videos(e).filter((c) => c.start === two!.start);
    expect(pair.map((c) => partOf(c, { width: 2560, height: 1080 }, e.seq)).map((p) => [p.x, p.y, p.width, p.height].map((n) => Math.round(n * 100) / 100))).toEqual([[0, 0, 0.5, 1], [0.5, 0, 0.5, 1]]);
  });

  it('is seen with the other one in one picture where both fit', () => {
    const e = session(TALK, [0.42, 0.6]);
    e.run('set_sequence', { aspect: '1:1' });
    add(e);
    expect(e.run('auto_reframe', { both: true, zoom: 1.5 })).toEqual({ reframed: 3, together: 1 });
    expect(videos(e).map((c) => [c.fit, c.transform.scale])).toEqual([['cover', 1.5], ['cover', 1], ['cover', 1.5]]);
    // The middle between the two.
    expect(videos(e)[1]!.transform.x).toBeCloseTo(-0.01 * (16 / 9), 2);
  });

  it('needs no cuts where nothing of the picture is cut off', () => {
    const e = session();
    e.run('set_sequence', { aspect: '16:9' });
    add(e);
    e.run('auto_reframe', { both: true });
    expect(videos(e)).toHaveLength(1);
  });
});

describe('deciding it again', () => {
  it('gives the same result a second time, and one person when that is wanted', () => {
    const e = session();
    add(e);
    const look = () => videos(e).map((c) => [c.start, c.duration, c.sourceIn, c.fit, c.crop, c.transform, c.audio.muted]);
    e.run('auto_reframe', { both: true });
    const first = look();
    e.run('auto_reframe', { both: true });
    expect(look()).toEqual(first);
    // Without a word about it, they stay together.
    expect(e.run('auto_reframe', {})).toEqual({ reframed: 2, leftAsTheyAre: 1 });
    expect(look()).toEqual(first);
    e.run('auto_reframe', { both: false });
    expect(videos(e).map((c) => [c.fit, c.crop.left, c.transform.scale, c.audio.muted])).toEqual(Array(3).fill(['cover', 0, 1, false]));
    expect(videos(e).every((c) => !c.linkId)).toBe(true);
    expect(e.seq.tracks.filter((t) => t.role === 'broll').flatMap((t) => t.clips)).toEqual([]);
  });

  it('takes one named clip out of the pair, whichever half was meant', () => {
    for (const half of [0, 1]) {
      const e = session();
      add(e);
      e.run('auto_reframe', { both: true });
      const pair = videos(e).filter((c) => c.start === 243);
      e.run('auto_reframe', { clipIds: [pair[half]!.id] });
      expect(videos(e)).toHaveLength(3);
      expect(base(e)[1]).toMatchObject({ fit: 'cover', crop: { left: 0, right: 0, top: 0, bottom: 0 }, audio: { muted: false } });
    }
  });

  it('leaves a camera above its screen alone', () => {
    const e = session(TALK, [0.25, 0.75], { inset: { x: 0.7, y: 0.6, width: 0.25, height: 0.3 } });
    const id = add(e);
    e.run('camera_and_screen', {});
    expect(() => e.run('auto_reframe', { both: true })).toThrow(/shows two pictures at once/);
    expect(cameraScreenOf(e.seq, findClip(e.seq, id)!, e.project.assets.ast_talk!)?.show).toBe('both');
  });

  it('says what is missing', () => {
    const e = session(TALK, [0.25, 0.75], { faces: undefined });
    add(e);
    expect(() => e.run('auto_reframe', { both: true })).toThrow(/No face data for ast_talk/);
    expect(() => new Editor().run('auto_reframe', {})).toThrow(/no video clips/);
  });

  it('cuts the sound along that was taken off the picture', () => {
    const e = session();
    const id = add(e);
    e.run('detach_audio', { clipId: id });
    e.run('auto_reframe', { both: true });
    const sounds = e.seq.tracks.filter((t) => t.kind === 'audio').flatMap((t) => t.clips);
    expect(sounds.map((c) => [c.start, clipEnd(c)])).toEqual([[0, 243], [243, 393], [393, 600]]);
    sounds.forEach((sound, i) => expect(sound.linkId).toBe(base(e)[i]!.linkId));
    expect(videos(e).every((c) => c.audio.muted)).toBe(true);
  });
});

describe('words on the picture', () => {
  const captions = (e: Editor) => e.track('captions').clips.map((c) => ({ start: c.start, end: clipEnd(c), y: c.caption!.style.y }));
  const line = (e: Editor): number => captionHeight(e.track('captions').captionStyle!, e.seq) / 2;

  it('stand between the two for as long as both are shown', () => {
    for (const first of ['captions', 'framing']) {
      const e = session();
      add(e);
      if (first === 'captions') e.run('add_captions', {});
      e.run('auto_reframe', { both: true });
      if (first === 'framing') e.run('add_captions', {});
      const all = captions(e);
      const within = all.filter((c) => c.start >= 243 && c.end <= 393);
      expect(within.length).toBeGreaterThan(1);
      for (const c of within) expect(c.y).toBeCloseTo(line(e), 2);
      expect(all.filter((c) => c.end <= 243 || c.start >= 393).every((c) => c.y === undefined)).toBe(true);
      // None is held into the other picture, where it would stand on a face.
      expect(all.some((c) => [243, 393].some((change) => c.start < change && c.end > change))).toBe(false);
      // Back to one person: every caption is where the others are.
      e.run('auto_reframe', { both: false });
      expect(captions(e).every((c) => c.y === undefined)).toBe(true);
    }
  });

  it('stay between them in a frame of another shape', () => {
    const e = session();
    add(e);
    e.run('auto_reframe', { both: true });
    e.run('add_captions', {});
    for (const aspect of ['4:5', '9:16']) {
      e.run('duplicate_sequence', { aspect });
      const seated = captions(e).filter((c) => c.y !== undefined);
      expect(seated.length).toBeGreaterThan(1);
      for (const c of seated) expect(c.y).toBeCloseTo(line(e), 2);
    }
  });

  it('share one place when both talk all the time', () => {
    const e = session([[0, 0, 20], [1, 0, 20]]);
    add(e);
    e.run('auto_reframe', { both: true });
    e.run('add_captions', {});
    const usual = () => e.track('captions').captionStyle!.y;
    expect(usual()).toBeCloseTo(line(e), 2);
    expect(captions(e).every((c) => c.y === undefined)).toBe(true);
    // Beside each other, there is no line between them for words to stand on.
    e.run('duplicate_sequence', { aspect: '16:9' });
    expect(usual()).toBeGreaterThan(0.1);
    e.run('activate_sequence', { sequenceId: Object.keys(e.project.sequences).find((id) => id !== e.seq.id)! });
    e.run('auto_reframe', { both: false });
    expect(usual()).toBeGreaterThan(0.1);
  });

  it('keep the frame for one person while a short title is read', () => {
    const e = session([[0, 0, 20], [1, 0, 20]]);
    add(e);
    e.run('add_text', { text: 'The headline', at: 0, duration: 4 });
    e.run('auto_reframe', { both: true });
    expect(base(e).map((c) => [c.fit, c.start])).toEqual([['cover', 0], ['contain', expect.any(Number)]]);
    expect(base(e)[1]!.start).toBeGreaterThanOrEqual(120);
    expect(base(e)[1]!.start).toBeLessThan(140);
  });
});

describe('clips from a talk between two people', () => {
  const build = (turns: Turn[], recipe: object = {}) => {
    const e = session(turns);
    e.run('set_clip_settings', { recipe: { layout: 'follow', removeSilences: false, removeFillers: false, ...recipe } });
    e.run('add_candidates', { assetId: 'ast_talk', candidates: [{ start: 0.5, end: 19, title: 'Two of them', headline: 'They disagree' }] });
    e.run('build_clips', { candidateIds: e.project.clip.candidates.map((c) => c.id) });
    return e;
  };

  it('show both while they talk to each other, without a zoom on one half', () => {
    const e = build(TALK, { punchIns: true });
    const pairs = videos(e).filter((c) => c.fit === 'contain');
    expect(pairs.length).toBeGreaterThan(1);
    expect(pairs.every((c) => !c.motionLoop)).toBe(true);
    expect(base(e).filter((c) => c.fit === 'cover').some((c) => c.motionLoop)).toBe(true);
    expect(() => e.run('punch_ins', { clipIds: pairs.map((c) => c.id) })).toThrow(/two pictures at once/);
    // Zooms that are put on later leave the halves alone too.
    e.run('punch_ins', {});
    expect(videos(e).filter((c) => c.fit === 'contain').every((c) => !c.motionLoop)).toBe(true);
  });

  it('open on one person, so that the headline covers nobody', () => {
    const e = build([[0, 0, 20], [1, 0, 20]]);
    const headline = e.seq.tracks.flatMap((t) => t.clips).find((c) => c.text)!;
    const both = videos(e).filter((c) => c.fit === 'contain');
    expect(both.length).toBeGreaterThan(1);
    expect(both.every((c) => c.start >= clipEnd(headline))).toBe(true);
    expect(headline.transform.y + textHeight(headline, e.seq) / 2).toBeLessThan(-0.2);
  });

  it('follow one at a time when that was chosen', () => {
    expect(videos(build(TALK, { both: false, punchIns: false })).map((c) => c.fit)).toEqual(['cover']);
  });
});
