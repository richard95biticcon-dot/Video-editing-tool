import { describe, expect, it } from 'vitest';
import { makeAsset, makeClip } from './defaults';
import { scenesOf, whoIsShown, type Look } from './floor';
import type { Asset, FaceBox } from './types';

const EVERY = 0.2;

/** A steady stream of numbers that look random. */
function noise(seed: number): () => number {
  let state = seed;
  return () => ((state = (state * 48271) % 2147483647) / 2147483647);
}

interface Turn {
  who: number;
  from: number;
  to: number;
  /** A laugh or a nod moves the mouth as well, but less. */
  strong?: number;
}

const SEATS = [0.25, 0.75, 0.5];

/** People in one shot, whose mouths move the way real ones do: unevenly, with short rests, and never quite still. */
function talk(seconds: number, turns: Turn[], people = 2, seed = 7): FaceBox[][] {
  const next = noise(seed);
  return Array.from({ length: Math.ceil(seconds / EVERY) }, (_, i) => {
    const at = i * EVERY;
    return SEATS.slice(0, people).map((x, who): FaceBox => {
      const turn = turns.find((t) => t.who === who && at >= t.from && at < t.to);
      const moves = turn ? (next() < 0.12 ? 0.05 : 0.25 + next() * 0.5) * (turn.strong ?? 1) : next() * 0.05;
      return { x: x + (next() - 0.5) * 0.02, y: 0.4 + (next() - 0.5) * 0.02, w: 0.1 - who * 0.005, h: 0.17, talk: Math.round(moves * 1000) / 1000 };
    });
  });
}

/** Who is shown, as stretches: "0 0-8" is the person on the left from second 0 to 8, "0+1" both. */
function stretches(samples: FaceBox[][], choice: Parameters<typeof whoIsShown>[2] = { both: true }, change: (look: Look, i: number) => Look = (l) => l): string[] {
  const shown = whoIsShown(samples.map((boxes, i) => change({ boxes, cut: false }, i)), EVERY, choice);
  const out: { who: string; from: number; to: number }[] = [];
  shown.forEach(({ key }, i) => {
    const who = key.split(':')[1]!;
    const last = out.at(-1);
    if (last?.who === who) last.to = i + 1;
    else out.push({ who, from: i, to: i + 1 });
  });
  return out.map((s) => `${s.who} ${Math.round(s.from * EVERY)}-${Math.round(s.to * EVERY)}`);
}

