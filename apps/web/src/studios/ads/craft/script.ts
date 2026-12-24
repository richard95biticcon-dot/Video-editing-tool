/** Scripts without AI: a structure from the library, filled with lines that this product's facts can carry. */
import { lineToRead, readableWords, readingSeconds, reviewIn, type AdAngle, type BeatSource, type Product, type ScriptBeat } from '@cutroom/core';
import { beatsToTimeline, CLIP_CTAS, CTAS, getAngle, getShot, getStructure, nobodySpeaks, ROLE_CRAFT, STRUCTURES, type AdStructure, type Awareness, type BeatRole, type TimedBeat } from '@cutroom/core/marketing';
import { plural } from '../../../lib/format';
import { labelFor, sayFor, type Facts } from './facts';
import type { HookDraft } from './hooks';
import { senseIn } from './known';
import { BY_ANGLE, BY_ROLE, BY_STRUCTURE, DETAIL, NEEDS_FILM, NEEDS_REAL, OWN_ENDINGS, SAYS_WHAT_IT_CAN, type Version } from './lines';
import { countWords, keywords, lower, oneOf, overlap, sameLine, secondsToSay, upper } from './wording';

export type BeatDraft = Pick<ScriptBeat, 'role' | 'name' | 'vo' | 'overlay' | 'button' | 'review' | 'visual' | 'shotId' | 'seconds' | 'source'>;
/** What a copy of a beat takes along: the plan, without picture and voice. */
export const planOf = ({ role, name, vo, overlay, button, review, visual, shotId, seconds, source }: ScriptBeat): BeatDraft => ({ role, name, vo, overlay, button, review, visual, shotId, seconds, source });

/** A review that a line reads out also stands on a card, and goes when another line takes its place. One that somebody chose for another line stays. */
export function reviewShown(product: Pick<Product, 'proof'>, { role, vo, review }: Pick<ScriptBeat, 'role' | 'vo' | 'review'>, before = ''): Pick<ScriptBeat, 'review'> {
  if (role === 'hook' || role === 'cta') return {};
  const read = reviewIn(product, vo);
  return read ? { review: read.id } : review && reviewIn(product, before)?.id === review ? { review: null } : {};
}

export const LENGTHS = [15, 20, 30, 45, 60] as const;
/** For structures that can be this short. */
const SHORT = [6, 10] as const;
export const ROLE_NAMES = Object.fromEntries(Object.entries(ROLE_CRAFT).map(([role, { name }]) => [role, name])) as Record<BeatRole, string>;
export const SOURCE_NAMES: Record<BeatSource, string> = { footage: 'Your footage', product: 'Product picture', 'ai-image': 'AI picture', 'ai-video': 'AI video', stock: 'Stock', avatar: 'Presenter', text: 'Text card' };

/** Words a second for this voice setting. Voices read between a narrator and somebody talking to the camera. */
export const paceOf = (speed: number): number => Math.min(3.3, 2.7 * (speed || 1));

/** A beat needs its line, and a moment after it for the picture to land. */
export const secondsFor = (vo: string, pace: number): number => (vo.trim() ? Math.round((secondsToSay(vo, pace) + 0.25) * 10) / 10 : 0);

/** What a beat needs for its words. They are said, or read where it has no spoken line. */
export const timeFor = ({ vo, overlay = '' }: { vo: string; overlay?: string }, pace: number): number => (vo.trim() ? secondsFor(vo, pace) : Math.ceil(readingSeconds(overlay) * 10) / 10);

/** How many words can be read in beats of these lengths, one after the other. */
export const readingRoom = (seconds: readonly number[]): number => seconds.reduce((n, s) => n + readableWords(s), 0);
/** How many words fit, leaving a fifth of the time to the picture. */
export const wordBudget = (seconds: number, pace: number): number => Math.floor(seconds * pace * 0.85);

export const hasBlank = (text: string): boolean => /\[[^\]]+\]/.test(text);

// ---------------------------------------------------------------------------------------------------------------------
// Words

type Values = Partial<Record<string, string[]>>;

