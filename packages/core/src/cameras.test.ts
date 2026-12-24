import { describe, expect, it } from 'vitest';
import { calmest, camerasOfShot, decideShots, levelsOf, sideBySide, turnsByMicrophone, turnsByMouths, turnsByWords, type Shot, type Speaking, type View } from './cameras';
import { seeded } from './commands/testing';
import { peakToByte } from './peaks';

const view = (assetId: string, who: string[], fields: Partial<View> = {}): View => ({ assetId, who, wide: who.length > 1, start: 0, end: 1000, ...fields });
const VIEWS = [view('anna', ['Anna']), view('ben', ['Ben']), view('all', ['Anna', 'Ben'])];
const talk = (...turns: [string, number, number][]): Speaking[] => turns.map(([who, start, end]) => ({ who, start, end }));
const middle = ({ start, end }: { start: number; end: number }) => (start + end) / 2;
const lengths = (shots: Shot[]) => shots.map((s) => s.end - s.start);
const seen = (shots: Shot[]) => shots.map((s) => s.assetId);

describe('decideShots', () => {
  const plain = { shortest: 2, wideEvery: 0 };

  it('shows whoever speaks, without gaps', () => {
    const shots = decideShots(VIEWS, talk(['Anna', 1, 9.8], ['Ben', 10, 19.7], ['Anna', 20, 30]), { start: 0, end: 30 }, plain, middle);
    expect(seen(shots)).toEqual(['anna', 'ben', 'anna']);
    expect(shots[0]!.start).toBe(0);
    expect(shots.at(-1)!.end).toBe(30);
    shots.slice(1).forEach((s, i) => expect(s.start).toBe(shots[i]!.end));
  });

  it('cuts a little before the first word, at the moment it is told', () => {
    const asked: [number, number][] = [];
    const shots = decideShots(VIEWS, talk(['Anna', 0, 9.6], ['Ben', 10, 20]), { start: 0, end: 20 }, plain, ({ start, end }) => (asked.push([start, end]), 9.8));
    expect(asked).toEqual([[9.4, 10.1]]);
    expect(shots[1]!.start).toBe(9.8);
  });

  it('does not run after a short remark', () => {
    expect(seen(decideShots(VIEWS, talk(['Anna', 0, 10], ['Ben', 10, 10.6], ['Anna', 10.7, 20]), { start: 0, end: 20 }, plain, middle))).toEqual(['anna']);
  });

  it('shows everybody while they talk back and forth', () => {
    const quick = talk(['Anna', 0, 10], ['Ben', 10, 11.3], ['Anna', 11.4, 12.8], ['Ben', 12.9, 14.2], ['Anna', 14.4, 24]);
    expect(seen(decideShots(VIEWS, quick, { start: 0, end: 24 }, plain, middle))).toEqual(['anna', 'all', 'anna']);
    // Without a wide view the picture stays where it is.
    expect(seen(decideShots(VIEWS.slice(0, 2), quick, { start: 0, end: 24 }, plain, middle))).toEqual(['anna']);
  });

  it('opens with a wide view and comes back to it now and then', () => {
    const shots = decideShots(VIEWS, talk(['Anna', 0, 100]), { start: 0, end: 100 }, { shortest: 2, wideEvery: 25 }, middle);
    expect(seen(shots)).toEqual(['all', 'anna', 'all', 'anna', 'all', 'anna', 'all', 'anna']);
    for (const s of shots.filter((s) => s.assetId === 'all')) expect(s.end - s.start).toBeLessThan(7);
    expect(Math.min(...lengths(shots))).toBeGreaterThanOrEqual(2);
  });

  it('uses another camera while the right one is not running', () => {
    const late = [view('anna', ['Anna'], { start: 12 }), VIEWS[1]!, VIEWS[2]!];
    const shots = decideShots(late, talk(['Anna', 0, 30]), { start: 0, end: 30 }, plain, middle);
    expect(seen(shots)).toEqual(['all', 'anna']);
    expect(shots[1]!.start).toBeGreaterThanOrEqual(12);
    expect(shots[1]!.start).toBeLessThan(12.2);
    expect(seen(decideShots(late.slice(0, 2), talk(['Anna', 0, 30]), { start: 0, end: 30 }, plain, middle))).toEqual(['ben', 'anna']);
  });

  it('hides with another camera that a part of the talk is missing, for a while', () => {
    const cut = (jumps: number[], turns = talk(['Anna', 0, 40]), views = VIEWS, rhythm = plain) => decideShots(views, turns, { start: 0, end: 40 }, rhythm, middle, jumps).map((s) => [s.assetId, s.start]);
    expect(cut([10])).toEqual([['anna', 0], ['all', 10], ['anna', 13.5]]);
    // Lines that are short change the picture at each of them. What lasts less than a second is too short for one of its own.
    expect(cut([10, 13, 16, 19])).toEqual([['anna', 0], ['all', 10], ['anna', 13], ['all', 16], ['anna', 19]]);
    expect(cut([10, 10.6])).toEqual([['anna', 0], ['all', 10.6], ['anna', 14.1]]);
    // Somebody else begins there, so nothing goes on that could jump.
    expect(cut([10], talk(['Anna', 0, 10], ['Ben', 10, 40]))).toEqual([['anna', 0], ['ben', 10]]);
    // Everybody is in the picture: whoever speaks comes closer. Where nobody has a camera of their own, it stays.
    expect(cut([10], talk(['Anna', 0, 40]), [VIEWS[2]!, view('late', ['Anna'], { start: 10 })])).toEqual([['all', 0], ['late', 10]]);
    expect(cut([10], talk(['Cleo', 0, 40]))).toEqual([['all', 0]]);
    expect(cut([10], undefined, VIEWS.slice(0, 2))).toEqual([['anna', 0]]);
    // It counts as the wide view that comes now and then.
    expect(cut([20], undefined, undefined, { shortest: 2, wideEvery: 15 }).map(([, at]) => at)).toEqual([0, 4.5, 20, 23.5]);
  });

  it('never leaves a gap and never hurries, whatever is said', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const random = seeded(seed);
      const turns: Speaking[] = [];
      for (let at = random(); at < 120; ) {
        const end = at + random() ** 2 * 12 + 0.2;
        turns.push({ who: ['Anna', 'Ben', 'Cleo'][Math.floor(random() * 3)]!, start: at, end: Math.min(120, end) });
        at = end + random() * 0.6;
      }
      const [shortest, wideEvery] = [1 + random() * 3, random() < 0.5 ? 0 : 15 + random() * 20];
      const shots = decideShots(VIEWS, turns, { start: 0, end: 120 }, { shortest, wideEvery }, ({ start, end }) => start + random() * (end - start));
      expect(shots[0]!.start).toBe(0);
      expect(shots.at(-1)!.end).toBe(120);
      shots.slice(1).forEach((s, i) => {
        expect(s.start).toBe(shots[i]!.end);
        expect(s.assetId).not.toBe(shots[i]!.assetId);
      });
      expect(Math.min(...lengths(shots))).toBeGreaterThanOrEqual(shortest - 1e-6);
    }
  });
});

