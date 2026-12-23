/** Which arguments this product can make today: every angle of the library, checked against what is known about the product. */
import type { Product } from '@cutroom/core';
import { ANGLES, type Angle, type Awareness } from '@cutroom/core/marketing';
import { fill, mechanismIn, type Facts } from './facts';
import type { ProductField } from './fields';
import { countWords, lower, upper } from './wording';

export const STAGES: { id: Awareness; name: string; about: string; seconds: string }[] = [
  { id: 'unaware', name: 'Unaware', about: 'They do not know there is a problem. Open on a scene they recognise; the product comes late, the price not at all.', seconds: '30 to 60 s' },
  { id: 'problem', name: 'Feels the problem', about: 'They feel it and do not know what helps. Describe it better than they could. When unsure, choose this one.', seconds: '30 to 60 s' },
  { id: 'solution', name: 'Comparing', about: 'They know the options. Show the difference in one test and say why the last thing they tried failed.', seconds: '15 to 30 s' },
  { id: 'product', name: 'Knows you', about: 'They know your product and are not sure. Proof, reviews, the guarantee, the detail they missed.', seconds: '15 to 30 s' },
  { id: 'most', name: 'Ready to buy', about: 'They want it and need a nudge. Lead with the offer, the news or the date.', seconds: '6 to 15 s' },
];
export const stageOf = (id: Awareness) => STAGES.find((s) => s.id === id)!;

/** One thing an angle stands on. */
interface Need {
  /** What the product offers for it, or null. */
  has: (facts: Facts, product: Product) => string | null;
  /** How that speaks for the angle. Finishes "It fits because …". */
  so: (has: string) => string;
  /** What to add when it is missing. */
  ask: string;
  /** Where on the product page. */
  field: ProductField;
}

const first = (list: string[]): string | null => list[0] ?? null;
const matching = (list: string[], test: RegExp): string | null => list.find((text) => test.test(text)) ?? null;
const everything = (p: Product): string[] => [...p.features, ...p.benefits, ...p.proof.map((x) => x.text), p.offer].filter(Boolean);

/** Time that somebody gets back: "done in 10 minutes". How long a thing lasts, works or stays cold is a number too, and says nothing about that. */
const SAVES_TIME = /\b(?:sav(?:es?|ing)|free(?:s|ing)? up|gives? (?:you |them )?back)\b[^.]*\b(?:time|seconds?|minutes?|hours?|days?|evenings?|weekends?)\b|\b(?:in|under|within|takes?|only|just)\s(?:about |under |only |just )?(?:\d+|an|half an|one|two|three|five|ten)\s?(?:seconds?|minutes?|mins?|hour)\b|\b(?:half the time|in no time|faster|quick(?:er|ly)?)\b/i;
/** A nuisance that eats time, one that has to be paid for again and again, and an effect that nobody sees in the first ten seconds. */
const TAKES_TIME = /\b(?:minutes?|hours?|time|evenings?|weekends?|every (?:day|morning|evening|night)|wait\w*|queu\w*|scrub\w*|clean\w*|again|slow\w*|forever|ages)\b/i;
const COSTS = /\b(?:buy(?:ing|s)?|bought|replac\w+|throw\w*|bin(?:ned|ning)?|wast\w+|spend\w*|spent|costs?|pay(?:ing|s)?|paid|money|bills?|every (?:week|month|year|season))\b|[$€£]\s?\d/i;
const LATER = /\b(?:\d+ ?(?:h|hours?|days?|weeks?|months?|years?)|next (?:day|morning|week)|overnight|all (?:day|night|week)|for (?:hours|days|weeks|months|years|life)|lasts?|by (?:lunch|noon|evening|tonight))\b/i;