const bare = (text: string): string => text.replace(/[.\s]+$/, '');
const ended = (text: string): string => (/[.?!…]$/.test(text) ? text : `${text}.`);
const OF_IT = /^(?:It's|They're|It|They|You get|You)\s+/;
/** "It heats evenly." as a label is "heats evenly". Of a long one only what stands before its comma. */
function asLabel(sentence: string | undefined): string | null {
  if (!sentence) return null;
  const text = lower(bare(sentence).replace(OF_IT, ''));
  const [start] = text.split(/,\s/) as [string];
  const label = countWords(text) > 5 && countWords(start) > 1 ? start : text;
  return countWords(label) <= 9 ? label : null;
}

/** Who wrote it and where, to be said behind the quote: "Priya, in a review". */
function saidBy({ source, author }: Facts['quotes'][number]): string {
  const what = /\b(e-?mail|comment|message)\b/i.exec(source)?.[1]?.toLowerCase() ?? 'review';
  return author ? `${author}, in ${oneOf(what)}` : `from ${oneOf(what)}, word for word`;
}

/** Everything a line can use. A 2 at the end of a name is the second of its kind. */
function valuesOf(facts: Facts): Values {
  const { known, slots, mechanism, features, badges, guarantee, offer, language, kind, many } = facts;
  const one = (value: string | null | undefined) => (value ? [value] : []);
  const second = (slot: string) => one(known[slot]?.[1]);
  // What it smells or tastes of is what people ask first, and is said in the order it was typed, not as "It smells of …".
  const [senses] = known.senses ?? [];
  const [benefit, benefit2, benefit3] = [...(senses ? [senses] : []), ...facts.benefits.filter((b) => !senses || !senseIn(b))];
  const label = (b: string | undefined) => one(b && b === senses ? `what ${many ? 'they' : 'it'} ${known.sense![0]!}${many ? '' : 's'} like` : asLabel(b));
  const [quote, quote2] = facts.quotes.filter((q) => countWords(q.text) <= 20);
  const open = slots.objection.map((d) => ended(upper(d))).find((d) => !known.doubt?.includes(d));
  const feature = mechanism ?? features[0];
  return {
    ...known, ...slots,
    painsaid2: second('painsaid'), doubt2: second('doubt'), reply2: second('reply'), objection: one(open),
    benefit: one(benefit), benefit2: one(benefit2), benefit3: one(benefit3), short: label(benefit), short2: label(benefit2), short3: label(benefit3),
    feature: one(feature), detail: one(asLabel(feature)), language: one(language[0] && ended(language[0])),
    quote: one(quote && ended(quote.text)), by: one(quote && saidBy(quote)), quote2: one(quote2 && ended(quote2.text)), by2: one(quote2 && saidBy(quote2)),
    rating: one(facts.rating), reviews: /review/.test(known.crowd?.[0] ?? '') ? one(facts.reviews) : [], badge: one(badges[0] && bare(badges[0].text)), guarantee: one(guarantee && lower(bare(guarantee.text))), offer: one(bare(offer)),
    // The deal as a label: "Three for £72", or the whole offer when it is as short as that.
    deal: one(known.bundle?.[0] ?? (countWords(offer) <= 5 ? bare(offer) : null)),
    // What is eaten or burnt cannot be tried and sent back.
    tryit: kind === 'consumable' ? [] : [kind === 'thing' ? `Try ${many ? 'them' : 'it'} at home.` : 'Try it first.'],
  };
}

