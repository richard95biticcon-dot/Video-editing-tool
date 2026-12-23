import { describe, expect, it } from 'vitest';
import { makeClip, makeSequence, makeTrack } from './defaults';
import { fitWords, flawIn, framesOf, guessFlaw, holeFor, HURRY, mendFor, playMend, quietStretch, runsOn, spokenAnew, spokenPart } from './repair';
import type { TimelineWord } from './transcripts';
import type { Clip } from './types';

/** A word every half second with a tenth between them. A number instead of a word is a pause of that many seconds. */
function said(text: string, from = 0): TimelineWord[] {
  let at = from;
  return text.split(' ').flatMap((part, i): TimelineWord[] => {
    if (/^\d/.test(part)) { at += Number(part); return []; }
    at += 0.5;
    return [{ text: part, start: at - 0.5, end: at - 0.1, clipId: 'c', assetId: 'a', index: i }];
  });
}
const pick = (words: TimelineWord[], first: string, last = first) => ({ from: words.findIndex((w) => w.text === first), to: words.findIndex((w) => w.text === last) });
const round = (value: object) => JSON.parse(JSON.stringify(value, (_, v: unknown) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v))) as unknown;

describe('what has to be said', () => {
  const words = said('Most people cut their videos the slow way. I did too. Then I tried it.');

  it('speaks the whole sentence when somebody goes on talking on either side', () => {
    expect(runsOn(words, pick(words, 'cut'))).toBe(true);
    expect(spokenAnew(words, pick(words, 'cut'), 'edit')).toEqual({ from: 0, to: 7, text: 'Most people edit their videos the slow way.' });
    expect(spokenAnew(words, pick(words, 'the', 'way.'), 'by hand').text).toBe('Most people cut their videos by hand.');
  });

  it('speaks the new words alone between pauses, at the edges of sentences, or when somebody wants it', () => {
    const paused = said('So 0.2 honestly 0.2 it works.');
    expect(spokenAnew(paused, pick(paused, 'honestly'), 'frankly')).toEqual({ from: 1, to: 1, text: 'frankly' });
    const short = pick(words, 'I', 'too.');
    expect(spokenAnew(words, short, 'So did I')).toEqual({ ...short, text: 'So did I.' });
    expect(spokenAnew(words, pick(words, 'cut'), 'edit', false)).toEqual({ from: 2, to: 2, text: 'edit' });
  });

  it('keeps the ending of a sentence, and does not add a second one', () => {
    expect(spokenAnew(words, pick(words, 'way.'), 'road').text).toMatch(/slow road\.$/);
    expect(spokenAnew(words, pick(words, 'way.'), 'road!').text).toMatch(/slow road!$/);
    expect(spokenAnew(words, pick(words, 'way.'), ' the  “hard way?” ').text).toMatch(/slow the “hard way\?”$/);
  });

  it('takes both sentences when the words lie in two', () => {
    expect(spokenAnew(words, pick(words, 'way.', 'did'), 'way, and I').text).toBe('Most people cut their videos the slow way, and I too.');
  });
});

describe('the hole old words leave', () => {
  it('ends halfway into the pause on both sides, and never inside another word', () => {
    const words = said('one 0.4 two 0.2 three', 1);
    expect(round(holeFor(words, pick(words, 'two'), { start: 0, end: 10 }))).toEqual({ start: 1.65, end: 2.45, at: 1.9, until: 2.3, latest: 2.48, farthest: 2.48 });
    const close = said('one two three');
    expect(round(holeFor(close, pick(close, 'two'), { start: 0, end: 10 }))).toEqual({ start: 0.45, end: 0.95, at: 0.5, until: 0.9, latest: 0.9, farthest: 0.9 });
  });

  it('stays inside the shot, and lets the new words go on into the next one only while nobody speaks there', () => {
    const last = said('one two.', 1);
    expect(round(holeFor(last, pick(last, 'two.'), { start: 1.45, end: 2 }))).toEqual({ start: 1.475, end: 1.95, at: 1.5, until: 1.9, latest: 2, farthest: 3 });
    const next = said('one two. 0.4 three', 1);
    expect(round(holeFor(next, pick(next, 'two.'), { start: 1, end: 2 }))).toMatchObject({ latest: 2, farthest: 2.28 });
  });
});

