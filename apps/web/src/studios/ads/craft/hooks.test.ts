import { emptyProduct, type Product } from '@cutroom/core';
import { HOOKS } from '@cutroom/core/marketing';
import { describe, expect, it } from 'vitest';
import { factsOf } from './facts';
import { libraryLines, suggestTest, trims, unlocks, varyFromLibrary, writeHooks } from './hooks';
import { BEHIND, patternOf, PATTERNS } from './patterns';
import { packNote, PARTS, scoreHook, scoreOf, unpackNote, type HookText, type ScoreContext } from './score';
import { countWords } from './wording';

const pan: Product = {
  ...emptyProduct(), name: 'Halden 26 cm carbon steel pan', price: '$79', offer: '20% off until Sunday', benefits: ['Half the weight of cast iron', 'Heats evenly'], features: ['1.4 kg', 'Made of carbon steel'], objections: ["It's just an expensive pan"], competitors: ['Nonstick pans'],
  proof: [{ id: 's', kind: 'stat', text: '4.8 out of 5 from 2,140 reviews', source: 'page' }, { id: 'q', kind: 'testimonial', text: 'My eggs slide right off after a week.', source: 'Review' }, { id: 'g', kind: 'guarantee', text: 'Free returns for 100 days', source: 'page' }],
  audiences: [{ id: 'a', name: 'Home cooks', pains: ['Eggs stick to the pan', 'replacing pans every year'], desires: ['Eggs slide right off'], language: ["I just want one pan that doesn't hate me."], awareness: 'solution' }],
};
const context = (product: Product = pan, awareness: ScoreContext['awareness'] = 'solution'): ScoreContext => ({ facts: factsOf(product), awareness, platforms: ['meta', 'tiktok'] });
const bare = context({ ...emptyProduct(), name: 'Halden 26 cm carbon steel pan' }, 'problem');
const hook = (verbal: string, over: Partial<HookText> = {}): HookText => ({ patternId: null, verbal, onScreen: '', visual: '', ...over });

describe('filling the library', () => {
  it('never leaves a slot open or a sentence broken', () => {
    for (const c of [context(), bare]) {
      for (const line of libraryLines(c)) {
        expect(`${line.verbal} ${line.onScreen} ${line.visual}`, line.pattern.id).not.toMatch(/\{\w+\}|undefined|null|\s[.,?!]|\bthe the\b|\ba the\b/);
        expect(line.verbal, line.pattern.id).toMatch(/^["“'A-Z$\d]/);
      }
    }
  });
  it('has enough to say with nothing but a name, and more with every fact', () => {
    expect(libraryLines(bare).length).toBeGreaterThan(60);
    expect(libraryLines(context()).length).toBeGreaterThan(libraryLines(bare).length + 40);
    const [best] = unlocks(bare.facts);
    expect(best!.lines).toBeGreaterThan(10);
  });
  it('knows what stands behind every line it uses', () => {
    for (const p of PATTERNS) {
      expect(BEHIND[p.id]?.[0], p.id).toHaveLength(p.verbal.length);
      if (/[spb]/.test(BEHIND[p.id]![0])) expect(BEHIND[p.id]![1], p.id).toBeTruthy();
    }
    expect(Object.keys(BEHIND).filter((id) => !patternOf(id))).toEqual([]);
    expect(PATTERNS.length).toBeGreaterThan(HOOKS.filter((h) => h.modes.includes('ad')).length);
  });
  it('shows a computer pattern for software only', () => {
    const ids = (c: ScoreContext) => new Set(libraryLines(c).map((l) => l.pattern.id));
    expect(ids(context()).has('watch-my-cursor')).toBe(false);
    expect(ids(context({ ...emptyProduct(), name: 'Tidyfox', category: 'Budgeting app' })).has('watch-my-cursor')).toBe(true);
  });
});

describe('writing for an angle', () => {
  const angle = { patternId: 'us-vs-them', awareness: 'solution' as const };
  it('opens in different ways before it repeats one', () => {
    const lines = writeHooks(context(), angle, { count: 8, families: ['comparison'] });
    expect(lines).toHaveLength(8);
    expect(new Set(lines.map((l) => l.pattern.family)).size).toBeGreaterThanOrEqual(6);
    expect(new Set(lines.map((l) => l.pattern.id)).size).toBe(8);
  });
  it('does not write what is there already', () => {
    const first = writeHooks(context(), angle, { count: 6 });
    const more = writeHooks(context(), angle, { count: 6, existing: first.map((l) => l.verbal) });
    expect(more.filter((l) => first.some((f) => f.verbal === l.verbal))).toEqual([]);
  });
  it('keeps lines somebody would have to have lived down to a few', () => {
    const lines = writeHooks(context(), angle, { count: 12 });
    expect(lines.filter((l) => l.condition && l.condition.by !== 'shot').length).toBeLessThanOrEqual(3);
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
});
