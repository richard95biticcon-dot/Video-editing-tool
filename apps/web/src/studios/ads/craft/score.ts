/**
 * Scoring a hook without asking anybody: six questions a creative strategist asks, each answered from the words alone.
 * It cannot tell whether a line is good. It can tell why a line is likely to be scrolled past, and that is what it says.
 */
import { checkCompliance, type Awareness, type ComplianceFinding } from '@cutroom/core/marketing';
import type { Facts } from './facts';
import { conditionOf, isFreeLine, patternOf, type Condition } from './patterns';
import { countWords, keywords, overlap, sameLine, secondsToSay, upper } from './wording';

export interface HookText {
  patternId: string | null;
  verbal: string;
  onScreen: string;
  visual: string;
}

/** The first one weighs most: nobody hears the rest of a hook they scrolled past. */
export const PARTS = [
  { id: 'stop', label: 'Stops the thumb', max: 35, about: 'Do the first words break the pattern or open a question?' },
  { id: 'specific', label: 'Specific', max: 20, about: 'Real things, numbers and moments instead of adjectives.' },
  { id: 'viewer', label: 'Right viewer', max: 15, about: 'Do the people it is for know at once that it is for them?' },
  { id: 'spoken', label: 'Easy to say', max: 10, about: 'Short enough for one breath, in words people use.' },
  { id: 'layers', label: 'Adds up', max: 12, about: 'Voice, text on screen and first frame each say something different.' },
  { id: 'true', label: 'Believable', max: 8, about: 'Nothing that sounds invented, and nothing a platform would stop.' },
] as const;
export type PartId = (typeof PARTS)[number]['id'];

export interface ScoredPart {
  id: PartId;
  points: number;
  max: number;
  /** One clause that finishes "It …": what this part does well, or what is wrong with it. */
  note: string;
}

export interface HookScore {
  total: number;
  parts: ScoredPart[];
  reason: string;
  /** The change that would help most, when there is one worth making. */
  fix: { part: PartId; text: string } | null;
  issues: ComplianceFinding[];
  by: 'app' | 'claude';
}

interface Judged {
  id: PartId;
  points: number;
  max: number;
  good: string;
  bad: string;
}

const clamp = (n: number, max: number): number => Math.round(Math.min(max, Math.max(0, n)));
const MAX = Object.fromEntries(PARTS.map((p) => [p.id, p.max])) as Record<PartId, number>;
const judged = (id: PartId, points: number, good: string, bad: string): Judged => ({ id, points: clamp(points, MAX[id]), max: MAX[id], good, bad });