describe('fitting new words into the hole', () => {
  const hole = { start: 0.9, end: 3.1, at: 1, until: 3, latest: 3.2, farthest: 4 };

  it('leaves them as they are when they fit, and closes a pause only when it would be noticed', () => {
    expect(fitWords(2.1, hole, false)).toEqual({ speed: 1, by: 0 });
    expect(fitWords(1.7, hole, false)).toEqual({ speed: 1, by: 0 });
    expect(round(fitWords(1.2, hole, false))).toEqual({ speed: 1, by: -0.8 });
  });

  it('hurries a little first, and then asks for room', () => {
    expect(round(fitWords(2.31, hole, false))).toEqual({ speed: 1.05, by: 0 });
    const long = fitWords(4.4, hole, false);
    expect(round(long)).toEqual({ speed: HURRY, by: 1.8 });
    expect(4.4 / long.speed).toBeCloseTo(hole.latest - hole.at + long.by, 6);
  });

  it('runs on into a silent shot before anything moves', () => {
    expect(fitWords(2.9, hole, true)).toEqual({ speed: 1, by: 0 });
    // Not enough even so: then the room is made where the shot ends, and nothing of the next one is covered.
    expect(round(fitWords(4.4, hole, true))).toEqual({ speed: HURRY, by: 1.8 });
  });
});

describe('what is in a spoken file', () => {
  it('goes from the first sound to the last, by what was measured rather than by the times of the words', () => {
    const words = said('Hello there.', 0);
    expect(round(spokenPart({ duration: 2, silences: [[0, 0.3], [0.8, 1], [1.5, 2]] }, words))).toEqual({ start: 0.27, end: 1.58 });
    expect(round(spokenPart({ duration: 1.2, silences: [] }, words))).toEqual({ start: 0, end: 1.2 });
    expect(round(spokenPart({ duration: 1.2 }, words))).toEqual({ start: 0, end: 0.98 });
    expect(spokenPart({ duration: 1.2 })).toEqual({ start: 0, end: 1.2 });
  });

  it('finds the longest stretch where nobody speaks', () => {
    const words = said('one 1 two 3 three 0.3 four', 1);
    expect(round(quietStretch({ duration: 9 }, words)!)).toEqual({ start: 3.05, end: 5.9 });
    // Somebody laughs in there.
    expect(round(quietStretch({ duration: 9, silences: [[1.5, 2.4], [5, 6]] }, words)!)).toEqual({ start: 5, end: 5.9 });
    expect(quietStretch({ duration: 3 }, said('one two three four five', 0.2))).toBeNull();
  });
});

