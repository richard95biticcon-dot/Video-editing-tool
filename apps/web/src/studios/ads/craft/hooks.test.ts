import { emptyProduct, type Product } from '@cutroom/core';
import { HOOKS } from '@cutroom/core/marketing';
import { describe, expect, it } from 'vitest';
import { factsOf } from './facts';
import { fillLine, readyLines, suggestTest, trims, varyFromLibrary, writeHooks } from './hooks';
import { BEHIND, isOffered, patternOf, PATTERNS, suits } from './patterns';
import { packNote, PARTS, scoreHook, scoreOf, unpackNote, type HookText, type ScoreContext } from './score';
import { BROKEN, LITTLE, MUCH, SHOPS } from './testing';
import { countWords } from './wording';

const { pan } = MUCH;
const context = (product: Product = pan, awareness: ScoreContext['awareness'] = 'solution'): ScoreContext => ({ facts: factsOf(product), awareness, platforms: ['meta', 'tiktok'] });
const hook = (verbal: string, over: Partial<HookText> = {}): HookText => ({ patternId: null, verbal, onScreen: '', visual: '', ...over });

describe('what is offered', () => {
  it.each(SHOPS)('is a whole sentence that needs nobody to have lived it: %s', (_, product) => {
    const lines = readyLines(context(product));
    for (const { verbal, onScreen, visual, condition, pattern } of lines) {
      expect(verbal, pattern.id).not.toMatch(BROKEN);
      expect(`${onScreen} ${visual}`, pattern.id).not.toMatch(/\{\w+\}|\[|undefined|null|\s[.,?!]/);
      expect(condition?.by ?? 'shot', verbal).toBe('shot');
    }
    expect(new Set(lines.map((l) => l.verbal)).size).toBe(lines.length);
  });
  it('is a handful for a name, and many times as much with everything typed in', () => {
    for (const [id, product] of SHOPS) {
      const { length } = readyLines(context(product));
      if (id.endsWith('little')) expect([length >= 4, length <= 12], id).toEqual([true, true]);
      else expect(length, id).toBeGreaterThan(20);
    }
  });
  it('talks about what the owner typed: the scent, the hands, the hours, the present, the price for three', () => {
    const said = readyLines(context(MUCH.candle)).map((l) => `${l.verbal} ${l.onScreen}`).join('\n');
    for (const typed of ['Fig leaf first. Then cedar.', 'Somebody in Leeds poured this by hand.', '56p an hour', 'a Christmas present', 'Three for £72', '18 December']) expect(said).toContain(typed);
  });
  it('names no price, no people and no scent that nobody typed', () => {
    const said = readyLines(context({ ...LITTLE.candle, price: '' })).map((l) => `${l.verbal} ${l.onScreen}`).join('\n');
    expect(said).not.toMatch(/£|\d|fig leaf|present|review/i);
  });
});

describe('the whole library', () => {
  it('leaves no slot open, whoever takes a line out of it', () => {
    for (const { facts } of [context(), context(LITTLE.pan)]) {
      for (const pattern of PATTERNS) {
        pattern.verbal.forEach((_, i) => {
          const line = fillLine(pattern, i, facts);
          if (line) expect(`${line.verbal} ${line.onScreen} ${line.visual}`, pattern.id).not.toMatch(/\{\w+\}|undefined|null|\s[.,?!]|\bthe the\b|\ba the\b/);
        });
      }
    }
  });
  it('knows what stands behind every line', () => {
    for (const p of PATTERNS) {
      expect(BEHIND[p.id]?.[0], p.id).toHaveLength(p.verbal.length);
      if (/[spb]/.test(BEHIND[p.id]![0])) expect(BEHIND[p.id]![1], p.id).toBeTruthy();
    }
    expect(Object.keys(BEHIND).filter((id) => !patternOf(id))).toEqual([]);
    expect(PATTERNS.length).toBeGreaterThan(HOOKS.filter((h) => h.modes.includes('ad')).length);
  });
  it('shows a computer pattern for software only', () => {
    expect([factsOf(pan), factsOf(MUCH.app)].map(({ kind }) => suits('watch-my-cursor', kind))).toEqual([false, true]);
  });
});

describe('writing for an angle', () => {
  const angle = { patternId: 'us-vs-them', awareness: 'solution' as const };
  it('opens in different ways before it repeats one', () => {
    const lines = writeHooks(context(), angle, { count: 8, families: ['comparison'] });
    expect(lines).toHaveLength(8);
    expect(new Set(lines.map((l) => l.pattern.family)).size).toBeGreaterThanOrEqual(5);
    expect(new Set(lines.map((l) => l.pattern.id)).size).toBeGreaterThanOrEqual(7);
  });
  it('argues it: a present for the gift, what is in it for the ingredients', () => {
    const [first, second] = writeHooks(context(MUCH.candle, 'problem'), { patternId: 'gift-worthy', awareness: 'problem' }, { count: 8 });
    expect([first!.verbal, second!.verbal].join(' ')).toMatch(/Christmas present.*Christmas present/);
    expect(writeHooks(context(MUCH.dogFood, 'problem'), { patternId: 'ingredient-truth', awareness: 'problem' }, { count: 3 }).map((l) => l.verbal)).toContain("What's in it? 60% chicken.");
  });
  it('stops when there is nothing left to say about it', () => {
    const lines = writeHooks(context(LITTLE.candle, 'problem'), { patternId: 'gift-worthy', awareness: 'problem' }, { count: 30 });
    expect(lines.length).toBeLessThan(readyLines(context(LITTLE.candle)).length + 1);
    expect(lines.length).toBeGreaterThan(2);
  });
  it('does not write what is there already', () => {
    const first = writeHooks(context(), angle, { count: 6 });
    const more = writeHooks(context(), angle, { count: 6, existing: first.map((l) => l.verbal) });
    expect(more.filter((l) => first.some((f) => f.verbal === l.verbal))).toEqual([]);
  });
  it('leaves out what a camera would have to show, when there is none', () => {
    expect(writeHooks(context(), angle, { count: 30, free: true }).filter((l) => l.condition)).toEqual([]);
  });
});

describe('scoring', () => {
  const total = (h: HookText, c = context()) => scoreHook(h, c).total;
  it('puts a real hook far above an advert', () => {
    const real = hook('Your nonstick pan has about two years left.', { onScreen: 'eggs sticking = the countdown', visual: 'A scratched pan held up to a kitchen window, coating flaking onto a white plate' });
    const advert = hook('Introducing the best premium pan for amazing cooking!', { onScreen: 'Introducing the best premium pan', visual: 'Logo on white background' });
    expect(total(real)).toBeGreaterThan(70);
    expect(total(advert)).toBeLessThan(40);
  });
  it('adds up its parts and says what to change', () => {
    const score = scoreHook(hook('Are you tired of eggs sticking to the pan?'), context());
    expect(score.parts.map((p) => p.id)).toEqual(PARTS.map((p) => p.id));
    expect(score.total).toBe(score.parts.reduce((n, p) => n + p.points, 0));
    expect(PARTS.reduce((n, p) => n + p.max, 0)).toBe(100);
    expect(score.reason).toMatch(/^[A-Z].*\.$/);
    expect(score.fix).toBeTruthy();
  });
  it('takes points for saying the same thing twice', () => {
    const line = 'Your nonstick pan has about two years left.';
    expect(total(hook(line, { onScreen: 'two years left for your nonstick pan' }))).toBeLessThan(total(hook(line, { onScreen: 'eggs know first' })));
  });
  it('does not like a price in front of people who feel no need yet', () => {
    const line = hook('$79 for one pan. Guess why.');
    expect(total(line, context(pan, 'most'))).toBeGreaterThan(total(line, context(pan, 'unaware')));
  });
  it('scores an empty hook as empty', () => {
    expect(total(hook(''))).toBeLessThan(25);
  });
  it('shows what Claude thought until the words change', () => {
    const judged = { ...hook('Your nonstick pan has two years left.'), score: 88, scoreNote: packNote('Reads like a dare.', [31, 18, 12, 9, 11, 7]) };
    expect(scoreOf(judged, context())).toMatchObject({ total: 88, reason: 'Reads like a dare.', by: 'claude' });
    expect(scoreOf(judged, context()).parts[0]!.points).toBe(31);
    expect(scoreOf({ ...judged, score: null, scoreNote: '' }, context()).by).toBe('app');
    expect(unpackNote('No numbers here.')).toEqual({ reason: 'No numbers here.', points: null });
  });
});

describe('picking and varying', () => {
  it('picks the strongest of each kind for the test', () => {
    const lines = writeHooks(context(), null, { count: 12 }).map((l, i) => ({ id: `h${i}`, patternId: l.patternId, verbal: l.verbal, picked: false, score: l.score.total }));
    const picked = suggestTest(lines, (l) => l.score);
    expect(picked).toHaveLength(5);
    expect(new Set(picked.map((id) => patternOf(lines.find((l) => l.id === id)!.patternId)!.family)).size).toBe(5);
  });
  it('leaves weak hooks out of the test, unless there is nothing better', () => {
    const hook = (id: string) => ({ id, patternId: null, verbal: 'Look at this pan.', picked: false });
    const points: Record<string, number> = { a: 80, b: 28, c: 61 };
    expect(suggestTest(['a', 'b', 'c'].map(hook), (h) => points[h.id]!)).toEqual(['a', 'c']);
    expect(suggestTest([hook('b')], (h) => points[h.id]!)).toEqual(['b']);
  });
  it('takes a line apart to make it shorter', () => {
    expect(new Set(trims('Okay, so I bought both. And one of them went back.'))).toEqual(new Set(['So I bought both. And one of them went back.', 'So I bought both.', 'And one of them went back.']));
    for (const t of trims('Honestly, I nearly sent it back, because it looked too plain.')) expect(countWords(t)).toBeLessThan(11);
  });
  it('goes in the direction that was asked for', () => {
    const [first] = writeHooks(context(), null, { count: 1 });
    const words = (list: { verbal: string }[]) => list.map((l) => countWords(l.verbal));
    const now = countWords(first!.verbal);
    expect(Math.max(...words(varyFromLibrary(first!, 'shorter', context(), null)))).toBeLessThan(Math.max(now, 10));
    for (const cold of varyFromLibrary(first!, 'colder', context(), null)) expect(cold.verbal).not.toMatch(/Halden|\$/);
    for (const direction of ['like', 'sharper', 'colder', 'warmer', 'shorter'] as const) {
      const found = varyFromLibrary(first!, direction, context(), null);
      expect(found.length, direction).toBeGreaterThan(1);
      expect(found.map((f) => f.verbal)).not.toContain(first!.verbal);
    }
  });
  it('takes a line from the big library further along its own pattern only', () => {
    const chosen = fillLine(patternOf('sent-it-back')!, 0, factsOf(pan))!;
    const found = varyFromLibrary(chosen, 'like', context(), null).map((l) => l.patternId!);
    expect(found).toContain('sent-it-back');
    expect(found.filter((id) => id !== 'sent-it-back').every(isOffered)).toBe(true);
  });
});
