/** Which arguments this product can make today: every angle of the library, checked against what is known about the product. */
import { ANGLES, type Angle, type Awareness } from '@cutroom/core/marketing';
import { fill, type Facts } from './facts';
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
  has: (facts: Facts) => string | null;
  /** How that speaks for the angle, in the middle of a sentence. */
  so: (has: string) => string;
  /** What to add when it is missing. */
  ask: string;
  /** Where on the product page. */
  field: ProductField;
}

/** The first of these that is known. */
const known = ({ known: list }: Facts, ...slots: string[]): string | null => slots.map((slot) => list[slot]?.[0]).find(Boolean) ?? null;
const matching = (list: readonly string[], test: RegExp): string | null => list.find((text) => test.test(text)) ?? null;
const claims = (f: Facts): string[] => [...f.features, ...f.benefits, ...[...f.stats, ...f.badges, ...(f.guarantee ? [f.guarantee] : [])].map((said) => said.text)];
const isHeld = ({ kind }: Facts): boolean => kind === 'thing' || kind === 'consumable';

/** Time that somebody gets back: "done in 10 minutes". How long a thing lasts, works or stays cold is a number too, and says nothing about that. */
const SAVES_TIME = /\b(?:sav(?:es?|ing)|free(?:s|ing)? up|gives? (?:you |them )?back)\b[^.]*\b(?:time|seconds?|minutes?|hours?|days?|evenings?|weekends?)\b|\b(?:in|under|within|takes?|only|just)\s(?:about |under |only |just )?(?:\d+|an|half an|one|two|three|five|ten)\s?(?:seconds?|minutes?|mins?|hour)\b|\b(?:half the time|in no time|faster|quick(?:er|ly)?)\b/i;
const ENDS = /\b(?:until|till|ends?|only|limited|last|while|through|batch|today|tonight|this (?:week|weekend|month)|by|(?:mon|tues|wednes|thurs|fri|satur|sun)day|\d+ left)\b/i;
const SEASON = /\bblack friday\b|\bback to school\b|\bthe holidays\b|\b(?:summer|winter|autumn|christmas|easter|halloween)\b|\b(?:this|in|for|every) (?:spring|fall)\b/i;
const CARE = /\b(?:by hand|craft\w*|tested|seasoned|stitched|inspected|small batch(?:es)?|\d+ years (?:in|of))\b/i;

const crowdOf = (f: Facts): string | null => known(f, 'crowd') ?? matching(f.known.stat ?? [], /^\S+ .*\b(?:people|customers?|sold|orders?|users?|buyers?|homes|kitchens|families|dogs|cats)\b/i) ?? (f.quotes.length >= 3 ? `${f.quotes.length} customer reviews` : null);
const seasonIn = (f: Facts): string | null => {
  const season = SEASON.exec(`${f.offer} · ${f.about}`)?.[0].replace(/^(?:this|in|for|every) /i, '');
  return season ? (/^(?:black|christmas|easter|halloween)/i.test(season) ? season.replace(/\b[a-z]/g, upper) : season.toLowerCase()) : null;
};