describe('sideBySide', () => {
  const [anna, ben] = VIEWS as [View, View, View];

  it('stands for the camera that shows everybody where there is none', () => {
    const both = sideBySide([anna, ben], 4)!;
    expect(both).toMatchObject({ who: ['Anna', 'Ben'], wide: true });
    const turns = talk(['Anna', 0, 10], ['Ben', 10, 11.2], ['Anna', 11.2, 12.4], ['Ben', 12.4, 13.6], ['Anna', 13.6, 30]);
    const shots = decideShots([anna, ben, both], turns, { start: 0, end: 30 }, { shortest: 2, wideEvery: 0 }, middle).map(camerasOfShot);
    expect(shots.map(({ assetId, beside }) => [assetId, beside])).toEqual([['anna', undefined], ['anna', ['ben']], ['anna', undefined]]);
  });

  it('takes the closest view of each, while all of them ran', () => {
    const near = view('near', ['Anna'], { start: 5, end: 40 });
    const pair = view('pair', ['Ben', 'Cleo'], { wide: false, end: 30 });
    expect(sideBySide([anna, near, pair], 4)).toMatchObject({ assetId: 'anna pair', start: 0, end: 30 });
    expect(sideBySide([anna, view('two', ['Anna'], { start: 2 })], 4)).toBeNull();
    expect(sideBySide([anna, ben, pair], 2)).toBeNull();
    expect(sideBySide([{ ...anna, end: 5 }, { ...ben, start: 6 }], 4)).toBeNull();
  });
});