const NEEDS = {
  rival: { has: (f) => first(f.slots.competitor), so: (x) => `they use ${x} today`, ask: 'what people use today', field: 'competitors' },
  price: { has: (f) => first(f.slots.price), so: (x) => `${x} is a price you can do sums with`, ask: 'the price', field: 'price' },
  how: { has: (_, p) => mechanismIn(p.features), so: (x) => `you can show why: ${lower(x)}`, ask: 'what makes it work differently', field: 'features' },
  material: { has: (f, p) => first(f.slots.ingredient) ?? matching(p.features, /\b(?:made|steel|cotton|wool|leather|wood|glass|organic|%|mg|ingredient)\b/i), so: (x) => `what it is made of is worth saying: ${lower(x)}`, ask: 'what it is made of', field: 'features' },
  minutes: { has: (f, p) => matching([...p.benefits, ...p.features, ...p.proof.map((x) => x.text)], SAVES_TIME) ?? f.quick, so: (x) => `it saves time: ${lower(x)}`, ask: 'how much time it saves', field: 'benefits' },
  cost: { has: (f) => matching([...f.slots.pain, ...f.slots.objection], COSTS), so: (x) => `it keeps costing them: ${lower(x)}`, ask: 'what it keeps costing them', field: 'pains' },
  pain: { has: (f) => first(f.slots.pain), so: (x) => `people complain about ${x}`, ask: 'what bothers these people', field: 'pains' },
  crowd: { has: (f) => (f.reviews ? `${f.reviews} reviews` : f.quotes.length >= 3 ? `${f.quotes.length} customer quotes` : null), so: (x) => `${x} stand behind it`, ask: 'a number of reviews or buyers', field: 'stat' },
  expert: { has: (f) => first(f.badges.map((b) => b.text)), so: (x) => `somebody who knows says so: "${x}"`, ask: 'a professional, an award or a test', field: 'award' },
  group: { has: (f) => first(f.slots.audience), so: (x) => `it is for ${x}`, ask: 'one specific group of people', field: 'people' },
  sight: { has: (f) => first([...f.slots.outcome, ...f.benefits.filter((b) => countWords(b) <= 8)].filter((x) => !LATER.test(x))), so: (x) => `there is something to see at once: ${lower(x)}`, ask: 'the first thing people notice', field: 'benefits' },
  effect: { has: (f) => first(f.slots.outcome) ?? first(f.benefits.filter((b) => countWords(b) <= 8)), so: (x) => `there is something to see: ${lower(x)}`, ask: 'the first thing people notice', field: 'benefits' },
  guarantee: { has: (f) => f.guarantee?.text ?? null, so: (x) => `the risk is yours: ${lower(x)}`, ask: 'a guarantee or return terms', field: 'guarantee' },
  news: { has: (_, p) => matching([p.offer, ...p.features, p.description], /\b(?:new|launch(?:ed|ing)?|version|redesigned|improved|just added)\b/i), so: (x) => `there is news: ${lower(x)}`, ask: 'what is new', field: 'offer' },
  limit: { has: (_, p) => (/\b(?:until|ends?|only|limited|last|while|through|batch|today|week|sunday|\d+ left)\b/i.test(p.offer) ? p.offer : null), so: (x) => `there is a true limit: ${lower(x)}`, ask: 'a true limit or end date', field: 'offer' },
  occasion: { has: (_, p) => matching([p.offer, p.description, p.category], /\b(?:gift|christmas|holiday|birthday|mother'?s|father'?s|valentine|easter|summer|winter|spring|autumn|fall|season|back to school|black friday)\b/i), so: (x) => `the calendar helps: ${lower(x)}`, ask: 'a date or season', field: 'offer' },
  doubt: { has: (f) => first(f.slots.objection), so: (x) => `people say "${x}"`, ask: 'the doubt people have', field: 'objections' },
  care: { has: (_, p) => matching(everything(p), /\b(?:hand|craft|made in|tested|warranty|lifetime|\d+ years?|seasoned|stitched|inspected|small batch)\b/i), so: (x) => `there is care to show: ${lower(x)}`, ask: 'the step others skip', field: 'features' },
  match: { has: (_, p) => matching(everything(p), /\b(?:same (?:as|spec|material|factory|mill|grade)|identical|equivalent|matches)\b/i), so: (x) => `it can be checked: ${lower(x)}`, ask: 'what exactly matches the expensive one', field: 'features' },
  founder: { has: (_, p) => /[^.]*\b(?:found(?:er|ed)|family|started (?:in|with|when|because)|my (?:daughter|son|wife|husband|father|mother|kitchen|garage))\b[^.]*/i.exec(p.description)?.[0]?.trim() ?? null, so: () => 'there is a person behind it', ask: 'who made it, and the day it started', field: 'description' },
  quote: { has: (f) => first(f.quotes.map((q) => q.text)), so: (x) => `a customer said "${x}"`, ask: 'a real customer quote', field: 'testimonial' },
} satisfies Record<string, Need>;
type NeedId = keyof typeof NEEDS;

