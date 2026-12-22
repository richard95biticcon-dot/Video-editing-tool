/**
 * Scoring a hook without asking anybody: six questions a creative strategist asks, each answered from the words alone.
 * It cannot tell whether a line is good. It can tell why a line is likely to be scrolled past, and that is what it says.
 */
import type { AwarenessStage } from '@cutroom/core';
import { checkCompliance, type ComplianceFinding } from '@cutroom/core/marketing';
import type { Facts } from './facts';
import { conditionOf, patternOf } from './patterns';
import { countWords, keywords, overlap, sameLine, secondsToSay } from './wording';

export interface HookText {
  patternId: string | null;
  verbal: string;
  onScreen: string;
  visual: string;
}

export const PARTS = [
  { id: 'stop', label: 'Stops the thumb', max: 25, about: 'Whether the first words break the pattern or open a question.' },
  { id: 'specific', label: 'Specific', max: 20, about: 'Real things, numbers and moments instead of adjectives.' },
  { id: 'viewer', label: 'Right viewer', max: 15, about: 'Whether the people it is for know at once that it is for them.' },
  { id: 'spoken', label: 'Easy to say', max: 15, about: 'Short enough for one breath, in words people use.' },
  { id: 'layers', label: 'Adds up', max: 15, about: 'Voice, text on screen and first frame each say something different.' },
  { id: 'true', label: 'Believable', max: 10, about: 'Nothing that sounds invented, and nothing a platform would stop.' },
] as const;
export type PartId = (typeof PARTS)[number]['id'];

export interface ScoredPart {
  id: PartId;
  points: number;
  max: number;
  /** One clause, for a sentence: "opens a question". */
  note: string;
}

export interface HookScore {
  total: number;
  parts: ScoredPart[];
  reason: string;
  /** The change that would help most, when there is one worth making. */
  fix: string | null;
  issues: ComplianceFinding[];
  by: 'app' | 'claude';
}

const clamp = (n: number, max: number): number => Math.round(Math.min(max, Math.max(0, n)));