describe('who speaks', () => {
  it('by the words of a transcript', () => {
    const word = (speaker: string | undefined, start: number) => ({ start, end: start + 0.3, ...(speaker ? { speaker } : {}) });
    expect(turnsByWords([word('Anna', 0), word('Anna', 1), word('Ben', 1.5), word(undefined, 2), word('Ben', 2.4), word('Ben', 9)])).toEqual([
      { who: 'Anna', start: 0, end: 1.3 }, { who: 'Ben', start: 1.5, end: 2.6999999999999997 }, { who: 'Ben', start: 9, end: 9.3 },
    ]);
  });

  it('by the loudest microphone, however it is set and although each hears the others', () => {
    const random = seeded(3);
    // Ben says little, his microphone is set 15 dB lower, and Anna is heard on it 12 dB quieter than on her own.
    const turns: [number, number, 0 | 1][] = [[0, 20, 0], [20.5, 23, 1], [23.5, 60, 0], [60.2, 62.4, 1], [63, 90, 0]];
    const level = [0, 1].map(() => new Float32Array(9000).fill(-75));
    for (const [start, end, who] of turns) {
      for (let i = start * 100; i < end * 100; i++) {
        const loud = -20 - 10 * random() - (Math.floor(i / 23) % 5 ? 0 : 25);
        level[who]![i] = Math.max(-75, loud - (who ? 15 : 0));
        level[1 - who]![i] = Math.max(-75, loud - 12 - (who ? 0 : 15));
      }
    }
    const heard = turnsByMicrophone([{ who: 'Anna', level: level[0]! }, { who: 'Ben', level: level[1]! }], 0.01);
    expect(heard.map((t) => t.who)).toEqual(['Anna', 'Ben', 'Anna', 'Ben', 'Anna']);
    heard.forEach((t, i) => {
      expect(Math.abs(t.start - turns[i]![0])).toBeLessThan(0.4);
      expect(Math.abs(t.end - turns[i]![1])).toBeLessThan(0.4);
    });
  });

  it('by the mouths that move', () => {
    const track = (from: number, to: number, shift: number) => ({ interval: 0.2, samples: Array.from({ length: 150 }, (_, i) => [{ x: 0.5, y: 0.5, w: 0.2, h: 0.3, talk: i * 0.2 + shift >= from && i * 0.2 + shift < to ? 0.4 : 0.02 }]) });
    const heard = turnsByMouths([{ who: 'left', faces: track(0, 10, 0), at: 0, pace: 1 }, { who: 'right', faces: track(10, 30, 3), at: 3, pace: 1 }], { start: 0, end: 25 });
    expect(heard.map((t) => t.who)).toEqual(['left', 'right']);
    expect(Math.abs(heard[1]!.start - 10)).toBeLessThan(1);
  });

  it('by a mouth under a beard as well, and never by a smile', () => {
    const turns: [number, number, string][] = [[0, 14, 'Ben'], [14, 30, 'Anna'], [30, 34, 'Ben'], [34, 58, 'Anna'], [58, 64, 'Ben'], [64, 100, 'Anna']];
    const random = seeded(7);
    // While somebody talks their mouth opens and closes, Ben's by a quarter of Anna's. Cleo listens, trembles and smiles now and then.
    const moves = (who: string, reach: number) => ({
      interval: 0.2, samples: Array.from({ length: 500 }, (_, i) => {
        const [talks, smiles] = [turns.some(([from, to, name]) => name === who && i * 0.2 >= from && i * 0.2 < to), i % 100 < 6 && who === 'Cleo'];
        return [{ x: 0.5, y: 0.5, w: 0.2, h: 0.3, talk: talks ? random() * reach : smiles ? 0.12 : random() * 0.02 }];
      }),
    });
    const cameras = [['Anna', 0.3], ['Ben', 0.075], ['Cleo', 0]] as const;
    const heard = turnsByMouths(cameras.map(([who, reach]) => ({ who, faces: moves(who, reach), at: 0, pace: 1 })), { start: 0, end: 100 });
    expect(heard.map((t) => t.who)).toEqual(turns.map(([, , who]) => who));
    heard.forEach((t, i) => expect(Math.abs(t.start - turns[i]![0])).toBeLessThan(1));
  });
});

describe('levelsOf', () => {
  it('puts a recording on the shared clock, silent where it did not run', () => {
    const data = Uint8Array.from({ length: 300 }, (_, i) => peakToByte(i < 200 ? 0.1 : 1));
    const level = levelsOf({ sampleRate: 48000, bucket: 480, data }, { at: 5, pace: 1 }, { start: 4, end: 9 }, 0.01);
    expect(level).toHaveLength(500);
    expect([level[50], level[499]]).toEqual([-90, -90]);
    expect(level[200]).toBeCloseTo(-20, 0);
    expect(level[350]).toBeCloseTo(0, 1);
  });
});

describe('calmest', () => {
  const level = new Float32Array(1000).fill(-20);
  level.fill(-50, 210, 222);
  level.fill(-60, 260, 268);

  it('takes the quietest moment', () => {
    expect(calmest(level, 0.01, [])({ start: 1.9, end: 3 })).toBeCloseTo(2.64, 1);
    expect(calmest(level, 0.01, [])({ start: 1.9, end: 2.5 })).toBeCloseTo(2.16, 1);
  });

  it('does not cut into a word, not even where it is quiet', () => {
    expect(calmest(level, 0.01, [{ start: 2.3, end: 2.9 }])({ start: 1.9, end: 3 })).toBeCloseTo(2.16, 1);
  });
});