describe('pictures that are filmed again', () => {
  const FRAME = 1 / 30;
  const shot = (id: string, start: number, duration: number, more: Partial<Clip> = {}) => makeClip('video', { id, start, duration, assetId: 'ast_a', ...more });
  const timeline = (...clips: Clip[]) => makeSequence({ fps: 30, tracks: [makeTrack('video', { role: 'main', clips })] });
  /** Which frame of the file a second of it belongs to. */
  const frame = (seconds: number | null) => (seconds === null ? null : Math.floor(seconds / FRAME + 1e-6));

  it('go on from the last good picture before the stretch and arrive at the first good one after it', () => {
    const mend = mendFor(timeline(shot('c', 100, 300, { sourceIn: 2 })), 'c', 160, 200)!;
    expect(round(mend)).toEqual({ at: 5.333, duration: 1.333, first: 3.983, last: 5.35, seconds: 1.4, lead: 0.033 });
    expect([frame(mend.first), frame(mend.last)]).toEqual([60 + 59, 60 + 100]);
    // Five seconds are played in the 42 frames from the one to the other.
    expect(round(playMend(mend, 5))).toEqual({ from: 0.119, speed: 3.571 });
  });

  it('begin with the first picture of a shot that is bad from the start, and end freely where it is bad to the end', () => {
    const seq = timeline(shot('a', 0, 50, { assetId: 'ast_b' }), shot('c', 50, 100, { sourceIn: 1 }), shot('d', 150, 60, { sourceIn: 9 }));
    const opens = mendFor(seq, 'c', 0, 80)!;
    expect([frame(opens.first), frame(opens.last), opens.lead]).toEqual([30, 60, 0]);
    expect(opens.seconds).toBeCloseTo(31 * FRAME, 9);
    const closes = mendFor(seq, 'c', 120, 400)!;
    expect([frame(closes.first), closes.last]).toEqual([30 + 69, null]);
    expect(closes.seconds).toBeCloseTo(31 * FRAME, 9);
    expect(closes.at + closes.duration).toBeCloseTo(150 * FRAME, 9);
    // Nothing to arrive at: no hurry. Only what is too short has to last longer.
    expect(playMend(closes, 5)).toEqual({ from: closes.lead, speed: 1 });
    expect(playMend(closes, closes.seconds / 2).speed).toBeCloseTo(0.5, 9);
  });

  it('find the good pictures on the other side of a cut made with the razor', () => {
    const seq = timeline(shot('a', 0, 60, { sourceIn: 1 }), shot('b', 60, 30, { sourceIn: 3 }), shot('c', 90, 60, { sourceIn: 4 }));
    const mend = mendFor(seq, 'b', 0, 1000)!;
    expect([frame(mend.first), frame(mend.last), round({ at: mend.at, duration: mend.duration })]).toEqual([89, 120, { at: 2, duration: 1 }]);
  });

  it('are found again after the clip was moved, trimmed or turned around', () => {
    for (const more of [{}, { sourceIn: 2.013 }, { speed: 1.37 }, { reversed: true }, { ramp: [{ t: 0, speed: 0.5 }, { t: 1, speed: 3 }] }]) {
      const clip = shot('c', 100, 300, more);
      for (const [from, to] of [[0, 300], [0, 17], [41, 80], [299, 300]] as const) {
        const flaw = flawIn(clip, 100 + from, 100 + to, 30);
        expect(framesOf({ ...clip, start: 7 }, flaw, 30)).toEqual([7 + from, 7 + to]);
      }
    }
    const flaw = flawIn(shot('c', 100, 300), 150, 200, 30);
    expect(framesOf(shot('c', 120, 280, { sourceIn: 20 * FRAME }), flaw, 30)).toEqual([150, 200]);
    // Cut in two inside of it, the first half still has its part.
    expect(framesOf(shot('c', 100, 80), flaw, 30)).toEqual([150, 180]);
  });

  it('are looked for where somebody marked them, otherwise around the playhead', () => {
    const clip = shot('c', 100, 300);
    const marked = (inPoint: number | null, outPoint: number | null) => guessFlaw(clip, { inPoint, outPoint, fps: 30 }, 200);
    expect([marked(null, null), marked(150, null), marked(150, 190), marked(50, 120), marked(390, 500)]).toEqual([[185, 215], [185, 215], [150, 190], [100, 120], [390, 400]]);
    // All of it is no part of it, and neither is another place.
    expect([marked(100, 400), marked(0, 900), marked(400, 450), marked(0, 100)]).toEqual(Array(4).fill([185, 215]));
    const around = (playhead: number, of = clip) => guessFlaw(of, { inPoint: null, outPoint: null, fps: 30 }, playhead);
    expect([around(0), around(105), around(396), around(900)]).toEqual([[101, 131], [101, 131], [369, 399], [369, 399]]);
    const brief = shot('b', 0, 12);
    expect(around(6, brief)).toEqual([3, 9]);
    expect(mendFor(timeline(brief), 'b', 3, 9)?.last).not.toBeNull();
    expect(around(0, shot('b', 0, 2))).toEqual([1, 2]);
  });

  it('are none when all of a shot is bad, or when it stands still', () => {
    expect(mendFor(timeline(shot('c', 0, 100)), 'c', 0, 100)).toBeNull();
    expect(mendFor(timeline(shot('c', 0, 100)), 'c', 100, 140)).toBeNull();
    expect(mendFor(timeline(shot('c', 0, 100, { speed: 0 })), 'c', 20, 40)).toBeNull();
    expect(mendFor(timeline(shot('c', 0, 100)), 'gone', 20, 40)).toBeNull();
  });

  it('follow footage that runs fast or backwards', () => {
    const fast = mendFor(timeline(shot('c', 0, 100, { speed: 2 })), 'c', 20, 40)!;
    expect([frame(fast.first), frame(fast.last)]).toEqual([39, 81]);
    const back = mendFor(timeline(shot('c', 0, 100, { reversed: true })), 'c', 20, 40)!;
    expect([frame(back.first), frame(back.last)]).toEqual([80, 59]);
    expect(back.seconds).toBeCloseTo(22 * FRAME, 9);
  });
});
