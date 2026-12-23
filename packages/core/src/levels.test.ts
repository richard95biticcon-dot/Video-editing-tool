import { describe, expect, it } from 'vitest';
import { defaultClipAudio, makeAsset } from './defaults';
import { evenBy, evenedLoudness, findLevels, heardFrom, playedLoudness, spokenLevels } from './levels';
import type { GenerationInfo, SpokenLevel, TranscriptWord } from './types';

const STEP = 0.01;
type Said = [text: string, loud: number, pause?: number];

/** Words of 0.3 s each and their sound at so many LUFS, with a pause after a line: "-60" is the room between them. */
function recording(lines: Said[], speakers: string[] = []): { words: TranscriptWord[]; power: number[] } {
  const words: TranscriptWord[] = [];
  const power: number[] = [];
  const sound = (seconds: number, loud: number) => { for (let i = 0; i < Math.round(seconds / STEP); i++) power.push(10 ** ((loud + 0.691) / 10)); };
  sound(0.5, -60);
  lines.forEach(([text, loud, pause = 0.4], n) => {
    for (const word of text.split(' ')) {
      const start = power.length * STEP;
      sound(0.27, loud);
      words.push({ text: word, start, end: power.length * STEP, ...(speakers[n] ? { speaker: speakers[n] } : {}) });
      sound(0.03, -60);
    }
    sound(pause, -60);
  });
  return { words, power };
}
const found = (lines: Said[], speakers?: string[]): SpokenLevel[] => {
  const { words, power } = recording(lines, speakers);
  return findLevels(words, power, STEP);
};
const by = (levels: SpokenLevel[]) => levels.map((l) => l.by);
const LONG = 'This is a line that takes some time to say out loud.';

describe('findLevels', () => {
  it('finds the lines that are louder or quieter than the rest', () => {
    const levels = found([[LONG, -19], [LONG, -13.8], [LONG, -19.2], [LONG, -19], [LONG, -25], [LONG, -19]]);
    expect(by(levels)).toEqual([0, -5.2, 0, 6, 0]);
    // Each of them from its first word to its last, and what is alike is one.
    expect(levels[0]!.from).toBeCloseTo(0.5, 5);
    expect(levels[1]!.to - levels[1]!.from).toBeCloseTo(12 * 0.3 - 0.03 + 2 * 0.05, 2);
    expect(levels[2]!.to - levels[2]!.from).toBeCloseTo(24 * 0.3 + 0.4 - 0.03 + 2 * 0.05, 2);
  });

  it('is empty for a recording that is even, for one that is silent, and without words', () => {
    expect(found([[LONG, -19], [LONG, -18.4], [LONG, -19.5]])).toEqual([]);
    expect(found([[LONG, -90]])).toEqual([]);
    expect(findLevels([], [1, 1, 1], STEP)).toEqual([]);
    // Said, by the transcript, after the sound has ended.
    expect(findLevels([{ text: 'Late.', start: 5, end: 6 }], [0.1, 0.1], STEP)).toEqual([]);
  });

  it('brings two people to the same loudness, whoever speaks more', () => {
    const levels = found([[LONG, -16], ['Really?', -22], [LONG, -16], [LONG, -22], [LONG, -16]], ['Ann', 'Ben', 'Ann', 'Ben', 'Ann']);
    expect(by(levels)).toEqual([0, 3, 0, 6, 0]);
  });

  it('leaves something thrown in quieter than the rest, and lowers what is shouted', () => {
    expect(by(found([[LONG, -19], ['Yes.', -28], [LONG, -19], ['What?', -9], [LONG, -19]]))).toEqual([0, 3, 0, -10, 0]);
  });

  it('turns nothing up so far that the room is heard, or down to nothing', () => {
    expect(by(found([[LONG, -19], [LONG, -40], [LONG, -19], [LONG, 0], [LONG, -19]]))).toEqual([0, 10, 0, -15, 0]);
  });

  it('changes the level in the pause between two lines, away from the words', () => {
    const [a, b] = found([[LONG, -19, 0.6], [LONG, -13, 0.6], [LONG, -19, 0.6]]) as [SpokenLevel, SpokenLevel];
    // The last word of the first line ends at 4.07, and the next one begins at 4.7.
    expect(a.to).toBeCloseTo(4.12, 2);
    expect(b.from).toBeCloseTo(4.65, 2);
  });

  it('or in the quietest moment when there is no pause', () => {
    const { words, power } = recording([[LONG, -19, 0], [LONG, -13, 0], [LONG, -19, 0]]);
    // The transcript is off by some hundredths, as they are.
    const [a, b] = findLevels(words.map((w) => ({ ...w, start: w.start + 0.04, end: w.end + 0.04 })), power, STEP) as [SpokenLevel, SpokenLevel];
    const next = words[12]!.start;
    expect(a.to).toBeGreaterThan(next - 0.06);
    expect(b.from).toBeLessThan(next + 0.04);
    expect(b.from - a.to).toBeCloseTo(0.05, 2);
  });

  it('takes two people who speak at the same time as one', () => {
    const { words, power } = recording([[LONG, -19], [LONG, -13], [LONG, -19]]);
    const over: TranscriptWord[] = words.slice(15, 18).map((w) => ({ ...w, speaker: 'Ben', text: 'yeah' }));
    const levels = findLevels([...words, ...over], power, STEP);
    expect(by(levels)).toEqual([0, -6, 0]);
    expect(levels.every((l, i) => l.to > l.from && (!i || l.from > levels[i - 1]!.to))).toBe(true);
  });

  it('keeps up with hours of talk', () => {
    const lines = Array.from({ length: 3000 }, (_, i): Said => [`Line number ${i} of many.`, -19 + 4 * Math.sin(i * 1.7)]);
    const { words, power } = recording(lines);
    const began = Date.now();
    const levels = findLevels(words, power, STEP);
    expect(Date.now() - began).toBeLessThan(4000);
    expect(levels.length).toBeGreaterThan(1000);
    expect(levels.every((l, i) => l.to > l.from && (!i || l.from > levels[i - 1]!.to))).toBe(true);
  });
});