/** What gets a line heard, strongest first. The label finishes the sentence "It …". */
const PULLS: [RegExp, number, string][] = [
  [/^(?:please )?(?:stop|don'?t|never|quit|skip)\b|\b(?:nobody|no one|never|worst|wrong|overrated|shouldn'?t|sent .+ back|threw out|quit|lost)\b/i, 9, 'goes against what people expect'],
  [/\b(?:one thing|one question|the reason|guess|until|turns out|that'?s when|you'?ll see|let'?s (?:see|find out)|which one|third line|give it a second|hang on|find out|the catch|in about ten seconds)\b|\bthis\b(?!.*\bis (?:a|the|our)\b)/i, 8, 'opens a question'],
  [/^["“'‘]/, 7, 'starts in somebody\'s own voice'],
  [/^(?:okay,? )?(?:look|watch|go|say|read|guess|flip|cover|turn|listen|pick|see|tell me|take|scroll|wait|be honest)\b/i, 7, 'gives the viewer something to do'],
  [/\?/, 6, 'asks something people answer in their head'],
  [/^(?:so |okay,? )?(?:i|we|my|he|she|they)\b(?! (?:love|think you|am excited|are excited))/i, 6, 'starts in the middle of someone\'s story'],
  [/\b(?:but|instead|except|and (?:nobody|that|i|now)|because)\b|\.\s\w+[.?!]$/i, 4, 'turns halfway'],
  [/^\W?\s?\d|[$€£]\s?\d/, 5, 'leads with a number'],
];

const SLOW_START = /^(?:hi\b|hey\b|hello|welcome|introducing|meet (?:the|our|your)|discover|are you (?:tired|looking|ready|struggling|sick)|do you (?:want|struggle|ever)|have you ever wondered|did you know|in (?:a|this|today)|we(?:'re| are) (?:excited|proud|thrilled)|our (?:new|latest|brand)|say goodbye|say hello|the (?:best|ultimate|perfect|future)|looking for|imagine|when it comes to|if you'?re looking)/i;
const WORN = /\b(?:game.?changer|changed my life|i was skeptical|i was sceptical|you need (?:to try )?this|obsessed|can'?t live without|must.have|run,? don'?t walk|holy grail|life.?hack|thank me later|you won'?t believe|revolutionary|next level|look no further|elevate your|unlock|say goodbye to|transform your|take your .+ to)\b/i;
const VAGUE = /\b(?:amazing|incredible|awesome|great|best|perfect|perfectly|ultimate|premium|quality|high.quality|innovative|unique|beautiful|solution|solutions|experience|journey|effortless(?:ly)?|seamless(?:ly)?|stunning|exclusive|advanced|superior|really good|so good|better than ever)\b/gi;
const MOMENT = /\b(?:morning|tonight|night|monday|tuesday|wednesday|thursday|friday|saturday|sunday|weekend|week|month|year|minutes?|seconds?|hours?|am|pm|noon|kitchen|drawer|counter|shelf|cupboard|bag|phone|box|desk|car|parking|shower|sink|table|label|receipt|office|bed|couch|sofa|door|closet|wardrobe|garage|store|shop|basket|bin|trash|landlord|roommate|sister|mom|mother|dad|boss|driver)\b/i;
const STIFF = /\b(?:do not|does not|is not|are not|cannot|will not|it is|you are|i am|we are|that is|there is)\b/i;
const STILL_LIFE = /\b(?:logo|title card|text on (?:a )?(?:white|black)|white background|product shot)\b/i;

export interface ScoreContext {
  facts: Facts;
  awareness: AwarenessStage;
  platforms: readonly string[];
}

const COLD: ReadonlySet<AwarenessStage> = new Set(['unaware', 'problem']);
const mentions = (text: string, terms: string[]): boolean => terms.some((term) => overlap(term, text) >= 0.5);
/** Which line of the pattern this is, or -1 once it has been rewritten. */
function lineOf({ patternId, verbal }: HookText, facts: Facts): number {
  const templates = patternOf(patternId)?.verbal ?? [];
  const words = keywords(verbal);
  const alike = templates.map((t) => overlap(t.replace(/\{\w+\}/g, ''), verbal) * (words.length ? 1 : 0));
  const best = Math.max(0, ...alike);
  return best >= 0.6 ? alike.indexOf(best) : templates.findIndex((_, i) => conditionOf(patternId, i, facts) !== null);
}

export function hookIssues(hook: HookText, platforms: readonly string[]): ComplianceFinding[] {
  return checkCompliance([{ text: hook.verbal, where: 'Voice' }, { text: hook.onScreen, where: 'Text on screen' }], platforms);
}

export const hookCondition = (hook: HookText, facts: Facts) => conditionOf(hook.patternId, lineOf(hook, facts), facts);

function stopping({ verbal, patternId }: HookText): ScoredPart {
  const line = verbal.trim();
  const pulls = PULLS.filter(([test]) => test.test(line));
  const slow = SLOW_START.test(line);
  const worn = WORN.exec(line)?.[0];
  let points = 7 + pulls.slice(0, 3).reduce((sum, [, n], i) => sum + n * [1, 0.7, 0.4][i]!, 0) + (patternOf(patternId) ? 3 : 0);
  if (slow) points -= 10;
  if (worn) points -= 9;
  points -= (line.match(/!/g)?.length ?? 0) * 2;
  const note = !line ? 'has no spoken line' : slow ? 'opens like an advert' : worn ? `leans on a worn-out phrase ("${worn}")` : (pulls[0]?.[2] ?? 'opens flat');
  return { id: 'stop', points: line ? clamp(points, 25) : 0, max: 25, note };
}

function specific({ verbal, onScreen }: HookText, facts: Facts): ScoredPart {
  const both = `${verbal} ${onScreen}`;
  const own = [...facts.slots.pain, ...facts.slots.outcome, ...facts.slots.competitor, ...facts.slots.ingredient, ...facts.slots.objection, ...facts.language, ...facts.quotes.map((q) => q.text), ...facts.benefits];
  const vague = [...new Set((both.match(VAGUE) ?? []).map((w) => w.toLowerCase()))];
  const real = mentions(verbal, own);
  const figure = /\d|\b(?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|half|twice|thirty|forty)\b/i.test(both);
  const moment = MOMENT.test(both);
  const points = 7 + (real ? 7 : 0) + (figure ? 4 : 0) + (moment ? 4 : 0) + (mentions(onScreen, own) || /\d/.test(onScreen) ? 2 : 0) - vague.length * 4;
  const note = vague.length ? `says "${vague[0]}" where a detail should be` : real && figure ? 'names the real thing and puts a number on it' : real ? 'names the real thing' : figure ? 'has a number to hold on to' : moment ? 'puts you in a real moment' : 'could be about any product';
  return { id: 'specific', points: clamp(points, 20), max: 20, note };
}

function viewer({ verbal, onScreen, patternId }: HookText, { facts, awareness }: ScoreContext): ScoredPart {
  const both = `${verbal} ${onScreen}`;
  const cold = COLD.has(awareness);
  const spotted = mentions(both, [...facts.slots.audience, ...facts.slots.pain, ...facts.language]) || (cold && /\b(?:you|your|yours|you'?re|you'?ve)\b/i.test(verbal));
  const known = mentions(both, [facts.product, ...facts.slots.objection, facts.offer, facts.guarantee?.text ?? '', ...facts.quotes.map((q) => q.text), ...facts.slots.competitor].filter(Boolean)) || /[$€£]\s?\d/.test(both);
  const pattern = patternOf(patternId);
  const fits = !pattern || pattern.awareness.includes(awareness);
  const early = cold && (mentions(verbal, [facts.product]) && facts.product !== 'it' || /[$€£]\s?\d/.test(verbal));
  const points = 6 + (cold ? (spotted ? 6 : 0) : (known ? 5 : 0) + (spotted ? 2 : 0)) + (fits ? 3 : -3) - (early ? 5 : 0);
  const note = early ? 'talks about the product to people who do not know they need it' : !fits ? 'suits people at another stage' : cold ? (spotted ? 'speaks straight to the right person' : 'does not say who it is for') : known ? 'speaks to people who are already comparing' : 'gives a buyer nothing to weigh up';
  return { id: 'viewer', points: clamp(points, 15), max: 15, note };
}

function spoken({ verbal }: HookText): ScoredPart {
  const words = countWords(verbal);
  const seconds = secondsToSay(verbal);
  const long = verbal.split(/\s+/).find((w) => w.replace(/[^\p{L}]/gu, '').length > 12);
  const stiff = STIFF.exec(verbal)?.[0];
  const points = (words <= 13 ? 15 : words <= 16 ? 12 : words <= 19 ? 9 : words <= 24 ? 5 : 2) - (words < 3 ? 3 : 0) - (long ? 2 : 0) - (stiff ? 2 : 0) - (/[():;]| - | – /.test(verbal) ? 2 : 0);
  const note = !words ? 'has nothing to say aloud' : words > 16 ? `takes ${seconds} seconds to say` : stiff ? `sounds written ("${stiff}")` : long ? `trips over "${long}"` : words <= 9 ? 'is out in one breath' : 'is easy to say';
  return { id: 'spoken', points: words ? clamp(points, 15) : 0, max: 15, note };
}

function layers({ verbal, onScreen, visual }: HookText): ScoredPart {
  const text = onScreen.trim();
  const words = countWords(text);
  const same = sameLine(text) === sameLine(verbal) || Math.max(overlap(text, verbal), keywords(verbal).length > 2 ? overlap(verbal, text) : 0) > 0.6;
  const frame = visual.trim();
  const still = STILL_LIFE.test(frame);
  const points = (text ? 5 + (words <= 9 ? 2 : 0) + (same ? -1 : 3) : 0) + (frame ? 3 + (countWords(frame) >= 5 && !still ? 2 : 0) : 0);
  const note = !text ? 'says nothing to people watching without sound' : same ? 'shows the same words it says' : words > 9 ? `puts ${words} words on screen, too many to read in time` : !frame ? 'has no first frame yet' : still ? 'opens on a still product shot' : 'gives voice, text and picture a job each';
  return { id: 'layers', points: clamp(points, 15), max: 15, note };
}

function believable(hook: HookText, { facts }: ScoreContext, issues: ComplianceFinding[]): ScoredPart {
  const blocked = issues.find((i) => i.severity === 'block');
  const condition = hookCondition(hook, facts);
  const risk = condition ? { shot: 1, person: 2, business: 3 }[condition.by] : 0;
  const points = 10 - (blocked ? 9 : 0) - Math.min(5, issues.filter((i) => i.severity === 'warn').length * 3) - risk;
  const note = blocked ? `could get the ad rejected ("${blocked.match}")` : issues.length ? `needs proof for "${issues[0]!.match}"` : condition ? { shot: 'has to be shown for real', person: 'has to come from someone who lived it', business: 'has to be true for your business' }[condition.by] : 'claims nothing you would have to defend';
  return { id: 'true', points: clamp(points, 10), max: 10, note };
}

const FIXES: Record<PartId, string> = {
  stop: 'Cut straight to the strange, wrong or unfinished part. Drop any greeting.',
  specific: 'Swap one general word for a thing you could film, a number or a time of day.',
  viewer: 'Name the problem or the habit these people have.',
  spoken: 'Say it aloud and cut everything you ran out of breath on.',
  layers: 'Use the text on screen for what the voice leaves out: who it is for, the price, the number.',
  true: 'Say only what you can show, or put the proof on screen.',
};

const upperFirst = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** One sentence: the best thing about it, and what holds it back. */
function sentence(parts: ScoredPart[]): string {
  const ranked = [...parts].sort((a, b) => b.points / b.max - a.points / a.max);
  // "Claims nothing" is only worth a mention when nothing better can be said.
  const best = ranked.find((p) => p.id !== 'true' && p.id !== 'spoken' && p.points / p.max >= 0.6) ?? ranked[0]!;
  const worst = ranked.at(-1)!;
  if (worst.points / worst.max >= 0.75 || worst.id === best.id) {
    const second = ranked.find((p) => p.id !== best.id && p.id !== 'true');
    return `${upperFirst(best.note)}${second ? ` and ${second.note}` : ''}.`;
  }
  return best.points / best.max < 0.5 ? `${upperFirst(worst.note)}.` : `${upperFirst(best.note)}, but ${worst.note}.`;
}

export function scoreHook(hook: HookText, context: ScoreContext): HookScore {
  const issues = hookIssues(hook, context.platforms);
  const parts = [stopping(hook), specific(hook, context.facts), viewer(hook, context), spoken(hook), layers(hook), believable(hook, context, issues)];
  const total = parts.reduce((sum, p) => sum + p.points, 0);
  const weakest = [...parts].sort((a, b) => a.points / a.max - b.points / b.max)[0]!;
  return { total, parts, reason: sentence(parts), fix: weakest.points / weakest.max < 0.75 ? FIXES[weakest.id] : null, issues, by: 'app' };
}

// ---------------------------------------------------------------------------------------------------------------------
// Claude's judgement, kept in the hook's own note so it survives saving and undo

/** "Reads like a dare. [22 15 12 14 13 9]" */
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
