/** The hook library as the studio uses it: which patterns suit which product, and what has to be true before a line may run. */
import { HOOKS, type HookFamily, type HookPattern } from '@cutroom/core/marketing';
import type { Facts, ProductKind } from './facts';
import { BEHIND_OWN, OWN } from './own';

export const PATTERNS: HookPattern[] = [...OWN, ...HOOKS.filter((h) => h.modes.includes('ad'))];
const byId = new Map(PATTERNS.map((p) => [p.id, p]));
export const patternOf = (id: string | null): HookPattern | undefined => (id ? byId.get(id) : undefined);

/** Whether its lines are offered without being asked for: they are made of what was typed, with nobody and nothing invented around it. */
export const isOffered = (patternId: string): boolean => patternId in BEHIND_OWN;

export const FAMILY_NAMES: Record<HookFamily, string> = {
  negative: 'Warning', curiosity: 'Curiosity', contrarian: 'Against the grain', callout: 'Call out the viewer', question: 'Question', proof: 'Proof', demo: 'Demo', story: 'Story',
  comparison: 'Comparison', authority: 'Expert', listicle: 'List', offer: 'Offer', visual: 'Striking picture', trend: 'Native format',
};

// ---------------------------------------------------------------------------------------------------------------------
// What has to be true

/**
 * What stands behind each line of a pattern, one letter per line:
 * a - anyone can say it; s - the camera has to show it really happening; p - the speaker has to have lived it;
 * b - it is a fact about the business; x - only fits particular products or stories.
 */
type Letter = 'a' | 's' | 'p' | 'b' | 'x';
export const BEHIND: Record<string, [string, string?]> = {
  ...BEHIND_OWN,
  'stop-the-habit': ['apa', 'The next line has to name the one thing to stop.'],
  'dont-buy-yet': ['aaa', 'Name who should not buy it, and mean it.'],
  'sent-it-back': ['ppp', 'Only if the person on camera really sent one back.'],
  'worst-advice': ['ppp', 'Only if the speaker was really told this.'],
  'i-quit-it': ['ppp', 'Only if the speaker really stopped using it.'],
  'hidden-detail': ['sss', 'Point at a detail that is really there and really does something.'],
  'unfinished-action': ['sxs', 'The real thing has to happen in the shot.'],
  'odd-object': ['app', 'Only if someone really asked, or paid that.'],
  'guess-the-price': ['apa', 'Only if she really guessed.'],
  'cold-open-payoff': ['xxx', 'Cut it from a real recording.'],
  'overrated-thing': ['pap', 'Only if the speaker used it for real.'],
  'the-opposite': ['pxa', 'It has to be the right way to use this product.'],
  'saved-tip-tested': ['ppp', 'Run the test first, then say this.'],
  'boring-answer': ['aaa'],
  'right-now-scene': ['aaa'],
  'go-get-yours': ['axx', 'They have to find something when they look.'],
  'job-callout': ['sab', 'Show something only they would know, and only if it was really made for them.'],
  'not-for-you': ['aaa'],
  'you-do-this-too': ['aaa'],
  'how-long-since': ['aax'],
  'which-one': ['sss', 'You need both in the frame, and the answer has to be true.'],
  'what-did-it-cost': ['ppp', 'Add up real receipts first.'],
  'fair-trade': ['aaa'],
  'number-first': ['bbb', 'Use the real number, and keep a screenshot of it.'],
  'day-counter': ['sss', 'Film on every day you show.'],
  'third-person-proof': ['ppp', 'Only if this person really said or did it.'],
  'one-star-review': ['bbb', 'Use a real review, with the name blurred.'],
  'the-empties': ['ppp', 'Only if the speaker really finished them.'],
  'order-history': ['ppp', 'Show a real order history.'],
  'blind-swap': ['ppp', 'The swap has to really happen.'],
  'mid-action': ['sxx', 'Half done on camera, for real.'],
  'stress-test': ['sss', 'Do the test on camera, and show the damage too.'],
  'side-by-side-race': ['sss', 'Both have to start at the same second.'],
  'one-take-timer': ['sss', 'One take, with the timer in the frame.'],
  'cut-it-open': ['sss', 'You need one to cut open.'],
  'watch-my-cursor': ['sss', 'A real recording of the real product.'],
  'in-medias-res': ['xxp', 'Only if it really happened to the speaker.'],
  confession: ['ppp', 'Only if the speaker really did.'],
  'almost-quit': ['bbb', 'Only your own story, with your own number.'],
  'the-phone-call': ['bpb', 'Only if that call really happened.'],
  'bad-prototype': ['bbb', 'Show a real early version.'],
  'price-next-to-price': ['bss', 'The other price has to be real and current.'],
  'same-spec': ['bbb', 'Only if both labels really say the same.'],
  'bought-both': ['ppp', 'Buy both, and use both.'],
  'divide-it': ['apa', 'Do the sum out loud, with their real number.'],
  'expensive-one-lost': ['ppp', 'Only after a test it really lost.'],
  'mom-vs-me': ['sss', 'You need both ways on camera.'],
  'years-on-the-job': ['ppp', 'Only said by someone who does this job.'],
  'the-one-i-took-home': ['ppp', 'Only said by someone who tests or sells these.'],
  'label-read': ['bba', 'It has to be on the label.'],
  'teacher-correct': ['xxp', 'Only if the speaker really teaches this.'],
  'used-to-sell-it': ['ppp', 'Only said by someone who really worked there.'],
  'one-bad-reason': ['bbb', 'Name a real flaw, not a compliment in disguise.'],
  'worst-to-best': ['ppa', 'Only if the speaker really tried them.'],
  'mistake-you-make': ['apa', 'You need three real mistakes.'],
  'wish-the-listing-said': ['aaa'],
  'price-reveal': ['aaa', 'The same price has to be on the page.'],
  'set-math': ['bbb', 'Only if you sell a set, and it is cheaper.'],
  'real-deadline': ['bbb', 'Only with a real end date, shown on the page too.'],
  'back-in-stock': ['bbb', 'Only if it was really sold out.'],
  'we-fixed-it': ['bbb', 'Only if something really changed.'],
  'made-too-many': ['bbb', 'Only if that is really why it is cheaper.'],
  'wrong-place': ['sss', 'Really put it there.'],
  'perfect-landing': ['sss', 'Drop it for real.'],
  'just-the-sound': ['sss', 'Record the real sound, up close.'],
  'match-cut': ['sss', 'Same object, same spot in the frame, twice.'],
  'a-years-worth': ['sss', 'The pile has to be a real year of it.'],
  'pov-scene': ['aaa'],
  'comment-reply': ['bbb', 'Use a comment somebody really left.'],
  'plain-note': ['aaa'],
  'two-characters': ['aaa'],
  'street-mic': ['sxs', 'Real people, real answers, with their consent.'],
  'green-screen-source': ['bbb', 'Show a real source that really says so.'],
  'voice-note': ['aaa'],
  'talk-over-task': ['aaa'],
};