/** What gets a line heard, strongest first, and how to say so. */
const PULLS: [RegExp, number, string][] = [
  [/\b(?:stop(?:ped)?|don'?t (?:buy|do|use|touch|be|need)|never|quit|skip|nobody|no one|worst|wrong|overrated|shouldn'?t|sent .+ back|threw out|lost|returned|isn'?t for you|keep your money|can'?t (?:smell|taste|feel|hear)|the whole ad|get back to it)\b/i, 14, 'goes against what people expect'],
  [/\b(?:[Oo]ne thing|[Oo]ne question|the reason|[Gg]uess|until|[Tt]urns out|that'?s when|[Ll]et'?s (?:see|find out|start)|[Ww]hich one|third line|give it a second|[Hh]ang on|find out|the catch|in about \w+ seconds)\b|\b[Tt]his\b(?! (?:(?:pan|product|week|app|bag|one'?s|by hand|is (?:an?|the|our))\b|is [A-Z]))/, 13, 'opens a question'],
  [/^["“'‘]/, 11, 'starts in somebody\'s own voice'],
  [/^(?:okay,? )?(?:look|watch|go|say|read|guess|flip|cover|turn|listen|pick|see|tell me|take|scroll|wait|be honest|close your eyes)\b/i, 11, 'gives the viewer something to do'],
  [/^this one'?s for\b/i, 11, 'says at once who it is for'],
  [/\?/, 10, 'asks something people answer in their head'],
  [/\bfirst\b.*\bthen\b/i, 10, 'makes you wait for the next part'],
  [/^(?:so |okay,? )?(?:i|we|my|he|she|they|somebody)\b(?! (?:love|think you|am excited|are excited))/i, 9, 'starts in the middle of someone\'s story'],
  [/^\W?\s?\d|[$€£]\s?\d/, 8, 'leads with a number'],
  [/\b(?:but|instead|except|and (?:nobody|that|i|now)|because)\b|\.\s\w+[.?!]$/i, 6, 'turns halfway'],
];

const SLOW_START = /^(?:hi\b|hey\b|hello|welcome|introducing|meet (?:the|our|your)|discover|are you (?:tired|looking|ready|struggling|sick)|do you (?:want|struggle|ever)|have you ever wondered|did you know|in (?:a|this|today)|we(?:'re| are) (?:excited|proud|thrilled)|our (?:new|latest|brand|premium)|say goodbye|say hello|the (?:best|ultimate|perfect|future)|looking for|imagine|when it comes to|if you'?re looking)/i;
const WORN = /\b(?:game.?changer|changed my life|i was skeptical|i was sceptical|you need (?:to try )?this|obsessed|can'?t live without|must.have|run,? don'?t walk|holy grail|life.?hack|thank me later|you won'?t believe|revolutionary|next level|look no further|elevate your|unlock|say goodbye to|transform your|take your .+ to)\b/i;
const VAGUE = /\b(?:amazing|incredible|awesome|great|best|perfect|perfectly|ultimate|premium|quality|high.quality|innovative|unique|beautiful|solutions?|experience|journey|effortless(?:ly)?|seamless(?:ly)?|stunning|exclusive|advanced|superior|really good|so good|better than ever)\b/gi;
const MOMENT = /\b(?:morning|tonight|night|monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|june|july|august|september|october|november|december|weekend|weeks?|months?|years?|minutes?|seconds?|hours?|am|pm|noon|kitchen|drawer|counter|shelf|cupboard|bag|phone|box|desk|car|parking|shower|sink|table|label|receipt|office|bed|couch|sofa|door|closet|wardrobe|garage|store|shop|basket|bin|trash|landlord|roommate|sister|mom|mother|dad|boss|driver)\b/i;
const FIGURE = /\d|\b(?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|half|twice|thirty|forty)\b/i;
const STIFF = /\b(?:do not|does not|is not|are not|cannot|will not|it is|you are|i am|we are|that is|there is)\b/i;
const STILL_LIFE = /\b(?:logo|title card|text on (?:a )?(?:white|black)|white background|product shot)\b/i;

export interface ScoreContext {
  facts: Facts;
  awareness: Awareness;
  platforms: readonly string[];
}

const COLD: ReadonlySet<Awareness> = new Set(['unaware', 'problem']);
/** Short terms have to be there completely: "pan" alone is not "the Halden pan". */
const mentions = (text: string, terms: (string | undefined)[]): boolean => terms.some((term) => term && overlap(term, text) >= (keywords(term).length <= 2 ? 1 : 0.5));

/** Which line of the pattern this still is, or -1 once it has been rewritten. */
function lineOf({ patternId, verbal }: HookText): number {
  const alike = (patternOf(patternId)?.verbal ?? []).map((t) => overlap(t.replace(/\{\w+\}/g, ''), verbal));
  const best = Math.max(0, ...alike);
  return best >= 0.6 ? alike.indexOf(best) : -1;
}

export function hookIssues(hook: HookText, platforms: readonly string[]): ComplianceFinding[] {
  return checkCompliance([{ text: hook.verbal, where: 'Voice' }, { text: hook.onScreen, where: 'Text on screen' }], platforms);
}

/** The line of its pattern that it is, or all of them once the words have been rewritten. */
const linesOf = (hook: HookText): number[] => (lineOf(hook) >= 0 ? [lineOf(hook)] : (patternOf(hook.patternId)?.verbal ?? []).map((_, i) => i));

/** Whether its words need nobody in particular and no proof in the picture. Rewritten ones get the benefit of the doubt when the pattern has such a line. */
export const isFree = (hook: HookText, facts: Facts): boolean => !patternOf(hook.patternId) || linesOf(hook).some((line) => isFreeLine(hook.patternId!, line, facts));

export function hookCondition(hook: HookText, facts: Facts): Condition | null {
  // Rewritten words may say anything, so the strictest condition of the pattern stands.
  const all = linesOf(hook).map((line) => conditionOf(hook.patternId, line, facts)).filter((c) => c !== null);
  return all.find((c) => c.by === 'business') ?? all.find((c) => c.by === 'person') ?? all[0] ?? null;
}

function stopping({ verbal, patternId }: HookText): Judged {
  const line = verbal.trim();
  const pulls = PULLS.filter(([test]) => test.test(line));
  const slow = SLOW_START.test(line);
  const worn = WORN.exec(line)?.[0];
  const points = 8 + pulls.slice(0, 3).reduce((sum, [, n], i) => sum + n * [1, 0.6, 0.3][i]!, 0) + (patternOf(patternId) ? 4 : 0) - (slow ? 18 : 0) - (worn ? 16 : 0) - (line.match(/!/g)?.length ?? 0) * 3;
  const bad = !line ? 'has no spoken line' : slow ? 'opens like an advert' : worn ? `leans on a worn-out phrase ("${worn.toLowerCase()}")` : pulls.length ? 'could open stronger' : 'gives no reason to wait for the next line';
  return judged('stop', line ? points : 0, pulls[0]?.[2] ?? 'starts mid-thought', bad);
}

function specific({ verbal, onScreen }: HookText, facts: Facts): Judged {
  const both = `${verbal} ${onScreen}`;
  const { pain, outcome, competitor, ingredient, objection, price } = facts.slots;
  const own = [...pain, ...outcome, ...competitor, ...ingredient, ...objection, ...price, ...facts.language, ...facts.quotes.map((q) => q.text), ...facts.benefits, ...facts.features, facts.offer, ...['senserun', 'maderun', 'agift', 'unitprice', 'crowd'].flatMap((slot) => facts.known[slot] ?? [])];
  const vague = [...new Set((both.match(VAGUE) ?? []).map((w) => w.toLowerCase()))];
  const said = mentions(verbal, own);
  const real = said || mentions(both, own);
  const figure = FIGURE.test(both);
  const moment = MOMENT.test(both);
  const points = 5 + (said ? 9 : real ? 5 : 0) + (figure ? 3 : 0) + (moment ? 3 : 0) - vague.length * 4;
  const good = real && figure ? 'names the real thing with a number on it' : real ? 'names the real thing' : figure ? 'has a number to hold on to' : 'puts you in a real moment';
  return judged('specific', points, good, vague.length ? `says "${vague[0]}" where a detail should be` : real ? 'leaves the details to the text on screen' : 'could be about any product');
}

function viewer({ verbal, onScreen, patternId }: HookText, { facts, awareness }: ScoreContext): Judged {
  const both = `${verbal} ${onScreen}`;
  const cold = COLD.has(awareness);
  const named = facts.product === 'it' ? [] : [facts.product];
  // Whoever looks for a present wants to see one, with its price, however little they know about it.
  const present = mentions(both, facts.known.agift ?? []);
  const spotted = present || mentions(both, [...facts.slots.audience, ...facts.slots.pain, ...facts.language]) || (cold && /\b(?:you|yours?|you'?re|you'?ve)\b/i.test(verbal));
  const weighs = mentions(both, [...named, ...facts.slots.objection, facts.offer, facts.guarantee?.text, ...facts.quotes.map((q) => q.text), ...facts.slots.competitor]) || /[$€£]\s?\d/.test(both);
  const pattern = patternOf(patternId);
  const fits = !pattern || pattern.awareness.includes(awareness);
  const early = cold && !present && (mentions(verbal, named) || /[$€£]\s?\d/.test(verbal));
  const points = 6 + (cold ? (spotted ? 6 : 0) : (weighs ? 5 : 0) + (spotted ? 2 : 0)) + (fits ? 3 : -3) - (early ? 5 : 0);
  const good = cold ? 'speaks straight to the right person' : spotted && !weighs ? 'names the problem they came with' : 'gives a buyer something to weigh up';
  return judged('viewer', points, good, early ? 'talks about the product before they know they need it' : !fits ? 'suits people at another stage' : cold ? 'does not say who it is for' : 'gives a buyer nothing to weigh up');
}

function spoken({ verbal }: HookText): Judged {
  const words = countWords(verbal);
  const long = verbal.split(/\s+/).find((w) => w.replace(/[^\p{L}]/gu, '').length > 12);
  const stiff = STIFF.exec(verbal)?.[0];
  const points = (words <= 9 ? 10 : words <= 13 ? 9 : words <= 16 ? 7 : words <= 20 ? 5 : words <= 25 ? 3 : 1) - (words < 3 ? 2 : 0) - (long ? 2 : 0) - (stiff ? 2 : 0) - (/[():;]| - | – /.test(verbal) ? 1 : 0);
  const bad = !words ? 'has nothing to say aloud' : words > 13 ? `takes ${secondsToSay(verbal)} seconds to say` : stiff ? `sounds written ("${stiff}")` : long ? `trips over "${long.replace(/[^\p{L}-]/gu, '')}"` : 'is hard to say in one breath';
  return judged('spoken', words ? points : 0, words <= 9 ? 'is out in one breath' : 'is easy to say', bad);
}

function layers({ verbal, onScreen, visual }: HookText): Judged {
  const text = onScreen.trim();
  const words = countWords(text);
  const same = sameLine(text) === sameLine(verbal) || Math.max(overlap(text, verbal), keywords(verbal).length > 2 ? overlap(verbal, text) : 0) > 0.6;
  const frame = visual.trim();
  const still = STILL_LIFE.test(frame);
  const points = (text ? 4 + (words <= 9 ? 1 : 0) + (same ? -1 : 3) : 0) + (frame ? 2 + (countWords(frame) >= 5 && !still ? 2 : 0) : 0);
  const bad = !text ? 'says nothing to people watching without sound' : same ? 'shows the same words it says' : words > 9 ? `puts ${words} words on screen, too many to read in time` : !frame ? 'has no first frame yet' : still ? 'opens on a still product shot' : 'could do more with the first frame';
  return judged('layers', points, 'gives voice, text and picture a job each', bad);
}

function believable(hook: HookText, { facts }: ScoreContext, issues: ComplianceFinding[]): Judged {
  const blocked = issues.find((i) => i.severity === 'block');
  const condition = hookCondition(hook, facts);
  const risk = condition ? { shot: 1, person: 2, business: 3 }[condition.by] : 0;
  const points = 8 - (blocked ? 8 : 0) - Math.min(4, issues.filter((i) => i.severity === 'warn').length * 2) - risk;
  const bad = blocked ? `could get the ad rejected ("${blocked.match}")` : issues.length ? `needs proof for "${issues[0]!.match}"` : condition ? { shot: 'has to be shown for real', person: 'has to come from someone who lived it', business: 'has to be true for your business' }[condition.by] : 'makes a claim someone will question';
  return judged('true', points, 'claims nothing you would have to defend', bad);
}

const FIXES: Record<PartId, string> = {
  stop: 'Cut straight to the strange, wrong or unfinished part. Drop any greeting.',
  specific: 'Swap one general word for a thing you could film, a number or a time of day.',
  viewer: 'Name the problem or the habit these people have.',
  spoken: 'Say it aloud and cut everything you ran out of breath on.',
  layers: 'Use the text on screen for what the voice leaves out: who it is for, the price, the number.',
  true: 'Say only what you can show, or put the proof on screen.',
};

const strength = (p: Pick<ScoredPart, 'points' | 'max'>): number => p.points / p.max;
const FINE = 0.7;

/** One sentence: the best thing about it, and what holds it back. */
function sentence(parts: Judged[]): string {
  const ranked = [...parts].sort((a, b) => strength(b) - strength(a));
  // Being short and harmless is only worth a mention when nothing better can be said.
  const strong = ranked.filter((p) => strength(p) >= FINE);
  const telling = [...strong.filter((p) => ['stop', 'specific', 'viewer'].includes(p.id)), ...strong.filter((p) => ['layers', 'spoken'].includes(p.id))];
  const weak = ranked.at(-1)!;
  if (strength(weak) < FINE) return upper(telling[0] ? `${telling[0].good}, but ${weak.bad}.` : `${weak.bad}.`);
  return upper(`${telling[0]!.good}${telling[1] ? ` and ${telling[1].good}` : ''}.`);
}

export function scoreHook(hook: HookText, context: ScoreContext): HookScore {
  const issues = hookIssues(hook, context.platforms);
  const all = [stopping(hook), specific(hook, context.facts), viewer(hook, context), spoken(hook), layers(hook), believable(hook, context, issues)];
  const parts = all.map(({ good, bad, ...p }) => ({ ...p, note: strength(p) >= FINE ? good : bad }));
  const weakest = [...parts].sort((a, b) => strength(a) - strength(b))[0]!;
  return {
    total: parts.reduce((sum, p) => sum + p.points, 0), parts, reason: sentence(all), issues, by: 'app',
    fix: strength(weakest) < FINE ? { part: weakest.id, text: FIXES[weakest.id] } : null,
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Claude's judgement, kept in the hook's own note so it survives saving and undo

/** "Reads like a dare. [31 15 12 8 11 7]" */
export const packNote = (reason: string, points: number[]): string => `${reason.trim()} [${points.map((p) => Math.round(p)).join(' ')}]`;

export function unpackNote(note: string): { reason: string; points: number[] | null } {
  const found = /\s*\[(\d+(?: \d+)*)\]\s*$/.exec(note);
  const points = found?.[1]!.split(' ').map(Number);
  return { reason: found ? note.slice(0, found.index).trim() : note, points: points?.length === PARTS.length ? points : null };
}

/** The score to show: Claude's while the words are the ones it judged, else the app's own. */
export function scoreOf(hook: HookText & { score: number | null; scoreNote: string }, context: ScoreContext): HookScore {
  const own = scoreHook(hook, context);
  if (hook.score === null) return own;
  const { reason, points } = unpackNote(hook.scoreNote);
  const parts = own.parts.map((part, i) => (points ? { ...part, points: clamp(points[i]!, part.max) } : part));
  return { ...own, total: Math.round(hook.score), parts, reason: reason || own.reason, by: 'claude' };
}
