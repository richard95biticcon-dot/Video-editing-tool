/** Scripts without AI: a structure from the library, filled with lines that this product's facts can carry. */
import type { AdAngle, BeatSource, ScriptBeat } from '@cutroom/core';
import { beatsToTimeline, CLIP_CTAS, CTAS, getAngle, getShot, getStructure, ROLE_CRAFT, STRUCTURES, type AdStructure, type Awareness, type BeatRole, type TimedBeat } from '@cutroom/core/marketing';
import { plural } from '../../../lib/format';
import { fill, type Facts } from './facts';
import { BY_ROLE, BY_STRUCTURE, NEEDS_REAL, OWN_ENDINGS, type Version } from './lines';
import type { HookDraft } from './hooks';
import { countWords, lower, sameLine, secondsToSay, upper } from './wording';

export type BeatDraft = Pick<ScriptBeat, 'role' | 'name' | 'vo' | 'overlay' | 'button' | 'visual' | 'shotId' | 'seconds' | 'source'>;
/** What a copy of a beat takes along: the plan, without picture and voice. */
export const planOf = ({ role, name, vo, overlay, button, visual, shotId, seconds, source }: ScriptBeat): BeatDraft => ({ role, name, vo, overlay, button, visual, shotId, seconds, source });

export const LENGTHS = [15, 20, 30, 45, 60] as const;
export const ROLE_NAMES = Object.fromEntries(Object.entries(ROLE_CRAFT).map(([role, { name }]) => [role, name])) as Record<BeatRole, string>;
export const SOURCE_NAMES: Record<BeatSource, string> = { footage: 'Your footage', product: 'Product picture', 'ai-image': 'AI picture', 'ai-video': 'AI video', stock: 'Stock', avatar: 'Presenter', text: 'Text card' };

/** Words a second for this voice setting. Voices read between a narrator and somebody talking to the camera. */
export const paceOf = (speed: number): number => Math.min(3.3, 2.7 * (speed || 1));

/** A beat needs its line, and a moment after it for the picture to land. */
export const secondsFor = (vo: string, pace: number): number => (vo.trim() ? Math.round((secondsToSay(vo, pace) + 0.25) * 10) / 10 : 0);

/** How many words fit, leaving a fifth of the time to the picture. */
export const wordBudget = (seconds: number, pace: number): number => Math.floor(seconds * pace * 0.85);

export const hasBlank = (text: string): boolean => /\[[^\]]+\]/.test(text);

// ---------------------------------------------------------------------------------------------------------------------
// Words

/**
 * Answers a doubt with the fact that speaks to it. Null when none does: "Does it rust?" answered with the return terms
 * sounds like a yes.
 */
function answerTo(doubt: string, facts: Facts): string | null {
  const price = facts.slots.price[0];
  const terms = facts.guarantee ? `${facts.guarantee.text.replace(/[.\s]+$/, '')}.` : null;
  const claim = (test: RegExp) => [...facts.benefits, ...facts.features].find((c) => test.test(c)) ?? null;
  if (/expens|pric|cost|cheap|worth|money|afford/i.test(doubt)) return price ? `It's ${price}, once. Look at what you spend now, then decide.` : terms;
  if (/heavy|weigh|big|bulky|size|small|fit/i.test(doubt)) return claim(/\bkg\b|\blbs?\b|weight|light|\bcm\b|inch|size|fits/i);
  if (/hard|difficult|complicat|clean|maintain|care|learn|time/i.test(doubt)) return claim(/easy|easily|minutes?|seconds?|dishwasher|wipe|by itself/i);
  if (/last|break|durab|wear|quality|flimsy/i.test(doubt)) return claim(/\d+ years?|warranty|lifetime|tested/i) ?? terms;
  if (/work|really|true|scam|believe|gimmick/i.test(doubt) && facts.reviews) return `${facts.reviews} people have reviewed it. Go and read them.`;
  return /\?$/.test(doubt) ? null : terms;
}