describe('who is on screen', () => {
  it('goes along with whoever has the floor', () => {
    expect(stretches(talk(20, [{ who: 0, from: 0, to: 8 }, { who: 1, from: 8, to: 14 }, { who: 0, from: 14, to: 20 }]))).toEqual(['0 0-8', '1 8-14', '0 14-20']);
  });

  it('stays with somebody through a short remark and a laugh of the other one', () => {
    const turns = [{ who: 0, from: 0, to: 20 }, { who: 1, from: 5, to: 5.8 }, { who: 1, from: 12, to: 13.6, strong: 0.45 }];
    for (const seed of [1, 2, 3, 4, 5, 6]) expect(stretches(talk(20, turns, 2, seed)), `${seed}`).toEqual(['0 0-20']);
  });

  it('shows both while they talk at once', () => {
    expect(stretches(talk(20, [{ who: 0, from: 0, to: 13 }, { who: 1, from: 8, to: 20 }]))).toEqual(['0 0-8', '0+1 8-13', '1 13-20']);
  });

  it('shows both when the talk goes back and forth faster than anybody can look', () => {
    const quick = Array.from({ length: 9 }, (_, i) => ({ who: i % 2, from: 6 + i, to: 7 + i }));
    const turns = [{ who: 1, from: 0, to: 6 }, ...quick, { who: 0, from: 15, to: 24 }];
    for (const seed of [1, 2, 3, 4, 5, 6]) expect(stretches(talk(24, turns, 2, seed)), `${seed}`).toEqual([expect.stringMatching(/^1 0-[67]$/), expect.stringMatching(/^0\+1 [67]-1[45]$/), expect.stringMatching(/^0 1[45]-24$/)]);
    // One at a time, it does not follow every word either.
    expect(stretches(talk(24, turns), {}).length).toBeLessThan(7);
  });

  it('never shows two where only one is wanted', () => {
    const turns = [{ who: 0, from: 0, to: 20 }, { who: 1, from: 0, to: 20 }];
    expect(stretches(talk(20, turns), {})).toHaveLength(1);
    expect(stretches(talk(20, turns), { both: true }, (look, i) => ({ ...look, alone: i < 40 }))).toEqual([expect.stringMatching(/^[01] 0-8$/), '0+1 8-20']);
    expect(stretches(talk(20, turns), { both: true, only: 1 })).toEqual(['1 0-20']);
  });

  it('shows two all the time where that is wanted, whoever talks and whatever is written there', () => {
    const wanted = { both: 'always' } as const;
    const listens = talk(20, [{ who: 0, from: 0, to: 20 }]);
    expect(stretches(listens, wanted)).toEqual(['0+1 0-20']);
    expect(stretches(listens, wanted, (l, i) => ({ ...l, alone: i < 20 }))).toEqual(['0+1 0-20']);
    // A face that is not found for a few seconds is still there, one that has gone is not. A glimpse of the shot shows both too.
    const without = (from: number, to: number) => listens.map((boxes, i) => (i * EVERY >= from && i * EVERY < to ? boxes.slice(0, 1) : boxes));
    expect(stretches(without(8, 13), wanted)).toEqual(['0+1 0-20']);
    expect(stretches(without(8, 20), wanted)).toEqual(['0+1 0-8', '0 8-20']);
    expect(stretches(listens.slice(0, 5), wanted)).toEqual(['0+1 0-1']);
  });

  it('fills the frame with one person in the shots that show nobody else, also when two are wanted all the time', () => {
    const near = talk(8, [{ who: 0, from: 0, to: 8 }], 1);
    const shown = stretches([...talk(8, [{ who: 0, from: 0, to: 8 }]), ...near, ...talk(4, [])], { both: 'always' }, (l, i) => ({ ...l, cut: i === 40 || i === 80 }));
    expect(shown).toEqual(['0+1 0-8', '0 8-16', '0+1 16-20']);
  });

  it('picks the two who talk out of three', () => {
    const turns = [{ who: 0, from: 0, to: 8 }, { who: 1, from: 8, to: 16 }, { who: 2, from: 8, to: 16 }];
    // From left to right.
    expect(stretches(talk(16, turns, 3))).toEqual(['0 0-8', '2+1 8-16']);
  });

  it('stays with the most prominent one when no mouth was looked at', () => {
    const still = talk(8, []).map((boxes) => boxes.map(({ talk: _, ...box }) => box));
    expect(stretches(still)).toEqual(['0 0-8']);
    expect(stretches(still.map((b) => [...b].reverse().map((box, i) => (i ? { ...box, w: 0.05 } : box))))).toEqual(['0 0-8']);
  });

  it('trusts voices more than mouths once it knows whose they are', () => {
    // The one on the left hardly opens their mouth, the one on the right laughs and nods all the time.
    const turns = [{ who: 0, from: 0, to: 8, strong: 0.5 }, { who: 1, from: 0, to: 8, strong: 0.55 }, { who: 1, from: 8, to: 14 }, { who: 0, from: 14, to: 20, strong: 0.5 }, { who: 1, from: 14, to: 20, strong: 0.55 }];
    const heard = (i: number) => (i * EVERY < 8 || i * EVERY >= 14 ? ['Ann'] : ['Ben']);
    const samples = talk(20, turns);
    expect(stretches(samples)).not.toEqual(['0 0-8', '1 8-14', '0 14-20']);
    expect(stretches(samples, { both: true }, (look, i) => ({ ...look, heard: heard(i) }))).toEqual(['0 0-8', '1 8-14', '0 14-20']);
    // Somebody who asks from behind the camera is not in the picture.
    const asked = talk(20, [{ who: 0, from: 0, to: 12 }, { who: 1, from: 12, to: 20 }]);
    expect(stretches(asked, { both: true }, (look, i) => ({ ...look, heard: [i * EVERY < 3 ? 'Off' : i * EVERY < 12 ? 'Ann' : 'Ben'] })).slice(-2)).toEqual([expect.stringMatching(/^0 \d+-12$/), '1 12-20']);
  });

  it('goes along with the voices alone where it is known whose faces they are', () => {
    // Filmed from too far away to see a mouth move, and the larger face is not the one that talks first.
    const samples = talk(20, []).map((boxes) => boxes.map(({ talk: _, ...box }, who) => (who ? box : { ...box, w: box.w * 1.1 })));
    const known = (names: (string | undefined)[], voices: [until: number, name: string][]) => stretches(samples, { both: true }, (look, i) => ({ ...look, names, heard: [voices.find(([until]) => i * EVERY < until)![1]] }));
    expect(known(['Ann', 'Ben'], [[8, 'Ben'], [20, 'Ann']])).toEqual(['1 0-8', '0 8-20']);
    // One of them is enough when only one voice is heard.
    expect(known([undefined, 'Ben'], [[20, 'Ben']])).toEqual(['1 0-20']);
    expect(known(['', 'Ben'], [[20, 'Ben']])).toEqual(['1 0-20']);
    // Somebody else asks a question.
    expect(known(['Ann', 'Ben'], [[8, 'Ben'], [11, 'Off'], [20, 'Ben']])).toEqual(['1 0-20']);
  });

  it('goes on to somebody who is still there when the other one leaves', () => {
    const samples = talk(12, [{ who: 0, from: 0, to: 5 }]).map((boxes, i) => (i * EVERY < 6 ? boxes : boxes.slice(1)));
    expect(stretches(samples)).toEqual(['0 0-6', '1 6-12']);
  });

  it('begins anew in every shot', () => {
    // A close picture of one person between two wide ones.
    const close = talk(4, [{ who: 0, from: 0, to: 4 }], 1).map(([box]) => [{ ...box!, x: 0.5, w: 0.3, h: 0.5 }]);
    const wide = talk(6, [{ who: 1, from: 0, to: 6 }]);
    const samples = [...wide, ...close, ...wide];
    const shown = whoIsShown(samples.map((boxes, i) => ({ boxes, cut: i === 30 || i === 50 })), EVERY, { both: true });
    expect([...new Set(shown.map((s) => s.key))]).toEqual(['0:1', '30:0', '50:1']);
    expect(shown[35]!.at).toEqual([0]);
  });

  it('follows somebody who walks through the picture and turns away for a moment', () => {
    const samples = Array.from({ length: 60 }, (_, i): FaceBox[] => (i > 20 && i < 28 ? [] : [{ x: 0.1 + i * 0.013, y: 0.4, w: 0.1, h: 0.17, talk: 0.3 }]));
    expect(new Set(whoIsShown(samples.map((boxes) => ({ boxes, cut: false })), EVERY, { both: true }).map((s) => s.key)).size).toBe(1);
  });
});