/** What each angle cannot do without, what makes it stronger, and how often it is a sensible first test, 0..10. */
export const STANDS_ON: Record<string, [must: NeedId[], helps: NeedId[], first: number]> = {
  'us-vs-them': [['rival'], ['how'], 10], 'first-use-moment': [['sight'], ['quote'], 9], 'failed-alternatives': [['rival', 'pain'], ['guarantee'], 9], 'social-proof-scale': [['crowd'], ['quote'], 8],
  'hidden-cost': [['pain'], ['rival', 'cost'], 7], 'unnamed-problem': [['pain'], ['group'], 7], 'time-back': [['minutes'], ['pain'], 8], 'doubter-convinced': [['doubt'], ['quote', 'guarantee'], 7],
  'new-mechanism': [['how'], ['rival'], 6], 'cost-math': [['price', 'rival'], [], 6], 'safe-to-try': [['guarantee'], ['crowd'], 7], 'identity-fit': [['group'], ['how'], 5], 'myth-bust': [['pain'], ['expert', 'how'], 5],
  'expert-pick': [['expert'], [], 6], 'ingredient-truth': [['material'], ['how'], 5], 'craft-and-care': [['care'], ['material'], 5], 'easy-switch': [['rival'], ['guarantee', 'minutes'], 4], 'founder-mission': [['founder'], ['pain'], 6],
  newness: [['news'], ['price'], 6], 'real-scarcity': [['limit'], ['price'], 7], 'season-moment': [['occasion'], ['pain'], 5], 'gift-worthy': [['occasion'], ['price', 'quote'], 3], 'ritual-upgrade': [['effect'], ['quote'], 2], 'same-spec-less-money': [['match', 'price'], ['rival'], 5],
};

/** What has to be filmed for it. Said on the card, so nobody plans an ad that cannot be made. */
const FILMED: Record<string, string> = {
  'us-vs-them': 'The same test, filmed on both.', 'first-use-moment': 'One take of the first use, with its real sound.', 'failed-alternatives': 'The things that failed, on camera.', 'social-proof-scale': 'The reviews, scrolling, with their dates.',
  'hidden-cost': 'A year of it, piled up in one place.', 'unnamed-problem': 'Five versions of the same small mess.', 'time-back': 'The whole job in one take, with a timer.', 'doubter-convinced': 'A real sceptic, before and after.',
  'new-mechanism': 'The part that does the work, up close.', 'cost-math': 'The sum, done on camera.', 'safe-to-try': 'A return, from start to finish.', 'identity-fit': 'One of these people using it at work or at home.',
  'myth-bust': 'One test that settles it.', 'expert-pick': 'The professional on camera, and whether they are paid.', 'ingredient-truth': 'The label, close enough to read.', 'craft-and-care': 'The step others skip, in the workshop.',
  'easy-switch': 'The whole switch, with a visible timer.', 'founder-mission': 'The real founder, with one moment they can date.', newness: 'Old and new, side by side.', 'real-scarcity': 'The shelf, or the calendar.',
  'season-moment': 'Last year\'s mess, or this week\'s forecast.', 'gift-worthy': 'Somebody opening it.', 'ritual-upgrade': 'One real morning or evening.', 'same-spec-less-money': 'Two labels, side by side.',
};

export interface CheckedNeed {
  id: string;
  /** What the product has for this, or null. */
  has: string | null;
  so: string;
  ask: string;
  field: ProductField;
}

export interface AngleFit {
  pattern: Angle;
  /** 0..100 */
  score: number;
  stage: Awareness;
  stageFits: boolean;
  must: CheckedNeed[];
  helps: CheckedNeed[];
  film: string;
  /** One sentence: why now, or why not yet. */
  reason: string;
  ready: boolean;
}