/** Offers and launches the product details already mention make the matching lines true. */
const PROVEN: Record<string, RegExp> = {
  'set-math': /\b(?:set|bundle|kit|pack of|buy \d|\d for)\b/i,
  'real-deadline': /\b(?:until|ends?|through|by (?:mon|tue|wed|thu|fri|sat|sun|\w+ \d)|this week(?:end)?|today only|tonight|last days?)\b/i,
  'back-in-stock': /\b(?:back in stock|restock(?:ed)?|wait(?:ing )?list|sold out)\b/i,
  'we-fixed-it': /\b(?:new version|redesigned|improved|updated|v2|version (?:2|two)|second generation|now with)\b/i,
  'made-too-many': /\b(?:clearance|overstock|surplus|end of (?:line|season)|old (?:box|packaging))\b/i,
};

export interface Condition {
  /** Who can vouch for it: the picture, the person speaking, or the business. */
  by: 'shot' | 'person' | 'business';
  text: string;
}

function letterOf(patternId: string, line: number, facts: Facts): Letter {
  const letter = (BEHIND[patternId]?.[0][line] ?? 'a') as Letter;
  if (letter !== 'b') return letter;
  if (PROVEN[patternId]?.test(`${facts.offer} · ${facts.features.join(' · ')}`)) return 'a';
  if (patternId === 'number-first') return line === 0 && facts.reviews ? 'a' : 'x';
  return letter;
}

/** What has to be true before this line may run, or null when anyone can say it. For lines written by hand, the pattern's strictest line counts. */
export function conditionOf(patternId: string | null, line: number, facts: Facts): Condition | null {
  if (!patternId) return null;
  const letter = letterOf(patternId, Math.max(0, line), facts);
  const by = ({ s: 'shot', p: 'person', b: 'business' } as const)[letter as 's' | 'p' | 'b'];
  return by ? { by, text: BEHIND[patternId]?.[1] ?? 'Only if this is true.' } : null;
}

/** What to keep in mind with a pattern, whichever line is used. */
export const ruleOfPattern = (patternId: string): string | null => BEHIND[patternId]?.[1] ?? null;

/** Anybody can say it, over any picture. */
export const isFreeLine = (patternId: string, line: number, facts: Facts): boolean => letterOf(patternId, line, facts) === 'a';

// ---------------------------------------------------------------------------------------------------------------------
// Which products a pattern suits

const PHYSICAL = new Set(('sent-it-back hidden-detail unfinished-action odd-object guess-the-price go-get-yours how-long-since which-one third-person-proof blind-swap mid-action stress-test side-by-side-race cut-it-open price-next-to-price bought-both '
  + 'mom-vs-me the-one-i-took-home wish-the-listing-said set-math back-in-stock made-too-many wrong-place perfect-landing just-the-sound match-cut a-years-worth pov-scene').split(' '));
const USED_UP = new Set(['the-empties', 'label-read', 'same-spec', 'order-history']);

export function suits(patternId: string, kind: ProductKind): boolean {
  if (patternId === 'watch-my-cursor') return kind === 'software';
  if (USED_UP.has(patternId)) return kind === 'consumable';
  return !PHYSICAL.has(patternId) || kind === 'thing' || kind === 'consumable';
}

// ---------------------------------------------------------------------------------------------------------------------
// Figures

/**
 * A line may need a number or a time nobody has given. A joke can carry any figure; a statement gets one that promises
 * nothing ("a few"). Whatever is not listed here stays out until the person fills it in.
 */
export const HARMLESS: Record<string, Partial<Record<'number' | 'time', string>>> = {
  'odd-object/1': { number: '3' },
  'you-do-this-too/2': { number: '12' },
  'perfect-landing/0': { number: '9' },
  'how-long-since/0': { time: 'two years' },
  'fair-trade/2': { time: 'an hour' },
  'worst-to-best/1': { number: 'a few' },
  'years-on-the-job/0': { number: 'a lot' },
  'almost-quit/0': { number: 'a few' },
};
/** Reads well in every other line: "It's been a while.", "after a while of owning it". */
export const SOME_TIME = 'a while';