describe('how loud a recording is once its passages are even', () => {
  it('is what its usual passages measure, however loud the others are', () => {
    // Four seconds at -10 and six at -20 measure -13.4 together.
    const levels: SpokenLevel[] = [{ from: 0, to: 6, by: 0 }, { from: 6, to: 10, by: -10 }];
    const whole = 10 * Math.log10(0.6 * 0.01 + 0.4 * 0.1);
    expect(evenedLoudness(whole, levels)).toBeCloseTo(-20, 5);
    expect(evenedLoudness(-18, [])).toBe(-18);
    const talk = makeAsset({ id: 'talk', kind: 'audio', name: 'talk', duration: 10, hasAudio: true, loudness: whole, levels });
    const clip = (even?: boolean) => ({ assetId: 'talk', audio: { ...defaultClipAudio(), ...(even && { even }) } });
    expect([clip(true), clip()].map((c) => playedLoudness({ talk }, c))).toEqual([expect.closeTo(-20, 5), whole]);
    expect(playedLoudness({ talk: { ...talk, loudness: undefined } }, clip(true))).toBeUndefined();
    expect(playedLoudness({}, clip())).toBeUndefined();
  });
});

describe('evenBy', () => {
  const levels: SpokenLevel[] = [{ from: 1, to: 2, by: 0 }, { from: 2.2, to: 4, by: -5 }, { from: 4.05, to: 9, by: 3 }];

  it('is what the passage needs, and goes straight from one to the next', () => {
    expect([0, 1.5, 2, 2.1, 2.2, 3, 4, 8, 20].map((s) => evenBy(levels, s))).toEqual([0, 0, 0, -2.5, -5, -5, -5, 3, 3].map((v) => expect.closeTo(v, 5)));
    expect(evenBy([], 3)).toBe(0);
  });
});

describe('spokenLevels', () => {
  const made = (id: string, capability: string, params: Record<string, unknown> = {}, more: Partial<GenerationInfo> = {}) =>
    makeAsset({ id, kind: 'video', name: id, duration: 10, hasAudio: true, ai: { provider: 'x', model: 'x/one', capability, params, sourceAssetIds: ['talk'], ...more } });
  const talk = makeAsset({ id: 'talk', kind: 'video', name: 'talk', duration: 60, hasAudio: true, levels: [{ from: 1, to: 5, by: 0 }, { from: 5.1, to: 9, by: -4 }] });

  it('a sharper version sounds like the recording it was made from, also when it is only a part of it', () => {
    const assets = { talk, whole: made('whole', 'upscale-video'), part: made('part', 'upscale-video', { from: 4 }) };
    expect(spokenLevels(assets, assets.whole)).toBe(talk.levels);
    expect(spokenLevels(assets, assets.part)).toEqual([{ from: -3, to: 1, by: 0 }, { from: 1.0999999999999996, to: 5, by: -4 }]);
    // The same list each time, so that nothing takes it for a change.
    expect(spokenLevels(assets, assets.part)).toBe(spokenLevels(assets, assets.part));
    expect(heardFrom(assets, assets.part)).toEqual({ recording: talk, from: 4 });
  });

  it('a cleaned voice is another sound, and nobody has listened to it yet', () => {
    const assets = { talk, clean: made('clean', 'clean-voice') };
    expect(spokenLevels(assets, assets.clean)).toBeUndefined();
  });

  it('is not caught in a circle', () => {
    const [a, b] = [made('a', 'upscale-video', {}, { sourceAssetIds: ['b'] }), made('b', 'upscale-video', {}, { sourceAssetIds: ['a'] })];
    expect(spokenLevels({ a, b }, a)).toBeUndefined();
  });
});