const bare = (text: string): string => text.replace(/[.\s]+$/, '');
/** "It heats evenly." on screen is "heats evenly". */
const onScreen = (sentence: string | undefined): string | null => (sentence && countWords(sentence) <= 9 ? bare(sentence).replace(/^(?:It's|It|You get|You)\s+/, '').toLowerCase() : null);

function valuesOf(facts: Facts): Partial<Record<string, string[]>> {
  const one = (value: string | null | undefined) => (value ? [value] : []);
  const [benefit, benefit2, benefit3] = facts.benefits;
  const quote = facts.quotes.find((q) => countWords(q.text) <= 20)?.text;
  const [doubt, doubt2] = facts.slots.objection;
  // A sentence of its own, so a doubt that ends in a question keeps its mark.
  const quoted = (d: string | undefined) => d && (/[?!.]$/.test(d) ? upper(d) : `${upper(d)}.`);
  return {
    ...facts.slots,
    objection: one(quoted(doubt)), answer: one(doubt && answerTo(doubt, facts)), objection2: one(quoted(doubt2)), answer2: one(doubt2 && answerTo(doubt2, facts)),
    benefit: one(benefit), benefit2: one(benefit2), benefit3: one(benefit3), short: one(onScreen(benefit)), short2: one(onScreen(benefit2)), short3: one(onScreen(benefit3)),
    feature: one(facts.mechanism ?? facts.features[0]), quote: one(quote), tryit: [facts.kind === 'thing' || facts.kind === 'consumable' ? 'Try it at home.' : 'Try it first.'], language: facts.language.slice(0, 1),
    stat: one(facts.stats[0] && bare(facts.stats[0].text)), badge: one(facts.badges[0] && bare(facts.badges[0].text)), guarantee: one(facts.guarantee && bare(facts.guarantee.text)),
    offer: one(facts.offer && bare(facts.offer)), rating: one(facts.rating), reviews: one(facts.reviews),
  };
}

/** Benefits already are sentences, so a filled line can end in two full stops. */
const clean = (line: string): string => upper(line.replace(/([.?!]["”]?)\./g, '$1').replace(/\s+/g, ' ').trim());

interface Line {
  vo: string;
  overlay: string;
}

/** Every version whose facts are all known, in order. */
function filled(versions: readonly Version[], values: Partial<Record<string, string[]>>): Line[] {
  return versions.flatMap(([vo, overlay]) => {
    const said = fill(vo, values);
    const text = fill(overlay, values);
    if (said === null || (!vo && text === null)) return [];
    // Text on screen is a label, not a sentence: no capital because a fact happens to stand first, and no full stop.
    return [{ vo: clean(said), overlay: (overlay.startsWith('{') ? lower(text ?? '') : (text ?? '')).replace(/^([^.]+)\.$/, '$1') }];
  });
}

const sentences = (text: string): string[] => text.split(/(?<=[.?!]["”]?)\s+/).filter((s) => countWords(s) >= 3);

/** The best version that does not say again what an earlier beat has said, the price included. Without any: the first one, or with `once` none at all. */
function choose(versions: readonly Version[], values: Partial<Record<string, string[]>>, said: readonly string[] = [], once = false): Line {
  const price = values.price?.[0];
  const repeats = ({ vo }: Line) => sentences(vo).some((s) => said.some((t) => sameLine(t) === sameLine(s))) || (!!price && vo.includes(price) && said.some((t) => t.includes(price)));
  const all = filled(versions, values);
  return all.find((v) => !repeats(v)) ?? (once ? undefined : all[0]) ?? { vo: '', overlay: '' };
}

// ---------------------------------------------------------------------------------------------------------------------
// Pictures

const PRODUCT_SHOTS: ReadonlySet<string> = new Set(['product-hero', 'macro-texture', 'packaging-spin', 'flat-lay', 'object-drop', 'mechanism-xray', 'offer-end-card']);
const CARDS: ReadonlySet<string> = new Set(['text-card', 'results-graph']);
const TROUBLE: ReadonlySet<string> = new Set(['problem-scenario', 'before-state', 'graveyard-shelf']);

export const sourceForShot = (shotId: string | null): BeatSource => (!shotId ? 'footage' : PRODUCT_SHOTS.has(shotId) ? 'product' : CARDS.has(shotId) ? 'text' : 'footage');

/** What we see, in words somebody could film. */
export function visualFor(shotId: string, role: BeatRole, facts: Facts): string {
  const shot = getShot(shotId);
  if (!shot) return '';
  const pain = facts.slots.pain[0];
  if (TROUBLE.has(shotId) && pain) return `${upper(pain)}, filmed where it really happens. ${shot.description}`;
  const about = shot.description.replace(/\b(?:the )?product\b/i, (m, at: number) => (facts.slots.product.length ? (at === 0 ? upper(facts.product) : facts.product) : m));
  return role === 'demo' && !about.toLowerCase().includes(facts.product.toLowerCase()) && facts.slots.product.length ? `${upper(facts.product)} in use. ${about}` : about;
}

// ---------------------------------------------------------------------------------------------------------------------
// The ask

export interface Ending {
  id: string;
  name: string;
  vo: string;
  overlay: string;
  why: string;
  /** Suits how much these people know. */
  fits: boolean;
  /** Everything it says is known to be true. */
  sure: boolean;
}

/** Endings of the library that promise nothing. The others describe a page, a size or terms the shop may not have. */
const PROMISES_NOTHING: ReadonlySet<string> = new Set(['soft-look']);
const CLIP_ONLY: ReadonlySet<string> = new Set(CLIP_CTAS);

export function endings(facts: Facts, awareness: Awareness): Ending[] {
  const values = valuesOf(facts);
  const warm = awareness === 'product' || awareness === 'most' || awareness === 'solution';
  const own = OWN_ENDINGS.filter((e) => e.id !== 'reviews-first' || facts.quotes.length || facts.reviews).flatMap(({ id, name, warm: wants, versions, why }): Ending[] => {
    const { vo, overlay } = choose(versions, values);
    return vo ? [{ id, name, vo, overlay, why, fits: wants === null ? awareness !== 'unaware' && awareness !== 'most' : wants === warm, sure: true }] : [];
  });
  const library = CTAS.filter((c) => !CLIP_ONLY.has(c.id)).flatMap((c): Ending[] => {
    const at = c.verbal.findIndex((v) => fill(v, values) !== null);
    if (at < 0) return [];
    const text = [c.onScreen[at], ...c.onScreen].map((t) => fill(t ?? '', values)).find((t) => t) ?? '';
    return [{ id: c.id, name: c.name, vo: clean(fill(c.verbal[at]!, values)!), overlay: text, why: c.why, fits: c.awareness.includes(awareness), sure: PROMISES_NOTHING.has(c.id) }];
  });
  return [...own, ...library].sort((a, b) => Number(b.fits && b.sure) - Number(a.fits && a.sure) || Number(b.fits) - Number(a.fits) || Number(b.sure) - Number(a.sure));
}

// ---------------------------------------------------------------------------------------------------------------------
// Timing

/**
 * Gives every beat time for its words, then takes what is over from the beats that have some to spare. A script with too
 * many words stays too long, which is shown rather than hidden: nobody can speak faster to make it fit.
 */
export function timeBeats<T extends Pick<ScriptBeat, 'vo' | 'seconds'>>(beats: T[], total: number, pace: number): T[] {
  const least = beats.map((b) => Math.max(secondsFor(b.vo, pace), 1));
  const share = beats.reduce((n, b) => n + b.seconds, 0) || 1;
  const wanted = beats.map((b, i) => Math.max(least[i]!, (b.seconds / share) * total));
  const over = wanted.reduce((a, b) => a + b, 0) - total;
  const spare = wanted.reduce((sum, w, i) => sum + (w - least[i]!), 0);
  const give = spare > 0 ? Math.min(1, Math.max(0, over) / spare) : 0;
  return beats.map((b, i) => ({ ...b, seconds: Math.round((wanted[i]! - (wanted[i]! - least[i]!) * give) * 10) / 10 }));
}

/** The lengths to choose from. When it is built like another ad, that of the ad is one of them. */
export const lengthsOf = (structure: AdStructure | undefined): number[] => [...new Set([...LENGTHS, ...(structure?.from ? [Math.round(structure.from.seconds)] : [])])].sort((a, b) => a - b);

/** The length that suits how much the viewer knows, inside what the structure can carry. When it is built like another ad: as long as that one. */
export function lengthFor(structure: AdStructure, awareness: Awareness): number {
  if (structure.from) return Math.round(structure.from.seconds);
  const wanted = { unaware: 45, problem: 30, solution: 30, product: 20, most: 15 }[awareness];
  const [from, to] = structure.seconds;
  const inside = LENGTHS.filter((l) => l >= from && l <= to);
  return [...(inside.length ? inside : LENGTHS)].sort((a, b) => Math.abs(a - wanted) - Math.abs(b - wanted))[0]!;
}

// ---------------------------------------------------------------------------------------------------------------------
// The whole script

export interface StructureFit {
  structure: AdStructure;
  score: number;
  reason: string;
  /** What has to be real for it. */
  real: string | null;
}

/** "Built like an ad of 28 s: 7 beats, 22 shots, 74 words." */
function madeLike({ beats, from, summary }: AdStructure): string {
  const [shots, words] = (['shots', 'words'] as const).map((what) => beats.reduce((n, b) => n + (b.counted?.[what] ?? 0), 0));
  return `Built like an ad of ${Math.round(from!.seconds)} s: ${[plural(beats.length, 'beat'), shots && plural(shots, 'shot'), shots && (words ? plural(words, 'word') : 'nobody speaks')].filter(Boolean).join(', ')}. ${summary}`.trim();
}

/** Every structure there is to choose from, the best one first. Those of other ads come before the library: somebody brought them here to use them. */
export function fitStructures(facts: Facts, angle: Pick<AdAngle, 'patternId' | 'awareness'> | null, others: readonly AdStructure[] = []): StructureFit[] {
  const listed = getAngle(angle?.patternId ?? '')?.structures ?? [];
  const awareness = angle?.awareness ?? facts.awareness;
  const library = STRUCTURES.map((structure): StructureFit => {
    const place = listed.indexOf(structure.id);
    const suits = structure.awareness.includes(awareness);
    const real = NEEDS_REAL[structure.id] ?? null;
    const beats = structure.beats.map((b, i) => (b.role === 'hook' || b.role === 'cta' ? true : !hasBlank(choose(BY_STRUCTURE[structure.id]?.[i] ?? BY_ROLE[b.role], valuesOf(facts)).vo)));
    const complete = beats.filter(Boolean).length / beats.length;
    const score = (place >= 0 ? 40 - place * 6 : 0) + (suits ? 25 : 0) + complete * 25 - (real ? 22 : 0) + (structure.id === 'problem-demo-proof-cta' ? 8 : 0);
    const reason = place >= 0 ? `Made for this angle. ${structure.summary}` : structure.summary;
    return { structure, score, reason, real };
  }).sort((a, b) => b.score - a.score);
  return [...others.map((structure): StructureFit => ({ structure, score: Infinity, reason: madeLike(structure), real: null })), ...library];
}

export interface ScriptOptions {
  awareness: Awareness;
  seconds: number;
  pace: number;
  hook: Pick<HookDraft, 'verbal' | 'onScreen' | 'visual' | 'shotId'> | null;
  /** Which of several endings to use. */
  ending?: number;
}

/** What a beat is before anybody has written anything for it. */
function blank({ role, name, shots, duration }: TimedBeat): BeatDraft {
  const shotId = shots[0] ?? null;
  return { role, name, shotId, seconds: Math.max(0.5, Math.round(duration * 10) / 10), source: sourceForShot(shotId), vo: '', overlay: '', visual: '' };
}

/** Only the beats, for somebody who writes the words. The hook of the test keeps its place. */
export const emptyScript = (structure: AdStructure, { seconds, pace, hook }: Pick<ScriptOptions, 'seconds' | 'pace' | 'hook'>): BeatDraft[] =>
  timeBeats(beatsToTimeline(structure, seconds).map((beat, i): BeatDraft => (
    i || !hook ? blank(beat) : { ...blank(beat), vo: hook.verbal, overlay: hook.onScreen, visual: hook.visual, ...(hook.shotId ? { shotId: hook.shotId, source: sourceForShot(hook.shotId) } : {}) }
  )), seconds, pace);

export function writeScript(structure: AdStructure, facts: Facts, { awareness, seconds, pace, hook, ending = 0 }: ScriptOptions): BeatDraft[] {
  const values = valuesOf(facts);
  const lines = BY_STRUCTURE[structure.id];
  const silent = structure.id === 'text-over-broll' || structure.beats.every((b) => b.counted?.words === 0);
  const said: string[] = [];
  const beats = beatsToTimeline(structure, seconds).map((beat, i): BeatDraft => {
    const draft = blank(beat);
    const { shotId } = draft;
    const base = { ...draft, visual: shotId ? visualFor(shotId, beat.role, facts) : '' };
    // Where the other ad lets the picture speak, this one does too.
    const quiet = silent || beat.counted?.words === 0;
    if (beat.role === 'hook') return { ...base, vo: silent ? '' : (hook?.verbal ?? ''), overlay: silent ? (hook?.verbal ?? '') : (hook?.onScreen ?? ''), visual: hook?.visual || base.visual, shotId: hook?.shotId ?? shotId, source: hook ? sourceForShot(hook.shotId) : base.source };
    if (beat.role === 'cta') {
      const list = endings(facts, awareness).filter((e) => e.fits && e.sure);
      const ask = list[ending % Math.max(1, list.length)] ?? endings(facts, awareness)[0];
      return { ...base, vo: quiet ? '' : (ask?.vo ?? ''), overlay: ask?.overlay ?? '', source: 'product' };
    }
    // Another ad may have three demos. What the library cannot say in a new way is left for the person.
    const { vo, overlay } = choose(lines?.[i]?.length ? lines[i]! : BY_ROLE[beat.role], values, said, !!structure.from);
    said.push(...sentences(vo));
    // A customer is shown where one is quoted. Behind the shop's own terms and numbers stands the product.
    const nobody = shotId === 'customer-testimonial' && !structure.from && !NEEDS_REAL[structure.id] && !facts.quotes.some(({ text }) => vo.includes(text));
    return { ...base, ...(nobody && { shotId: 'product-hero', source: 'product', visual: visualFor('product-hero', beat.role, facts) }), vo: quiet ? '' : vo, overlay };
  });
  return timeBeats(beats, seconds, pace);
}

/** New words for one beat, from every version the facts allow, without repeating what is there. */
export function otherLines(beat: Pick<ScriptBeat, 'role' | 'vo'>, index: number, structureId: string, facts: Facts): Line[] {
  const seen = new Set([beat.vo.trim()]);
  return filled([...(BY_STRUCTURE[structureId]?.[index] ?? []), ...BY_ROLE[beat.role]], valuesOf(facts)).filter(({ vo }) => vo && !seen.has(vo) && seen.add(vo));
}

export const structureOf = (id: string, others: readonly AdStructure[] = []): AdStructure | undefined => getStructure(id) ?? others.find((s) => s.id === id);
