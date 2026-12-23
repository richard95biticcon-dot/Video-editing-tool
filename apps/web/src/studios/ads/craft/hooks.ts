/** Hooks without AI: lines filled with this product's facts, sorted by how well they would do. */
import type { AdAngle } from '@cutroom/core';
import type { Awareness, HookFamily, HookPattern } from '@cutroom/core/marketing';
import { labelFor, sayFor, slotsOf, type Facts } from './facts';
import { conditionOf, HARMLESS, isOffered, patternOf, PATTERNS, SOME_TIME, suits, type Condition } from './patterns';
import { scoreHook, type HookScore, type ScoreContext } from './score';
import { countWords, overlap, sameLine, upper } from './wording';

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

/** Nice to know at the end of an ad, and no reason to stop for one. */
const ONLY_DELIVERY = /^(?:free )?(?:uk |us |eu |next.day |fast )?(?:delivery|shipping|postage|gift wrapping)\b/i;

export function valuesFor(pattern: HookPattern, line: number, facts: Facts): Values {
  const harmless = HARMLESS[`${pattern.id}/${line}`] ?? {};
  const one = (value: string | null | undefined) => (value ? [value.replace(/[.\s]+$/, '')] : []);
  // A name in the middle of a sentence only works for short ones.
  const quotes = facts.quotes.filter((q) => countWords(q.text) <= 16);
  return {
    ...facts.known, ...facts.slots,
    quote: quotes.map((q) => q.text), author: quotes.map((q) => q.author ?? 'a customer'),
    language: facts.language.filter((l) => countWords(l) <= 14), badge: facts.badges.flatMap((b) => one(b.text)).filter((b) => countWords(b) <= 9), offer: ONLY_DELIVERY.test(facts.offer) ? [] : one(facts.offer),
    number: pattern.id === 'number-first' && line === 0 ? one(facts.reviews) : one(harmless.number),
    time: pattern.id === 'one-take-timer' ? one(facts.quick) : [harmless.time ?? SOME_TIME],
  };
}

/** Text for the screen when the pattern's own cannot be filled. It has to add something, so it says what the voice did not. */
function otherText(verbal: string, { slots, known, rating, guarantee }: Facts): string {
  const options = [known.senserun?.[0], slots.pain[0], rating && known.crowd?.[0] ? `${rating} out of 5, ${known.crowd[0]}` : null, slots.price[0], known.unitprice?.[0], guarantee?.text];
  return options.find((text): text is string => !!text && countWords(text) <= 9 && overlap(text, verbal) < 0.5) ?? '';
}

const showProduct = (visual: string, facts: Facts): string => (facts.slots.product.length ? visual.replace(/\bthe product\b/gi, (_, at: number) => (at === 0 ? upper(facts.product) : facts.product)) : visual);

/** One line of a pattern with the facts in it, or null when a fact it needs is not known. `turn` picks among several facts of a kind. */
export function fillLine(pattern: HookPattern, line: number, facts: Facts, turn = 0): HookDraft | null {
  const values = valuesFor(pattern, line, facts);
  const verbal = sayFor(pattern.verbal[line]!, values, facts, turn);
  if (verbal === null) return null;
  const onScreen = labelFor(pattern.onScreen[line] ?? '', values, facts, turn) ?? otherText(verbal, facts);
  const visual = sayFor(pattern.visual[(line + turn) % pattern.visual.length] ?? '', { ...values, product: [facts.product] }, facts, turn) ?? '';
  return { patternId: pattern.id, verbal, onScreen, visual: showProduct(visual, facts), shotId: pattern.shot };
}

/** Of a line about something there are several of, at most this many. */
const OF_ONE_LINE = 3;

/** Lines of the library that can be said about this product today, one for each fact they could be about. */
function linesOf({ facts, ...context }: ScoreContext, wanted: (patternId: string) => boolean): LibraryLine[] {
  return PATTERNS.filter((p) => wanted(p.id) && suits(p.id, facts.kind)).flatMap((pattern) => pattern.verbal.flatMap((template, line): LibraryLine[] => {
    const values = valuesFor(pattern, line, facts);
    const turns = Math.min(OF_ONE_LINE, Math.max(1, ...slotsOf(template).map((slot) => values[slot]?.length ?? 0)));
    return Array.from({ length: turns }, (_, turn) => fillLine(pattern, line, facts, turn)).flatMap((draft) => (draft ? [{ ...draft, pattern, line, condition: conditionOf(pattern.id, line, facts), score: scoreHook(draft, { facts, ...context }) }] : []));
  }));
}

