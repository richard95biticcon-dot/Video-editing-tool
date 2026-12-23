/** Hooks without AI: the library's lines, filled with this product's facts, sorted by how well they would do. */
import type { AdAngle } from '@cutroom/core';
import type { Awareness, HookFamily, HookPattern } from '@cutroom/core/marketing';
import { fill, missingSlots, type Facts } from './facts';
import { conditionOf, HARMLESS, patternOf, PATTERNS, SOME_TIME, suggestable, suits, type Condition } from './patterns';
import { scoreHook, type HookScore, type ScoreContext } from './score';
import { countWords, isPlural, sameLine, upper } from './wording';

export interface HookDraft {
  patternId: string | null;
  verbal: string;
  onScreen: string;
  visual: string;
  shotId: string | null;
}

export interface LibraryLine extends HookDraft {
  pattern: HookPattern;
  line: number;
  condition: Condition | null;
  score: HookScore;
}

type Values = Partial<Record<string, string[]>>;

export function valuesFor(pattern: HookPattern, line: number, facts: Facts): Values {
  const harmless = HARMLESS[`${pattern.id}/${line}`] ?? {};
  const one = (value: string | null | undefined) => (value ? [value.replace(/[.\s]+$/, '')] : []);
  return {
    ...facts.slots,
    // A name in the middle of a sentence only works for short ones.
    quote: facts.quotes.map((q) => q.text).filter((q) => countWords(q) <= 16),
    language: facts.language.filter((l) => countWords(l) <= 14),
    guarantee: one(facts.guarantee?.text), offer: one(facts.offer), benefit: facts.benefits.filter((b) => countWords(b) <= 9),
    rating: one(facts.rating), reviews: one(facts.reviews),
    number: pattern.id === 'number-first' && line === 0 ? one(facts.reviews) : one(harmless.number),
    time: pattern.id === 'one-take-timer' ? one(facts.quick) : [harmless.time ?? SOME_TIME],
  };
}