describe('scenes on a timeline', () => {
  const film = (samples: FaceBox[][], fields: Partial<Asset> = {}): Asset => makeAsset({ id: 'ast', kind: 'video', name: 'Talk', width: 1920, height: 1080, duration: samples.length * EVERY, faces: { interval: EVERY, samples }, ...fields });
  const clip = (start: number, duration: number, sourceIn: number) => makeClip('video', { id: `c${start}`, start, duration, sourceIn, assetId: 'ast' });

  it('go on where a pause was cut out', () => {
    const asset = film(talk(20, [{ who: 0, from: 0, to: 12 }, { who: 1, from: 12, to: 20 }]));
    const row = [clip(0, 90, 0), clip(90, 120, 5), clip(210, 200, 12)];
    expect(scenesOf(row, asset, 30, { both: true }).map((s) => [s.start, s.end, s.people])).toEqual([[0, 210, 1], [210, 410, 1]]);
  });

  it('change where it is calm, but not at the cost of what comes before or after', () => {
    const asset = film(talk(20, [{ who: 0, from: 0, to: 8 }, { who: 1, from: 8, to: 20 }]));
    const row = [clip(0, 600, 0)];
    const at = (calm: (frame: number) => number) => scenesOf(row, asset, 30, { calm })[1]!.start;
    const plain = at((frame) => frame);
    expect(Math.abs(plain - 240)).toBeLessThanOrEqual(12);
    expect(at(() => 247)).toBe(247);
    expect(at(() => 10)).toBe(plain);
    expect(at(() => 595)).toBe(plain);
    const [before, after] = scenesOf(row, asset, 30, { calm: () => 250 });
    expect(after!.seen[0]!.frame).toBe(250);
    // Whoever is shown up to there is still found, although the other one talks already.
    expect(before!.seen.at(-1)!.faces[0]!.x).toBeCloseTo(0.25, 1);
    expect(after!.seen[0]!.faces[0]!.x).toBeCloseTo(0.75, 1);
  });

  it('change exactly with the footage', () => {
    const wide = talk(6, [{ who: 1, from: 0, to: 6 }]);
    const samples = [...wide, ...talk(6, [{ who: 0, from: 0, to: 6 }])];
    // The cut lies between two looks.
    const asset = film(samples, { scenes: [5.9] });
    expect(scenesOf([clip(0, 360, 0)], asset, 30, { both: true, calm: () => 0 }).map((s) => s.start)).toEqual([0, 177]);
    expect(scenesOf([clip(60, 200, 4)], asset, 30).map((s) => s.start)).toEqual([60, 117]);
  });

  it('never take a face from the shot before or after', () => {
    const [left, right] = [{ x: 0.2, y: 0.4, w: 0.1, h: 0.2 }, { x: 0.8, y: 0.4, w: 0.1, h: 0.2 }];
    const first = (change: number, sourceIn: number) => {
      const asset = film(Array.from({ length: 50 }, (_, i) => [i * EVERY < change ? left : right]), { scenes: [change] });
      const asked: number[] = [];
      const [scene] = scenesOf([clip(0, 60, sourceIn)], asset, 30, { names: (look) => (asked.push(look), []) });
      return [scene!.seen[0]!.faces[0]!.x, asked[0]];
    };
    // The camera changes right after a look, or right before one that is nearer than the last one of its own shot.
    expect(first(4.05, 4.06)).toEqual([0.8, 21]);
    expect(first(3.97, 3.93)).toEqual([0.2, 19]);
  });
});