/** What can be said without adding anything to what was typed. Only these are offered unasked. */
export const readyLines = (context: ScoreContext): LibraryLine[] => linesOf(context, isOffered);

type AngleLike = Pick<AdAngle, 'patternId' | 'awareness'>;

/** The facts an angle turns on. A line that uses one of them argues the angle; the others only get attention. */
const TURNS_ON: Record<string, string> = {
  'up-close': 'senses sense', 'us-vs-them': 'competitor rivals difference', 'cost-math': 'unitprice sum lasting', 'new-mechanism': 'claim happens contents difference ingredient', 'ingredient-truth': 'contents without inside ingredient', 'time-back': 'pain painsaid painasked claim',
  'failed-alternatives': 'competitor rivals pain painsaid painasked', 'social-proof-scale': 'quote crowd stat number', 'expert-pick': 'badge', 'founder-mission': 'made madeby place', 'hidden-cost': 'pain painsaid painasked competitor unitprice', 'identity-fit': 'audience language',
  'first-use-moment': 'senses claim happens quote', 'myth-bust': 'doubt pain', 'ritual-upgrade': 'senses opening quote', 'gift-worthy': 'agift occasion orderby share', 'safe-to-try': 'terms doubt', newness: 'offer', 'real-scarcity': 'offer orderby', 'same-spec-less-money': 'price contents inside competitor',
  'unnamed-problem': 'pain painsaid painasked language', 'season-moment': 'occasion orderby agift offer', 'craft-and-care': 'made madeby place maderun mademore', 'easy-switch': 'rivals happens claim competitor', 'doubter-convinced': 'doubt objection quote',
};

/** Whether a line says something about the angle, and not only about the product. */
function argues({ pattern, line }: LibraryLine, angle: AngleLike): boolean {
  const slots = slotsOf(pattern.verbal[line]!);
  return !!TURNS_ON[angle.patternId]?.split(' ').some((slot) => slots.includes(slot));
}

function relevance(line: LibraryLine, angle: AngleLike | null, families: readonly HookFamily[]): number {
  const { pattern, condition, score } = line;
  return score.total * 0.6
    + (angle && pattern.angles.includes(angle.patternId) ? 14 : 0) + (families.includes(pattern.family) ? 7 : 0) + (angle && argues(line, angle) ? 14 : 0)
    - (angle && !pattern.awareness.includes(angle.awareness) ? 18 : 0) - (condition ? { shot: 3, person: 9, business: 14 }[condition.by] : 0);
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

/** Hooks that only get attention fill up to this many. Beyond that they are more of the same, and an angle with little to say is better left with a few. */
const ENOUGH = 4;

/** The best lines for an angle. A test teaches more when the openings work in different ways, so what is there already counts against its own kind. */
export function writeHooks(context: ScoreContext, angle: AngleLike | null, { count, families = [], existing = [], free = false }: WriteOptions): LibraryLine[] {
  const taken = new Set(existing.map(sameLine));
  const all = readyLines(context).filter((l) => !taken.has(sameLine(l.verbal)) && !(free && l.condition))
    .map((line) => ({ line, worth: relevance(line, angle, families), about: !angle || line.pattern.angles.includes(angle.patternId) || argues(line, angle) }));
  const chosen: LibraryLine[] = [];
  const repeats = (line: LibraryLine): number => chosen.reduce((sum, c) => sum + (c.pattern === line.pattern ? 24 : 0) + (c.pattern.family === line.pattern.family ? 12 : 0) + (overlap(line.verbal, c.verbal) > 0.6 ? 14 : 0), 0);
  while (chosen.length < count) {
    const open = all.filter(({ line, about }) => !chosen.includes(line) && (about || chosen.length < ENOUGH)).map(({ line, worth }) => ({ line, worth: worth - repeats(line) }));
    if (!open.length) break;
    chosen.push(open.reduce((best, next) => (next.worth > best.worth ? next : best)).line);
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
  // Somebody who took a line out of the library wants to see its other lines too, with what has to be true for them.
  const lines = linesOf(context, (patternId) => isOffered(patternId) || patternId === hook.patternId).filter((l) => !taken.has(sameLine(l.verbal)));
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