/** The library is written for one of a thing. Pants, scissors and headphones need the verb changed with them. */
const agree = (template: string, values: Values): string => (isPlural(values.competitor?.[0] ?? '') ? template.replace(/\{competitor\} is\b/g, '{competitor} are').replace(/\{competitor\} gets\b/g, '{competitor} get').replace(/that's \{competitor\}/g, 'those are {competitor}') : template);

/** Text for the screen when the pattern's own cannot be filled. It has to add something, so it says what the voice did not. */
function otherText(verbal: string, facts: Facts): string {
  const options = [facts.slots.pain[0], facts.rating && facts.reviews ? `${facts.rating} out of 5, ${facts.reviews} reviews` : null, facts.slots.price[0], facts.guarantee && countWords(facts.guarantee.text) <= 7 ? facts.guarantee.text : null];
  return options.find((text): text is string => !!text && !verbal.toLowerCase().includes(text.toLowerCase())) ?? '';
}

const showProduct = (visual: string, facts: Facts): string => (facts.slots.product.length ? visual.replace(/\bthe product\b/gi, (_, at: number) => (at === 0 ? upper(facts.product) : facts.product)) : visual);

/** One line of a pattern with the facts in it, or null when a fact it needs is not known. */
export function fillLine(pattern: HookPattern, line: number, facts: Facts, turn = 0): HookDraft | null {
  const values = valuesFor(pattern, line, facts);
  const verbal = fill(agree(pattern.verbal[line]!, values), values, turn);
  if (verbal === null) return null;
  const onScreen = fill(pattern.onScreen[line] ?? '', values, turn) ?? otherText(verbal, facts);
  const visual = fill(pattern.visual[(line + turn) % pattern.visual.length] ?? '', { ...values, product: [facts.product] }, turn) ?? '';
  return { patternId: pattern.id, verbal, onScreen, visual: showProduct(visual, facts), shotId: pattern.shot };
}

/** Every line that can be said about this product today. */
export function libraryLines(context: ScoreContext, patterns: HookPattern[] = PATTERNS): LibraryLine[] {
  const { facts } = context;
  return patterns.filter((p) => suits(p.id, facts.kind)).flatMap((pattern, n) => pattern.verbal.flatMap((_, line): LibraryLine[] => {
    if (!suggestable(pattern.id, line, facts)) return [];
    const draft = fillLine(pattern, line, facts, n + line);
    return draft ? [{ ...draft, pattern, line, condition: conditionOf(pattern.id, line, facts), score: scoreHook(draft, context) }] : [];
  }));
}

/** How many more lines each missing fact would open up, most first. */
export function unlocks(facts: Facts): { slot: string; lines: number }[] {
  const counts = new Map<string, number>();
  for (const pattern of PATTERNS) {
    if (!suits(pattern.id, facts.kind)) continue;
    pattern.verbal.forEach((template, line) => {
      if (!suggestable(pattern.id, line, facts)) return;
      const missing = missingSlots(template, valuesFor(pattern, line, facts));
      if (missing.length === 1) counts.set(missing[0]!, (counts.get(missing[0]!) ?? 0) + 1);
    });
  }
  return [...counts].map(([slot, lines]) => ({ slot, lines })).sort((a, b) => b.lines - a.lines);
}

type AngleLike = Pick<AdAngle, 'patternId' | 'awareness'>;

/** The facts an angle turns on. A line that uses one of them argues the angle; the others only get attention. */
const TURNS_ON: Record<string, string[]> = {
  'us-vs-them': ['competitor'], 'cost-math': ['price', 'competitor'], 'new-mechanism': ['benefit', 'ingredient'], 'ingredient-truth': ['ingredient'], 'time-back': ['pain', 'time'], 'failed-alternatives': ['competitor', 'pain'],
  'social-proof-scale': ['quote', 'reviews', 'number'], 'expert-pick': ['competitor'], 'founder-mission': ['pain'], 'hidden-cost': ['pain', 'competitor'], 'identity-fit': ['audience', 'language'], 'first-use-moment': ['outcome', 'benefit', 'quote'],
  'myth-bust': ['pain', 'competitor'], 'ritual-upgrade': ['quote'], 'gift-worthy': ['price', 'quote'], 'safe-to-try': ['guarantee', 'objection'], newness: ['offer'], 'real-scarcity': ['offer'], 'same-spec-less-money': ['price', 'competitor', 'ingredient'],
  'unnamed-problem': ['pain', 'language'], 'season-moment': ['offer', 'pain'], 'craft-and-care': ['benefit', 'ingredient'], 'easy-switch': ['competitor'], 'doubter-convinced': ['objection', 'quote'],
};

function relevance({ pattern, line, condition, score }: LibraryLine, angle: AngleLike | null, families: readonly HookFamily[]): number {
  const about = angle ? (TURNS_ON[angle.patternId] ?? []) : [];
  const used = (template: string | undefined) => about.some((slot) => template?.includes(`{${slot}}`));
  return score.total * 0.6
    + (angle && pattern.angles.includes(angle.patternId) ? 14 : 0) + (families.includes(pattern.family) ? 7 : 0)
    + (used(pattern.verbal[line]) ? 12 : used(pattern.onScreen[line]) ? 4 : 0)
    - (condition ? { shot: 3, person: 9, business: 14 }[condition.by] : 0);
}

export interface WriteOptions {
  count: number;
  /** Families this angle opens best with. */
  families?: readonly HookFamily[];
  /** Lines that exist already. */
  existing?: readonly string[];
  /** Only lines that anybody can say over any picture. */
  free?: boolean;
}

/** The best lines for an angle, spread over as many families as possible: a test teaches more when the openings work in different ways. */
export function writeHooks(context: ScoreContext, angle: AngleLike | null, { count, families = [], existing = [], free = false }: WriteOptions): LibraryLine[] {
  const taken = new Set(existing.map(sameLine));
  const fits = (l: LibraryLine) => Number(!angle || l.pattern.awareness.includes(angle.awareness));
  const all = libraryLines(context).filter((l) => !taken.has(sameLine(l.verbal)) && !(free && l.condition)).map((line) => ({ line, worth: relevance(line, angle, families) })).sort((a, b) => b.worth - a.worth);
  // Lines for people at another stage only fill up what is left over.
  const suited = all.filter(({ line }) => fits(line));
  const ranked = suited.length >= count ? suited : all.sort((a, b) => fits(b.line) - fits(a.line));
  const chosen: LibraryLine[] = [];
  const used = { family: new Map<string, number>(), pattern: new Set<string>(), hard: 0 };
  // Each round allows one more hook per family, so breadth comes before depth.
  for (let round = 1; chosen.length < count && round <= 6; round++) {
    for (const { line } of ranked) {
      if (chosen.length >= count) break;
      const { pattern, condition } = line;
      const hard = condition !== null && condition.by !== 'shot';
      if (chosen.includes(line) || (used.family.get(pattern.family) ?? 0) >= round || (round < 4 && used.pattern.has(pattern.id)) || (hard && round < 5 && used.hard >= count / 4)) continue;
      chosen.push(line);
      used.family.set(pattern.family, (used.family.get(pattern.family) ?? 0) + 1);
      used.pattern.add(pattern.id);
      if (hard) used.hard++;
    }
  }
  return chosen;
}

export interface Pickable {
  id: string;
  patternId: string | null;
  verbal: string;
  picked: boolean;
}

/** Below this a hook costs a place in the test and teaches nothing. */
const WORTH_TESTING = 50;

/** Which hooks to test first: the strongest from different families. `effort` is what is taken off for the trouble of making one. Own lines without a pattern each count as their own kind. */
export function suggestTest<T extends Pickable>(hooks: readonly T[], score: (hook: T) => number, effort: (hook: T) => number = () => 0, size = 5): string[] {
  const worth = new Map(hooks.map((h) => [h, score(h) - effort(h)]));
  const all = [...hooks].filter((h) => h.verbal.trim()).sort((a, b) => worth.get(b)! - worth.get(a)!);
  const good = all.filter((h) => score(h) >= WORTH_TESTING);
  const ranked = good.length ? good : all;
  const families = new Set<string>();
  const first = ranked.filter((h) => {
    const family = patternOf(h.patternId)?.family ?? h.id;
    return !families.has(family) && families.add(family);
  });
  return [...first, ...ranked.filter((h) => !first.includes(h))].slice(0, size).map((h) => h.id);
}

// ---------------------------------------------------------------------------------------------------------------------
// Variations

export type Direction = 'like' | 'sharper' | 'colder' | 'warmer' | 'shorter';

const LEAD_IN = /^(?:okay|ok|so|honestly|look|listen|well|alright|anyway|i mean|be honest|you know what)[,.]?\s+/i;

/** The same line with something taken out: a run-up, a second sentence, a trailing clause. */
export function trims(verbal: string): string[] {
  const line = verbal.trim();
  const bare = line.replace(LEAD_IN, '');
  const sentences = bare.match(/[^.?!]+[.?!]+["”]?/g)?.map((s) => s.trim()) ?? [bare];
  const clause = bare.replace(/,\s(?:and|because|so|but|which|since)\s.+?([.?!]["”]?)$/i, '$1');
  const found = [bare, clause, ...(sentences.length > 1 ? [sentences[0]!, sentences.slice(-1)[0]!, sentences.slice(0, -1).join(' ')] : [])].map((s) => upper(s.trim()));
  return [...new Set(found)].filter((s) => countWords(s) >= 3 && countWords(s) < countWords(line)).sort((a, b) => countWords(b) - countWords(a));
}

const COLD_STAGES: readonly Awareness[] = ['unaware', 'problem'];
const WARM_STAGES: readonly Awareness[] = ['product', 'most'];
const SHARP: readonly HookFamily[] = ['negative', 'contrarian', 'curiosity', 'question', 'proof', 'comparison'];

/** Up to `count` ways to take a hook further in one direction, from the library and from the line itself. */
export function varyFromLibrary(hook: HookDraft, direction: Direction, context: ScoreContext, angle: AngleLike | null, existing: readonly string[] = [], count = 5): HookDraft[] {
  const family = patternOf(hook.patternId)?.family;
  const taken = new Set([hook.verbal, ...existing].map(sameLine));
  const { facts } = context;
  const lines = libraryLines(context).filter((l) => !taken.has(sameLine(l.verbal)));
  const near = (l: LibraryLine) => (l.pattern.id === hook.patternId ? 40 : 0) + (l.pattern.family === family ? 25 : 0) + (angle && l.pattern.angles.includes(angle.patternId) ? 12 : 0) + relevance(l, null, []) * 0.5;
  const best = (list: LibraryLine[], worth: (l: LibraryLine) => number) => list.map((l) => ({ l, w: worth(l) })).sort((a, b) => b.w - a.w).map(({ l }) => l);
  const stop = (l: { score: HookScore }) => l.score.parts[0]!.points;
  const names = ({ verbal, onScreen }: LibraryLine) => (facts.product !== 'it' && `${verbal} ${onScreen}`.toLowerCase().includes(facts.product.toLowerCase())) || /[$€£]\s?\d/.test(`${verbal} ${onScreen}`);

  const own = direction === 'shorter' ? trims(hook.verbal).map((verbal) => ({ ...hook, verbal })) : [];
  const found = ((): LibraryLine[] => {
    switch (direction) {
      case 'like': return best(lines, near);
      case 'sharper': {
        const now = stop({ score: scoreHook(hook, context) });
        return best(lines.filter((l) => SHARP.includes(l.pattern.family) && stop(l) >= Math.min(24, now)), (l) => stop(l) * 3 + near(l));
      }
      case 'colder': return best(lines.filter((l) => l.pattern.awareness.some((a) => COLD_STAGES.includes(a)) && !names(l)), (l) => near(l) + (l.pattern.awareness.includes('unaware') ? 15 : 0));
      case 'warmer': return best(lines.filter((l) => l.pattern.awareness.some((a) => WARM_STAGES.includes(a))), (l) => near(l) + (names(l) ? 15 : 0));
      case 'shorter': return best(lines.filter((l) => countWords(l.verbal) <= Math.min(9, countWords(hook.verbal) - 1)), near);
    }
  })();
  // Not three times the same pattern, unless that is what was asked for.
  const perPattern = new Map<string, number>();
  const spread = found.filter((l) => {
    const n = perPattern.get(l.pattern.id) ?? 0;
    perPattern.set(l.pattern.id, n + 1);
    return n < (direction === 'like' ? 2 : 1);
  });
  return [...own, ...spread.map(({ patternId, verbal, onScreen, visual, shotId }) => ({ patternId, verbal, onScreen, visual, shotId }))].slice(0, count);
}