/** The angle's own stage nearest to the wanted one. */
function nearest(pattern: Angle, wanted: Awareness): Awareness {
  const at = (id: Awareness) => STAGES.findIndex((s) => s.id === id);
  return [...pattern.awareness].sort((a, b) => Math.abs(at(a) - at(wanted)) - Math.abs(at(b) - at(wanted)))[0]!;
}

function check(ids: NeedId[], facts: Facts, product: Product): CheckedNeed[] {
  return ids.map((id) => {
    const need: Need = NEEDS[id];
    const has = need.has(facts, product);
    return { id, has, so: has ? need.so(short(has)) : '', ask: need.ask, field: need.field };
  });
}

const short = (text: string): string => (countWords(text) > 9 ? `${text.split(' ').slice(0, 8).join(' ')}…` : text).replace(/[.]$/, '');
const listed = (items: string[]): string => (items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);
const PEOPLE: Record<Awareness, string> = { unaware: 'who are not looking yet', problem: 'who feel the problem', solution: 'who are comparing', product: 'who already know you', most: 'who are ready to buy' };

export function fitAngle(pattern: Angle, facts: Facts, product: Product, stage: Awareness = facts.awareness): AngleFit {
  const [mustIds, helpIds, early] = STANDS_ON[pattern.id] ?? [[], [], 3];
  const must = check(mustIds, facts, product);
  const helps = check(helpIds, facts, product);
  const stageFits = pattern.awareness.includes(stage);
  const missing = must.filter((n) => !n.has);
  const ready = !missing.length;
  const extra = helps.filter((n) => n.has).length;
  const score = Math.round((stageFits ? 35 : 10) + (30 * (must.length - missing.length)) / Math.max(1, must.length) + (helps.length ? (15 * extra) / helps.length : 10) + early * 2);
  const at = stageFits ? stage : nearest(pattern, stage);
  const have = [...must, ...helps].filter((n) => n.has).slice(0, 2).map((n) => n.so);
  const wrongStage = stageFits ? '' : ` Better for people ${PEOPLE[at]}.`;
  const reason = ready ? `${upper(listed(have))}.${wrongStage}` : `Needs ${listed(missing.map((n) => n.ask))} first.`;
  return { pattern, score, stage: at, stageFits, must, helps, film: FILMED[pattern.id] ?? '', reason, ready };
}

/** Every angle of the library, best fit first. Those that lack something come after those that are ready. */
export function fitAngles(facts: Facts, product: Product, stage: Awareness = facts.awareness): AngleFit[] {
  return ANGLES.map((a) => fitAngle(a, facts, product, stage)).sort((a, b) => Number(b.ready) - Number(a.ready) || b.score - a.score);
}