const NEEDS = {
  rival: { has: (f) => known(f, 'rivals'), so: (x) => `they use ${x} today`, ask: 'what people use today', field: 'competitors' },
  edge: { has: (f) => known(f, 'contrast'), so: (x) => `you can say what is different: ${x}`, ask: 'what makes it different', field: 'features' },
  price: { has: (f) => known(f, 'price'), so: (x) => `it costs ${x}`, ask: 'the price', field: 'price' },
  sum: { has: (f) => known(f, 'unitprice'), so: (x) => `it comes to ${x}`, ask: 'how long one lasts', field: 'features' },
  how: { has: (f) => f.mechanism, so: (x) => `you can show why: ${x}`, ask: 'what makes it work differently', field: 'features' },
  material: { has: (f) => known(f, 'inside') ?? f.slots.ingredient[0] ?? null, so: (x) => `what it is made of is worth saying: ${x}`, ask: 'what it is made of', field: 'features' },
  minutes: { has: (f) => matching(claims(f), SAVES_TIME) ?? (f.quick && `Done in ${f.quick}`), so: (x) => `it saves time: ${x}`, ask: 'how much time it saves', field: 'benefits' },
  cost: { has: (f) => known(f, 'costly'), so: (x) => `it keeps costing them: ${x}`, ask: 'what it keeps costing them', field: 'pains' },
  pain: { has: (f) => known(f, 'painsaid', 'painasked') ?? f.slots.pain[0] ?? null, so: (x) => `you know what bothers them: ${x}`, ask: 'what bothers these people, in a few words', field: 'pains' },
  crowd: { has: crowdOf, so: (x) => `you can say how many: ${x}`, ask: 'a number of reviews or buyers', field: 'stat' },
  expert: { has: (f) => f.badges[0]?.text ?? null, so: (x) => `somebody who knows says so: ${x}`, ask: 'a professional, an award or a test', field: 'award' },
  group: { has: (f) => f.slots.audience[0] ?? null, so: (x) => `you know who it is for: ${x}`, ask: 'one specific group of people', field: 'people' },
  sight: { has: (f) => known(f, 'happens'), so: (x) => `there is something to see at once: ${x}`, ask: 'the first thing people notice', field: 'benefits' },
  senses: { has: (f) => known(f, 'senserun'), so: (x) => `you can say what it is like: ${x}`, ask: 'what it smells, tastes or feels like', field: 'benefits' },
  look: { has: (f) => (isHeld(f) ? (f.slots.product[0] ?? null) : null), so: (x) => `a good photo of ${x} is all it needs`, ask: 'its name', field: 'name' },
  guarantee: { has: (f) => f.guarantee?.text ?? null, so: (x) => `they are not stuck with it: ${x}`, ask: 'a guarantee or return terms', field: 'guarantee' },
  news: { has: (f) => matching([f.offer, ...f.features, ...f.about.split(/(?<=[.!?])\s+/)], /\b(?:new|launch(?:ed|ing)?|version|redesigned|improved|just added)\b/i), so: (x) => `there is news: ${x}`, ask: 'what is new', field: 'offer' },
  limit: { has: (f) => (ENDS.test(f.offer) ? f.offer : (known(f, 'orderby')?.replace(/^/, 'last orders ') ?? null)), so: (x) => `there is a true end to it: ${x}`, ask: 'a true limit or end date', field: 'offer' },
  occasion: { has: (f) => known(f, 'occasion') ?? seasonIn(f), so: (x) => `there is a date to talk about: ${x}`, ask: 'a date like Christmas', field: 'occasion' },
  gift: { has: (f) => known(f, 'agift'), so: (x) => `people buy it as ${x}`, ask: 'an occasion people buy it for', field: 'occasion' },
  doubt: { has: (f) => known(f, 'doubt') ?? f.slots.objection[0] ?? null, so: (x) => `you know what holds them back: "${upper(x)}"`, ask: 'the doubt people have', field: 'objections' },
  care: { has: (f) => known(f, 'maderun') ?? matching(claims(f), CARE), so: (x) => `there is care to show: ${x}`, ask: 'who makes it, and where', field: 'features' },
  match: { has: (f) => matching(claims(f), /\b(?:same (?:as|spec|material|factory|mill|grade)|identical|equivalent|matches)\b/i), so: (x) => `it can be checked: ${x}`, ask: 'what exactly matches the expensive one', field: 'features' },
  founder: { has: (f) => /[^.]*\b(?:found(?:er|ed)|family|started (?:in|with|when|because)|my (?:daughter|son|wife|husband|father|mother|kitchen|garage))\b[^.]*/i.exec(f.about)?.[0].trim() ?? null, so: () => 'there is a person behind it', ask: 'who made it, and the day it started', field: 'description' },
  quote: { has: (f) => f.quotes[0]?.text ?? null, so: (x) => `a customer said "${upper(x)}"`, ask: 'a real customer quote', field: 'testimonial' },
} satisfies Record<string, Need>;
type NeedId = keyof typeof NEEDS;
/** Begin with a name, which keeps its capital in the middle of a sentence. */
const NAMES: ReadonlySet<NeedId> = new Set(['occasion', 'expert', 'founder']);
/** What a need stands on, in the middle of a sentence. */
function inside(id: NeedId, facts: Facts): string | null {
  const has = NEEDS[id].has(facts);
  return has && (NAMES.has(id) ? has : lower(has));
}