/** Facts already are sentences, so a filled line can end in two full stops. */
const clean = (line: string): string => upper(line.replace(/([.?!]["”]?)\./g, '$1').replace(/\s+/g, ' ').trim());

interface Line {
  vo: string;
  overlay: string;
}

/** Every version whose facts are all known, in order. */
function filled(versions: readonly Version[], values: Values, facts: Facts): Line[] {
  return versions.flatMap(([vo, overlay]) => {
    const said = sayFor(vo, values, facts);
    const text = overlay === DETAIL ? DETAIL : labelFor(overlay, values, facts);
    return said === null || (!vo && !text) ? [] : [{ vo: clean(said), overlay: (text ?? '').replace(/^([^.]+)\.$/, '$1') }];
  });
}

/** Says that something comes, and not what. */
const ONLY_LEADS = /^(?:here's the difference|and the price\?|there are |and then there's this)/i;
/** Seen beside a voice it is enough to name the thing or its price. */
const NAMES_IT: ReadonlySet<BeatRole> = new Set(['turn', 'offer', 'cta']);
const QUOTE = /["“]([^"”]+)["”]\s*/;
/** As many words as one text on the screen should have. */
const AT_ONCE = 9;
/** What stands in the picture where nobody says the line: a customer's words, or as much of it as can be read at once. The text beside a voice, such as "sound familiar?", says nothing by itself. */
function toRead({ vo, overlay }: Line, role: BeatRole): string {
  const shown = overlay === DETAIL ? '' : overlay;
  if (!vo || (shown && NAMES_IT.has(role))) return shown;
  // Of a doubt, the answer.
  const said = role === 'objection' ? vo.replace(QUOTE, '') : vo;
  const quote = QUOTE.exec(said)?.[1];
  if (quote && countWords(quote) > 2 && countWords(quote) <= 14) return `"${quote}"`;
  const all = sentences(said).filter((s) => !ONLY_LEADS.test(s));
  const text = all.reduce((so, s) => (countWords(so) + countWords(s) <= AT_ONCE ? `${so} ${s}` : so), all.shift() ?? said);
  return upper(countWords(text) <= AT_ONCE || hasBlank(text) ? text : (asLabel(text) ?? (shown || text))).replace(/^([^.?!]*)\.$/, '$1');
}

/** A short fact for the screen that is not heard, or nothing. */
function detailFor({ benefits, features, known }: Facts, heard: string): string {
  return [...[...benefits, ...features].map(asLabel), known.unitprice?.[0]].find((text) => !!text && countWords(text) <= 6 && overlap(text, heard) < 0.5) ?? '';
}

/** The sentences that say something. "Fair." stands before every answer to a doubt. */
const sentences = (text: string): string[] => text.split(/(?<=[.?!]["”]?)\s+/).filter((s) => countWords(s) > 1 && !/^Fair\b/.test(s));
/** The figure itself, not the start of a longer one: "£7" is not in "£72". */
function names(line: string, figure: string): boolean {
  const at = line.indexOf(figure);
  return at >= 0 && !/\d/.test(`${line[at - 1] ?? ''}${line[at + figure.length] ?? ''}`);
}
/** What somebody has heard after a line. A figure that is worth saying once, such as the price, counts by itself, however it is wrapped. */
const heard = (line: string, figures: readonly string[]): string[] => [...sentences(line), ...figures.filter((f) => names(line, f))];
/** "It's 60% chicken." says what "60% chicken." says. */
const gist = (sentence: string): string => sameLine(sentence.replace(OF_IT, ''));
/** The same in nearly the same words. The name of the product alone is bound to come again. */
const isSame = (a: string, b: string): boolean => gist(a) === gist(b) || (keywords(a).length > 1 && overlap(a, b) >= 0.75);
const repeats = (line: string, said: readonly string[], figures: readonly string[]): boolean =>
  figures.some((f) => said.includes(f) && names(line, f)) || sentences(line).some((s) => said.some((t) => !figures.includes(t) && isSame(s, t)));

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

/** The ways to ask that this shop has, best first. `silent`: nobody says them, so each stands on the closing card. */
export function endings(facts: Facts, awareness: Awareness, silent = false): Ending[] {
  const values = valuesOf(facts);
  const own = OWN_ENDINGS.flatMap(({ id, name, stages, versions, read, why }): Ending[] => {
    const [line] = filled(silent ? versions.map(([vo]): Version => [vo, read]) : versions, values, facts);
    return line && (!silent || line.overlay) ? [{ id, name, ...line, ...(silent && { vo: '', overlay: upper(line.overlay) }), why, fits: stages.includes(awareness), sure: true }] : [];
  });
  const library = CTAS.filter((c) => !CLIP_ONLY.has(c.id)).flatMap((c): Ending[] => {
    const at = c.verbal.findIndex((v) => sayFor(v, values, facts) !== null);
    if (at < 0) return [];
    const [line] = filled([[c.verbal[at]!, [c.onScreen[at], ...c.onScreen].filter(Boolean).join(' | ')]], values, facts);
    return [{ id: c.id, name: c.name, ...line!, ...(silent && { vo: '', overlay: upper(line!.overlay) }), why: c.why, fits: c.awareness.includes(awareness), sure: PROMISES_NOTHING.has(c.id) }];
  });
  return [...own, ...library].sort((a, b) => Number(b.fits && b.sure) - Number(a.fits && a.sure) || Number(b.fits) - Number(a.fits) || Number(b.sure) - Number(a.sure));
}

// ---------------------------------------------------------------------------------------------------------------------
// Timing

/**
 * Gives every beat time for its words, then takes what is over from the beats that have some to spare. A script with too
 * many words stays too long, which is shown rather than hidden: nobody can speak faster to make it fit.
 */
export function timeBeats<T extends Pick<ScriptBeat, 'vo' | 'seconds'> & { overlay?: string }>(beats: T[], total: number, pace: number): T[] {
  const least = beats.map((b) => Math.max(timeFor(b, pace), 1));
  const share = beats.reduce((n, b) => n + b.seconds, 0) || 1;
  const wanted = beats.map((b, i) => Math.max(least[i]!, (b.seconds / share) * total));
  const over = wanted.reduce((a, b) => a + b, 0) - total;
  const spare = wanted.reduce((sum, w, i) => sum + (w - least[i]!), 0);
  const give = spare > 0 ? Math.min(1, Math.max(0, over) / spare) : 0;
  return beats.map((b, i) => ({ ...b, seconds: Math.round((wanted[i]! - (wanted[i]! - least[i]!) * give) * 10) / 10 }));
}

/** The lengths to choose from. When it is built like another ad, that of the ad is one of them. */
export const lengthsOf = (structure: AdStructure | undefined): number[] =>
  [...new Set([...(structure ? SHORT.filter((l) => l >= structure.seconds[0]) : []), ...LENGTHS, ...(structure?.from ? [Math.round(structure.from.seconds)] : [])])].sort((a, b) => a - b);

/** The length that suits how much the viewer knows, inside what the structure can carry. When it is built like another ad: as long as that one. */
export function lengthFor(structure: AdStructure, awareness: Awareness): number {
  if (structure.from) return Math.round(structure.from.seconds);
  const wanted = { unaware: 45, problem: 30, solution: 30, product: 20, most: 15 }[awareness];
  const [from, to] = structure.seconds;
  const inside = lengthsOf(structure).filter((l) => l >= from && l <= to);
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

export interface Circumstances {
  /** Structures read from other ads. */
  others?: readonly AdStructure[];
  /** There are pictures, and nothing that moves. */
  stills?: boolean;
  /** What the ad opens with. */
  opening?: string;
}

/** How well a structure suits somebody who has photos and nothing that moves: with a voice, with the name and the price, or with a few lines of text. */
const WITH_PHOTOS: Readonly<Record<string, number>> = { [SAYS_WHAT_IT_CAN]: 60, 'product-and-price': 50, 'text-over-broll': 20 };

/** Every structure there is to choose from, the best one first. Those of other ads come before the library: somebody brought them here to use them. */
export function fitStructures(facts: Facts, angle: Pick<AdAngle, 'patternId' | 'awareness'> | null, { others = [], stills = false, opening = '' }: Circumstances = {}): StructureFit[] {
  const listed = getAngle(angle?.patternId ?? '')?.structures ?? [];
  const awareness = angle?.awareness ?? facts.awareness;
  const hook = { verbal: opening, onScreen: '', visual: '', shotId: null };
  const library = STRUCTURES.map((structure): StructureFit => {
    const place = listed.indexOf(structure.id);
    const suits = structure.awareness.includes(awareness);
    const real = NEEDS_REAL[structure.id] ?? (stills && NEEDS_FILM.has(structure.id) ? 'Needs a film: the point is to see it happen.' : null);
    const beats = writeScript(structure, facts, { awareness, seconds: lengthFor(structure, awareness), pace: paceOf(1), hook });
    const complete = beats.filter((b) => !hasBlank(b.vo || b.overlay)).length / beats.length;
    // Whoever has photos and nothing else can make this one today.
    const now = !stills ? 0 : (WITH_PHOTOS[structure.id] ?? (NEEDS_FILM.has(structure.id) ? -40 : 0));
    const score = (place >= 0 ? 40 - place * 6 : 0) + (suits ? 25 : 0) + complete * 25 - (complete < 1 ? 30 : 0) - (real ? 22 : 0) + (structure.id === 'problem-demo-proof-cta' ? 8 : 0) + now;
    const why = now > 0 ? 'Works with the photos you have. ' : place >= 0 ? 'Made for this angle. ' : '';
    return { structure, score, reason: `${why}${structure.summary}`, real };
  }).sort((a, b) => b.score - a.score);
  return [...others.map((structure): StructureFit => ({ structure, score: Infinity, reason: madeLike(structure), real: null })), ...library];
}

export interface ScriptOptions {
  awareness: Awareness;
  seconds: number;
  pace: number;
  hook: Pick<HookDraft, 'verbal' | 'onScreen' | 'visual' | 'shotId'> | null;
  /** The other hooks of the test, which stand before the same script: its lines should say none of them again. */
  openings?: readonly string[];
  /** The angle of the library it argues. */
  patternId?: string | null;
  /** Which of several endings to use. */
  ending?: number;
}

/** Seconds a photo is worth looking at beyond the words. A script with little to say is shorter instead of slower. */
const TO_LOOK = 1.25;

/** What a beat is before anybody has written anything for it. */
function blank({ role, name, shots, duration }: TimedBeat): BeatDraft {
  const shotId = shots[0] ?? null;
  return { role, name, shotId, seconds: Math.max(0.5, Math.round(duration * 10) / 10), source: sourceForShot(shotId), vo: '', overlay: '', visual: '' };
}

/** What the first beat says and shows with this hook in it. Where nobody speaks, its line is read. */
export const openingWords = (hook: Pick<HookDraft, 'verbal' | 'onScreen'>, silent: boolean): Line => (silent ? { vo: '', overlay: lineToRead(hook) } : { vo: hook.verbal, overlay: hook.onScreen });

/** Only the beats, for somebody who writes the words. The hook of the test keeps its place. */
export const emptyScript = (structure: AdStructure, { seconds, pace, hook }: Pick<ScriptOptions, 'seconds' | 'pace' | 'hook'>): BeatDraft[] =>
  timeBeats(beatsToTimeline(structure, seconds).map((beat, i): BeatDraft => (
    i || !hook ? blank(beat) : { ...blank(beat), ...openingWords(hook, nobodySpeaks(structure)), visual: hook.visual, ...(hook.shotId ? { shotId: hook.shotId, source: sourceForShot(hook.shotId) } : {}) }
  )), seconds, pace);

interface Option extends Line {
  worth: number;
  seconds: number;
}
/** A beat with everything that could be said in it, the best first. Where it is not needed, it may stay empty. */
interface Place {
  options: readonly Option[];
  needed: boolean;
}
const NOTHING: Option = { vo: '', overlay: '', worth: 0, seconds: 0 };

/** The set of lines that says most in the time and nothing twice, or null when what is needed does not fit. */
function bestSet([place, ...rest]: readonly Place[], left: number, said: readonly string[], figures: readonly string[]): { worth: number; lines: Line[] } | null {
  if (!place) return { worth: 0, lines: [] };
  // What the beats after this one can add at best, and the time they take at least.
  const most = rest.reduce((sum, { options }) => sum + (options[0]?.worth ?? 0), 0);
  const least = rest.reduce((sum, { options, needed }) => sum + (needed ? Math.min(...options.map((o) => o.seconds)) : 0), 0);
  let best: ReturnType<typeof bestSet> = null;
  for (const option of place.needed ? place.options : [...place.options.filter((o) => o.worth > 0), NOTHING]) {
    if (best && option.worth + most <= best.worth) break;
    const line = option.vo || option.overlay;
    if (option.seconds + least > left || repeats(line, said, figures)) continue;
    const next = bestSet(rest, left - option.seconds, [...said, ...heard(line, figures)], figures);
    if (next && (!best || option.worth + next.worth > best.worth)) best = { worth: option.worth + next.worth, lines: [option, ...next.lines] };
  }
  return best;
}

/**
 * What the best line of a beat adds, and how much less every further one. An ad made of what is known needs its ask, then
 * the name with something about it, the price, and somebody else's word. In a fixed plan every beat counts the same.
 */
const WORTH: Partial<Record<BeatRole, readonly [best: number, step: number]>> = { cta: [40, 5], turn: [16, 1], offer: [10, 0.5], proof: [7, 0.4], benefit: [5, 0.3] };
const PLANNED = [10, 1] as const;
/** Where nobody speaks, the name stands beside its price or the price is never told. */
const PRICED = [10, 8] as const;
/** Nothing but the name, and something about it that leaves out what it is called. */
const [ONLY_NAMED, UNNAMED] = [8, 7];
/** The first line there is for the argument of the angle. */
const ARGUES = 6;
/** Taken off for what the person has to fill in, for a figure that the opening has named already, and for what another hook of the test says. */
const [OPEN, NAMED, HEARD] = [30, 2, 2];
/** When it does not fit, it may take this much longer. */
const LONGER = [1, 1.2, 1.5, Infinity];

function chooseLines(structure: AdStructure, facts: Facts, asks: readonly Ending[], { hook, openings = [], patternId, seconds, pace }: ScriptOptions): Line[] {
  const free = structure.id === SAYS_WHAT_IT_CAN;
  const values = valuesOf(facts);
  const figures = [values.price?.[0], facts.reviews].filter((f) => f != null);
  const silent = nobodySpeaks(structure);
  const opening = hook?.verbal ?? '';
  const others = openings.flatMap(sentences);
  const named = clean(sayFor('This is {product}.', values, facts) ?? '');
  const rated = (role: BeatRole, lines: readonly Line[], extra = 0): Option[] => {
    const [best, step] = (free || role === 'cta' ? WORTH[role] : silent && role === 'offer' ? PRICED : null) ?? PLANNED;
    const says = (vo: string, i: number) => (!free || !named || role !== 'turn' ? best - i * step : vo === named ? ONLY_NAMED : lower(vo).includes(lower(facts.product)) ? best - i * step : UNNAMED);
    // Every opening of the test stands before these lines. One that says the argument itself would have the ad say it twice.
    const text = (line: Line) => line.vo || line.overlay;
    const first = lines.findIndex((line) => !repeats(text(line), others, []));
    return lines.map((line, i) => ({
      ...line, seconds: timeFor(silent ? { vo: '', overlay: toRead(line, role) } : line, pace),
      worth: says(line.vo, i) + (i === first ? extra : 0) - (hasBlank(text(line)) ? OPEN : 0) - (figures.some((f) => names(text(line), f) && names(opening, f)) ? NAMED : 0) - (repeats(text(line), others, []) ? HEARD : 0),
    }));
  };
  const places = structure.beats.map(({ role }, i): Place => {
    const own = BY_STRUCTURE[structure.id]?.[i];
    const argued = free && role === 'benefit' ? rated(role, filled(BY_ANGLE[patternId ?? ''] ?? [], values, facts), ARGUES) : [];
    const options = role === 'hook' ? [] : role === 'cta' ? rated(role, asks) : [...argued, ...rated(role, filled(own?.length ? own : BY_ROLE[role], values, facts))];
    // Another ad may have three demos. What the library cannot say in a new way is left for the person.
    return { options: options.sort((a, b) => b.worth - a.worth), needed: options.length > 0 && (role === 'cta' || (!free && !structure.from)) };
  });
  for (const more of LONGER) {
    const found = bestSet(places, seconds * more - (hook ? timeFor(openingWords(hook, silent), pace) : 0), sentences(opening), figures);
    if (found) return found.lines;
  }
  return places.map(({ options }) => options[0] ?? NOTHING);
}

export function writeScript(structure: AdStructure, facts: Facts, options: ScriptOptions): BeatDraft[] {
  const { awareness, seconds, pace, hook, ending = 0 } = options;
  const silent = nobodySpeaks(structure);
  // A plan that is made for people who know more asks the way it does for them.
  const stage = structure.awareness.includes(awareness) ? awareness : (structure.awareness[0] ?? awareness);
  const known = endings(facts, stage, silent).filter((e) => e.fits && e.sure);
  const asks = [...known.slice(ending % known.length), ...known.slice(0, ending % known.length)];
  const lines = chooseLines(structure, facts, asks, options);
  const free = structure.id === SAYS_WHAT_IT_CAN;
  const told = [hook?.verbal ?? '', ...lines.map(({ vo, overlay }) => `${vo} ${overlay}`)];
  const beats = beatsToTimeline(structure, seconds).flatMap((beat, i): BeatDraft[] => {
    const line = lines[i]!;
    // Nothing is known that this beat could say, so the ad does without it.
    if (free && beat.role !== 'hook' && !line.vo) return [];
    const draft = blank(beat);
    const { shotId } = draft;
    const base = { ...draft, visual: shotId ? visualFor(shotId, beat.role, facts) : '' };
    if (beat.role === 'hook') return [{ ...base, ...(hook && openingWords(hook, silent)), visual: hook?.visual || base.visual, shotId: hook?.shotId ?? shotId, source: hook ? sourceForShot(hook.shotId) : base.source }];
    // Where the other ad lets the picture speak, this one does too, and what would be said is read.
    const quiet = silent || beat.counted?.words === 0;
    const overlay = quiet ? toRead(line, beat.role) : line.overlay === DETAIL ? detailFor(facts, told.join(' ')) : line.overlay;
    told.push(overlay);
    const words = { vo: quiet ? '' : line.vo, overlay };
    if (beat.role === 'cta') return [{ ...base, ...words, source: 'product' }];
    // A customer is shown where one is quoted. Behind the shop's own terms and numbers stands the product.
    const nobody = shotId === 'customer-testimonial' && !structure.from && !NEEDS_REAL[structure.id] && !facts.quotes.some(({ text }) => line.vo.includes(text));
    return [{ ...base, ...(nobody && { shotId: 'product-hero', source: 'product', visual: visualFor('product-hero', beat.role, facts) }), ...words }];
  });
  const enough = beats.reduce((sum, b) => sum + secondsFor(b.vo, pace) + TO_LOOK, 0);
  return timeBeats(beats, free ? Math.min(seconds, enough) : seconds, pace);
}

/** New words for one beat, from every version the facts allow, without repeating what is there. `silent`: nobody speaks in the script, so they are there to be read. */
export function otherLines(beat: Pick<ScriptBeat, 'role' | 'name' | 'vo' | 'overlay'>, index: number, structureId: string, facts: Facts, patternId: string | null = null, silent = false): Line[] {
  // Beats are moved, added and left out, so its name says better than its number which one it is.
  const at = getStructure(structureId)?.beats.findIndex((b) => b.role === beat.role && b.name === beat.name) ?? -1;
  const versions = [...(beat.role === 'benefit' ? (BY_ANGLE[patternId ?? ''] ?? []) : []), ...(BY_STRUCTURE[structureId]?.[at < 0 ? index : at] ?? []), ...BY_ROLE[beat.role]];
  const text = ({ vo, overlay }: Line) => (silent ? overlay : vo).trim();
  const seen = new Set([text(beat)]);
  return filled(versions, valuesOf(facts), facts)
    .map((line): Line => (silent ? { vo: '', overlay: toRead(line, beat.role) } : line))
    .filter((line) => text(line) && !/^\[[^\]]*\]$/.test(text(line)) && !seen.has(text(line)) && seen.add(text(line)))
    .map(({ vo, overlay }) => ({ vo, overlay: overlay === DETAIL ? detailFor(facts, vo) : overlay }));
}

export const structureOf = (id: string, others: readonly AdStructure[] = []): AdStructure | undefined => getStructure(id) ?? others.find((s) => s.id === id);