/** The argument, written for this product. The first version whose facts are all known is used, so each list ends on one that needs none. */
const PREMISES: Record<string, string[]> = {
  'us-vs-them': ['The same job, once with {competitor} and once with {product}, filmed the same way. Only one of them ends in {pain}.', 'The same job, once with {competitor} and once with {product}, filmed the same way. The difference does the arguing.', 'Put {product} next to what they use today, run one test on both, and let the difference argue.'],
  'cost-math': ['{price} looks like a lot once. Next to what they keep spending on {competitor}, {product} is the cheaper one.', '{price} looks like a lot once. Divided by every day they will use it, it is small change.', 'It looks expensive once. Divided by every day they will use it, it does not.'],
  'new-mechanism': ['{product} works for a different reason from {competitor}, and the reason can be shown in one shot.', '{product} works for a different reason from everything they have tried, and the reason can be shown in one shot.'],
  'ingredient-truth': ['It is {ingredient}, all the way through. Say what is in {product}, how much of it, and what was left out.', 'Say what is in {product}, how much of it, and what was left out, more plainly than anyone else in the category dares.'],
  'time-back': ['They are not buying {product}. They are buying the time that {pain} takes from them now.', 'They are not buying {product}. They are buying the evening they get back.'],
  'failed-alternatives': ['They have paid for {competitor} already and still live with {pain}. Say why it failed, then what is different now.', 'They have bought three things already. Say why each one let them down, then what is different now.'],
  'social-proof-scale': ['{reviews} people reviewed it, and they keep saying the same thing. Somebody else has already taken the risk.', 'Enough people chose {product} for the same reason that somebody else has already taken the risk.'],
  'expert-pick': ['People who do this for a living pick {product} when nobody is paying them to.'],
  'founder-mission': ['Somebody got annoyed enough with {pain} to fix it properly. Here is the person, and {product} is what came out.', 'Somebody got annoyed enough to fix this properly. Here is the person, and {product} is what came out.'],
  'hidden-cost': ['{competitor} looks like the cheap choice, because nobody adds up what {pain} costs in a year.', 'Nobody adds up what {pain} costs in a year. Add it up for them.', 'The familiar option costs more than it looks. Add it up for them.'],
  'identity-fit': ['Made for {audience}, down to the details only they will notice.', 'Made for one kind of person, down to the details only they will notice.'],
  'first-use-moment': ['The first ten seconds are the whole pitch: {outcome}.', 'The first ten seconds with {product} are the whole pitch. Show them, and the face that goes with them.'],
  'myth-bust': ['Most of what people believe about {pain} is wrong, and that is why nothing has worked so far.', 'Something everyone believes about this is wrong, and that is why nothing has worked so far.'],
  'ritual-upgrade': ['They do this every day anyway. With {product} it becomes the good part of the day.'],
  'gift-worthy': ['It settles who to buy for and what to buy in one go, for {price}.', 'It settles who to buy for and what to buy in one go.'],
  'safe-to-try': ['{guarantee}. So the only way to find out is to try it.', 'Take the risk off them, and say exactly what happens if they do not like it.'],
  newness: ['Something has changed since they last looked: {offer}.', 'Something has changed since they last looked, and it is the thing people kept asking for.'],
  'real-scarcity': ['There is a true limit, and a reason for it: {offer}.', 'There is a true limit. Say what it is and why it exists.'],
  'same-spec-less-money': ['{product} matches the expensive one where it matters, for {price}, and anyone can check.', '{product} matches the expensive one where it matters, and anyone can check.'],
  'unnamed-problem': ['Everybody lives with {pain}, and nobody has a word for it. Give it a name, then show the way out.', 'Name something they have put up with for years and never mentioned. Then show the way out.'],
  'season-moment': ['This is the week {pain} gets worse. Talk about this week, not about the product.', 'The calendar has made this urgent. Talk about this week, not about the product.'],
  'craft-and-care': ['{product} is made with more care than it strictly needs, and that shows up in year two.'],
  'easy-switch': ['Moving on from {competitor} takes less than they fear. Show all of it, start to finish.', 'Changing over takes less than they fear. Show all of it, start to finish.'],
  'doubter-convinced': ['"{objection}." Someone who said exactly that tries {product}, and we watch them change their mind.', 'Someone who does not believe a word of it tries {product}, and we watch them change their mind.'],
};

/** Facts that carry this argument. "Warm by lunch" is a nuisance and takes nobody's evening. */
const CARRIES: Record<string, { slot: 'pain' | 'outcome'; when: (text: string) => boolean }> = {
  'time-back': { slot: 'pain', when: (x) => TAKES_TIME.test(x) }, 'hidden-cost': { slot: 'pain', when: (x) => COSTS.test(x) }, 'first-use-moment': { slot: 'outcome', when: (x) => !LATER.test(x) },
};

export function premiseFor(patternId: string, facts: Facts): string {
  const bare = (text: string | null | undefined) => (text ? [text.replace(/[.\s]+$/, '')] : []);
  const only = CARRIES[patternId];
  const values = { ...facts.slots, ...(only && { [only.slot]: facts.slots[only.slot].filter(only.when) }), product: [facts.product], reviews: bare(facts.reviews), offer: bare(facts.offer), guarantee: bare(facts.guarantee?.text) };
  for (const premise of PREMISES[patternId] ?? []) {
    const filled = fill(premise, values);
    if (filled) return filled;
  }
  return ANGLES.find((a) => a.id === patternId)?.idea ?? '';
}

/** What this product can put behind the angle, for the writer and for the card. */
export function proofFor(fit: AngleFit): string {
  return [...fit.must, ...fit.helps].filter((n) => n.has).map((n) => n.has!).join(' · ');
}