/** What each angle cannot do without, what makes it stronger, and how often it is a sensible first test, 0..10. */
export const STANDS_ON: Record<string, [must: NeedId[], helps: NeedId[], first: number]> = {
  'us-vs-them': [['rival'], ['edge'], 10], 'first-use-moment': [['sight'], ['quote'], 9], 'failed-alternatives': [['rival', 'pain'], ['edge'], 9], 'social-proof-scale': [['crowd'], ['quote'], 8],
  'hidden-cost': [['cost'], ['rival'], 7], 'unnamed-problem': [['pain'], ['group'], 7], 'time-back': [['minutes'], ['pain'], 8], 'doubter-convinced': [['doubt'], ['quote', 'guarantee'], 7],
  'new-mechanism': [['how'], ['rival'], 6], 'cost-math': [['price', 'sum'], ['rival'], 7], 'safe-to-try': [['guarantee'], ['crowd'], 7], 'identity-fit': [['group'], ['how'], 5], 'myth-bust': [['doubt', 'expert'], ['how'], 5],
  'expert-pick': [['expert'], [], 6], 'ingredient-truth': [['material'], ['how'], 6], 'craft-and-care': [['care'], ['material'], 6], 'easy-switch': [['rival', 'minutes'], ['guarantee'], 4], 'founder-mission': [['founder'], ['pain'], 6],
  newness: [['news'], ['price'], 6], 'real-scarcity': [['limit'], ['price'], 7], 'season-moment': [['occasion'], ['pain'], 8], 'gift-worthy': [['gift'], ['price', 'quote'], 9], 'ritual-upgrade': [['senses'], ['quote'], 2], 'same-spec-less-money': [['match', 'price'], ['rival'], 5],
  'up-close': [['look'], ['senses', 'quote'], 4],
};

/** What has to be filmed for it. Said on the card, so nobody plans an ad that cannot be made. */
const FILMED: Record<string, string> = {
  'us-vs-them': 'Both side by side. One photo of the two will do.', 'first-use-moment': 'One take of the first use, with its real sound.', 'failed-alternatives': 'What they used before, next to yours. A photo will do.', 'social-proof-scale': 'Nothing to film: the reviews stand on your photos.',
  'hidden-cost': 'A year of it, piled up in one place. A photo will do.', 'unnamed-problem': 'The small mess itself, or only the words on a photo.', 'time-back': 'The whole job in one take, with a timer.', 'doubter-convinced': 'Nothing to film if the doubt stands on a photo. Stronger with a real sceptic.',
  'new-mechanism': 'The part that does the work, up close. A sharp photo will do.', 'cost-math': 'Nothing to film: the sum stands on your photos.', 'safe-to-try': 'Nothing to film: the terms stand on your photos.', 'identity-fit': 'One of these people with it, or only the words on a photo.',
  'myth-bust': 'One test that settles it.', 'expert-pick': 'The professional on camera, and whether they are paid.', 'ingredient-truth': 'The label, close enough to read. A photo will do.', 'craft-and-care': 'Hands at work, half a minute on a phone. A photo of the place will do to start.',
  'easy-switch': 'The whole switch, with a visible timer.', 'founder-mission': 'The real founder, with one moment they can date. An old photo and their voice will do.', newness: 'Old and new, side by side. Two photos will do.', 'real-scarcity': 'Nothing to film: the date stands on your photos.',
  'season-moment': 'Nothing to film: the day stands on your photos.', 'gift-worthy': 'Nothing to film. Stronger with somebody opening it.', 'ritual-upgrade': 'One real morning or evening, or one calm photo that moves slowly.', 'same-spec-less-money': 'Two labels, side by side. A photo will do.',
  'up-close': 'Nothing to film: one sharp, close photo with good light.',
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

const bare = (text: string): string => text.replace(/[.\s]+$/, '');
const short = (text: string): string => (countWords(text) > 12 ? `${text.split(' ').slice(0, 11).join(' ')}…` : text);
const check = (ids: NeedId[], facts: Facts): CheckedNeed[] => ids.map((id) => {
  const { so, ask, field }: Need = NEEDS[id];
  const has = inside(id, facts);
  return { id, has: has && bare(has), so: has ? so(short(bare(has))) : '', ask, field };
});

const listed = (items: string[]): string => (items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);
const PEOPLE: Record<Awareness, string> = { unaware: 'who are not looking yet', problem: 'who feel the problem', solution: 'who are comparing', product: 'who already know you', most: 'who are ready to buy' };

export function fitAngle(pattern: Angle, facts: Facts, stage: Awareness = facts.awareness): AngleFit {
  const [mustIds, helpIds, early] = STANDS_ON[pattern.id] ?? [[], [], 3];
  const must = check(mustIds, facts);
  const helps = check(helpIds, facts);
  const stageFits = pattern.awareness.includes(stage);
  const missing = must.filter((n) => !n.has);
  const ready = !missing.length;
  const extra = helps.filter((n) => n.has).length;
  const score = Math.round((stageFits ? 35 : 10) + (30 * (must.length - missing.length)) / Math.max(1, must.length) + (helps.length ? (15 * extra) / helps.length : 10) + early * 2);
  const at = stageFits ? stage : nearest(pattern, stage);
  const have = [...must, ...helps].filter((n) => n.has).slice(0, 2).map((n) => upper(n.so));
  const wrongStage = stageFits ? '' : ` Better for people ${PEOPLE[at]}.`;
  const reason = ready ? `${have.map((so) => `${so}.`).join(' ').replace(/([?…]"?)\./g, '$1')}${wrongStage}` : `Needs ${listed(missing.map((n) => n.ask))} first.`;
  return { pattern, score, stage: at, stageFits, must, helps, film: FILMED[pattern.id] ?? '', reason, ready };
}

/** Every angle of the library, best fit first. Those that lack something come after those that are ready. An app cannot be shown up close. */
export function fitAngles(facts: Facts, stage: Awareness = facts.awareness): AngleFit[] {
  return ANGLES.filter((a) => a.id !== 'up-close' || isHeld(facts)).map((a) => fitAngle(a, facts, stage)).sort((a, b) => Number(b.ready) - Number(a.ready) || b.score - a.score);
}

/** The argument, written for this product, to the person who makes the ad. The first version whose facts are all known is used, so each list ends on one that needs none. */
const PREMISES: Record<string, string[]> = {
  'us-vs-them': ['Today they use {rivals}. The one difference that counts: {contrast}.', 'Put {product} next to what they use today, and say the one thing that is different.'],
  'cost-math': ['{price} sounds like a lot. But {lasting}, and that makes it {unitprice}.', '{price} is {unitprice}. Said like that, it sounds like what it is.', 'It looks expensive once. Divided by every day they will use it, it does not.'],
  'new-mechanism': ['One detail does the work: {how}. Show that and leave the rest out.', 'It works for a different reason from what they have now, and the reason can be shown in one picture.'],
  'ingredient-truth': ['Say what {stuff} and stop there: {material}.', 'Say what {stuff}, how much of it, and what you left out. Nothing else.'],
  'time-back': ['What they get is time: {minutes}.', 'They are not paying for {product}. They are paying for the time they get back.'],
  'failed-alternatives': ['They have tried {rivals}, and they still say: "{nuisance}" Say what is different this time: {contrast}.', 'They have tried {rivals}, and they still say: "{nuisance}" Say why, then what is different this time.', 'What they tried before did not do it. Say why, then what is different this time.'],
  'social-proof-scale': ['{crowd}, {rating} out of 5. One of them says it best: "{quote}"', 'You can say how many: {crowd}. Let one of them talk: "{quote}"', 'You can say how many: {crowd}. That says more than anything you could say yourself.', 'Somebody else has tried it already. Let them do the talking.'],
  'expert-pick': ['Somebody who knows says so: {expert}. Say who, and what they looked at.', 'Somebody who does this for a living says it is good. Let them say why.'],
  'founder-mission': ['There is a person behind this: {founder}. Tell it in their words, starting on the day it began.', 'Say who started this, and what annoyed them enough to do it.'],
  'hidden-cost': ['They know this one: {cost}. Say what that comes to in a year, then show {product}.', 'What they do now costs more than it looks. Add it up for them.'],
  'identity-fit': ['This one is for {audience}, and it says so in the first second. Everybody else may scroll on.', 'Say who it is for in the first second. Everybody else may scroll on.'],
  'first-use-moment': ['Nobody has to explain it: {sight}. Show that, and say nothing until it is over.', 'Show the first ten seconds with it and say nothing. Their face says the rest.'],
  'myth-bust': ['People say: "{doubted}" It is not so, and you can show it: {expert}.', 'People believe something about this that is not so. Say what, then show it.'],
  'ritual-upgrade': ['No claim, only one quiet moment with it: {senserun}.', 'They do this every day anyway. With {product} it becomes the good part of the day.'],
  'gift-worthy': ['They still need {agift}. This is one, for {price}, and there is time until {orderby}.', 'They still need {agift}. This is one, for {price}.', 'They still need {agift}. This is one.', 'It settles who to buy for and what to buy in one go.'],
  'safe-to-try': ['The last thing in the way is being stuck with it. So say this first: "{terms}"', 'Take the risk off them, and say exactly what happens if they do not like it.'],
  newness: ['There is something new: {news}. Say that first, then what it changes for them.', 'Something has changed since they last looked. Say what, and what it does for them.'],
  'real-scarcity': ['It ends, and you can say when: {limit}.', 'There is a true limit. Say what it is and why it exists.'],
  'same-spec-less-money': ['The same where it counts: {match}. For {price}, and anyone can check.', 'It matches the expensive one where it matters, and anyone can check.'],
  'unnamed-problem': ['Start with what everybody nods at: "{nod}" Then show {product}.', 'Name something they have put up with for years and never mentioned. Then show the way out.'],
  'season-moment': ['Talk about {occasion} first and about {product} second. Say the last day to order: {orderby}.', 'Talk about {occasion} first and about {product} second.', 'There is a day that makes this useful now. Talk about the day first and about {product} second.'],
  'craft-and-care': ['People like to know who is behind it: {behind}. Say so, and show it.', 'Somebody took care over this: {care}. Say so, and show it.', 'Show the step that others skip, and say why you do not.'],
  'easy-switch': ['Changing over from {rivals} is quick: {minutes}. Show all of it.', 'Changing over takes less than they fear. Show all of it, start to finish.'],
  'doubter-convinced': ['Say the doubt before they do: "{doubt}" Then answer it with a fact: {answer}', 'Say the doubt before they do: "{doubted}" Then answer it in one honest sentence.', 'Say the doubt before they do, then answer it in one honest sentence.'],
  'up-close': ['Nobody can {touch} a video, so say it slowly: {senserun}. One close photo is enough.', 'One close photo of {product}, one sentence, no claims.'],
};

const TOUCH: Record<string, string> = { smell: 'smell', taste: 'taste', feel: 'touch' };

export function premiseFor(patternId: string, facts: Facts): string {
  const one = (text: string | null | undefined) => (text ? [text] : []);
  const said = facts.known.painsaid ?? [];
  const doubt = facts.slots.objection[0];
  const values: Record<string, string[]> = {
    ...facts.known, ...Object.fromEntries((Object.keys(NEEDS) as NeedId[]).map((id) => [id, one(inside(id, facts))])),
    product: [facts.product], audience: facts.slots.audience, stuff: [facts.kind === 'thing' ? 'it is made of' : 'is in it'], contrast: (facts.known.contrast ?? []).map(lower), lasting: (facts.known.lasting ?? []).map(lower),
    // What goes wrong with the thing they have, before what is hard for them.
    nuisance: one(said.find((s) => !/^You\b/.test(s)) ?? said[0]), nod: one(known(facts, 'painsaid', 'painasked')), touch: one(TOUCH[known(facts, 'sense') ?? '']),
    behind: one(known(facts, 'maderun') ?? matching(claims(facts), /^\d+ years (?:in|of)\s/i)), crowd: one(crowdOf(facts)), quote: one(facts.quotes[0]?.text).map(upper), doubt: facts.known.doubt ?? [], doubted: one(doubt && upper(/\?$/.test(doubt) ? doubt : `${doubt}.`)),
  };
  return PREMISES[patternId]?.map((premise) => fill(premise, values)).find(Boolean) ?? ANGLES.find((a) => a.id === patternId)?.idea ?? '';
}

/** What this product can put behind the angle, for the writer and for the card. */
export const proofFor = (fit: AngleFit): string => [...fit.must, ...fit.helps].filter((n) => n.has).map((n) => n.has!).join(' · ');
