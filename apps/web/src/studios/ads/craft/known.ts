/**
 * What was typed about the product, taken apart into small certain things that can be said in a sentence: what it smells
 * of, what an hour of it costs, who made it and where, whether it is a present. Whatever is not sure stays out, so that
 * a line which needs it is not written at all.
 */
import { ratingIn, type Product, type ProofPoint } from '@cutroom/core';
import { openingsFor, SHOP_KINDS } from '@cutroom/core/marketing';
import { aboutMany, asDoubt, asPrice, asQuestion, asRivals, asSaid, asSentence, countWords, does, isWhole, keywords, lower, oneOf, PARTICIPLE, thingIn, upper } from './wording';

/** Values for the slots of a line, by name. Names are lowercase, because the library reads them that way. */
export type Known = Record<string, string[]>;

const bare = (text: string): string => text.replace(/\s+/g, ' ').trim().replace(/[.;,:]+$/, '');
const filled = (list: (string | null | undefined | false)[]): string[] => [...new Set(list.filter((v): v is string => !!v))];
const listed = (items: string[]): string => (items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);
/** The first of the texts in which something is found, and what it is. */
function firstOf<T>(texts: readonly string[], read: (text: string) => T | null): T | null {
  for (const text of texts) {
    const found = read(text);
    if (found) return found;
  }
  return null;
}

/** The words of the owner as short sentences: "Soy wax, no paraffin" becomes "Soy wax. No paraffin." */
export function asLines(typed: string): string {
  const text = bare(typed);
  const parts = text.split(/,\s*(?:and\s+)?/);
  return !isWhole(text) && parts.length < 5 && parts.every((p) => countWords(p) <= 7) ? parts.map((p) => `${upper(p)}.`).join(' ') : `${upper(text)}.`;
}

// ---------------------------------------------------------------------------------------------------------------------
// What it is like

const SENSED = /^(?:it |they )?(smell|taste|feel|sound)s?\s+(of|like)\s+(.+)$/i;
const NOTES = /^(?:(?:top )?(?:notes?|hints?) of|(?:scent|fragrance|aroma)s?\s*(?::|of|is))\s*(.+)$/i;
const FLAVOUR = /^(?:flavou?r|taste)s?\s*(?::|of|is)\s*(.+)$/i;

export interface Sense {
  verb: 'smell' | 'taste' | 'feel' | 'sound';
  /** "Fig leaf first. Then cedar." */
  lines: string;
  /** "fig leaf first, then cedar" */
  run: string;
}

/** What somebody smells, tastes or feels, in the order it was typed. */
export function senseIn(typed: string): Sense | null {
  const text = bare(typed);
  const [, verb, link = 'of', rest] = SENSED.exec(text) ?? [];
  const list = rest ?? NOTES.exec(text)?.[1] ?? FLAVOUR.exec(text)?.[1];
  if (!list) return null;
  const sense = (verb?.toLowerCase() ?? (FLAVOUR.test(text) ? 'taste' : 'smell')) as Sense['verb'];
  // "Fig, cedar and a little smoke, like the morning after a bonfire": the last one is no further note, it says what all of them are together.
  const [, notes = list, like] = /^(.+?),\s*(like\s.+)$/i.exec(list) ?? [];
  const parts = notes.split(/\s*[,;]\s*|\s+(?:and|then)\s+/i).map((p) => p.replace(/^(?:and|then)\s+/i, '').trim()).filter(Boolean);
  if (parts.length < 2 || parts.length > 5 || parts.some((p) => countWords(p) > 7)) return { verb: sense, lines: `It ${sense}s ${link.toLowerCase()} ${list}.`, run: list };
  const ordered = /\bthen\b/i.test(notes);
  return {
    verb: sense,
    lines: [...parts.map((p, i) => (ordered && i ? `Then ${p}.` : `${upper(p)}.`)), ...(like && countWords(like) <= 9 ? [`${upper(like)}.`] : [])].join(' '),
    run: ordered ? parts.map((p, i) => (i ? `then ${p}` : p)).join(', ') : listed(parts),
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// What one use costs

const LASTS = /\b(?:burns?|lasts?|runs?|enough|good|keeps? (?:you )?going|supply)\b.*?\b(\d+(?:[.,]\d+)?)\s*(hour|day|night|week|month|year)s?\b/i;
const HOLDS = /\b(\d+)\s+(wash|load|cup|serving|portion|meal|use|shave|sheet|lesson|session|class|capsule|tablet|tea ?bag|refill|recipe)(?:e?s)\b/i;
/** How long a battery, a cold drink or the right to return it lasts says nothing about how long the thing does. */
const SOMETHING_ELSE = /\b(?:battery|charges?|cold|hot|warm|fresh|delivery|returns?|guarantee|warranty|back|money)\b/i;
const ROUGHLY = /\b(?:about|around|up to|over|at least|nearly|roughly|almost|more than)\b/i;

/** "£28" is 28 pounds, "1.299,50 €" is 1299.5 euros. */
function amountIn(price: string): { symbol: string; value: number } | null {
  const [, front, before, after, back] = /^([$€£])\s?(\d[\d.,]*)$|^(\d[\d.,]*)\s?([$€£])$/.exec(price) ?? [];
  const digits = before ?? after;
  const symbol = front ?? back;
  if (!digits || !symbol) return null;
  const value = Number(/,\d{2}$/.test(digits) ? digits.replace(/\./g, '').replace(',', '.') : digits.replace(/,/g, ''));
  return value > 0 ? { symbol, value } : null;
}

/** The way it is said: "56p", "13 cents", "£1.50". */
export function money(symbol: string, value: number): string {
  const small = Math.round(value * 100);
  if (small < 100) return symbol === '£' ? `${small}p` : `${small} cents`;
  return `${symbol}${(small / 100).toFixed(small % 100 ? 2 : 0)}`;
}

export interface PerUse {
  /** "56p an hour" */
  text: string;
  /** "£28 ÷ 50 hours" */
  sum: string;
  /** What was typed about it, or null when it is only the calendar. */
  typed: string | null;
}

/** What an hour, a wash or a day of it costs. Null unless how long it lasts was typed. */
export function perUse(price: string, texts: readonly string[]): PerUse | null {
  const [, amount = price, every] = /^(.+?) a (week|month|year)$/.exec(price) ?? [];
  const paid = amountIn(amount);
  if (!paid) return null;
  const say = (count: number, unit: string, rough: boolean, typed: string | null): PerUse | null => {
    const each = paid.value / count;
    const cents = Math.round(each * 100);
    if (count < 4 || !cents) return null;
    const exact = !rough && (each >= 1 || Math.abs(each * 100 - cents) < 0.005);
    return { text: `${exact ? '' : 'about '}${money(paid.symbol, each)} ${unit === 'hour' ? 'an' : 'a'} ${unit}`, sum: `${amount} ÷ ${count} ${unit}${/(?:sh|ss)$/.test(unit) ? 'es' : 's'}`, typed };
  };
  if (every) return every === 'year' ? say(12, 'month', false, null) : say(every === 'week' ? 7 : 30, 'day', every === 'month', null);
  return firstOf(texts, (text) => {
    const [, count, unit] = LASTS.exec(text) ?? HOLDS.exec(text) ?? [];
    return count && unit && !SOMETHING_ELSE.test(text) ? say(Number(count.replace(',', '.')), unit.toLowerCase(), ROUGHLY.test(text), text) : null;
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// Who made it, and what it is made of

const CALENDAR = /^(?:january|february|march|april|may|june|july|august|september|october|november|december|monday|tuesday|wednesday|thursday|friday|saturday|sunday|christmas)$/i;
const NOT_MADE = /^(?:made (?:of|from|with|to|for)|hand wash|built[- ]in|tested|recorded|filmed|written)\b/i;
const isMade = (text: string): boolean => PARTICIPLE.test(/^[\w-]+/.exec(text)?.[0] ?? '') && !NOT_MADE.test(text) && /^hand|\b(?:in|by|on|from)\b/i.test(text);

/** The same verb with somebody in front of it: "sewn" becomes "sewed". */
const DID: Record<string, string> = { sewn: 'sewed', thrown: 'threw', woven: 'wove', blown: 'blew', made: 'made', cut: 'cut', knit: 'knitted', drawn: 'drew', written: 'wrote', spun: 'spun', built: 'built', bound: 'bound' };
const placeIn = (text: string): string | null => {
  const place = /\b(?:in|from)\s+((?:the )?\p{Lu}[\p{L}'’-]+(?:\s+\p{Lu}[\p{L}'’-]+)*)/u.exec(text)?.[1] ?? null;
  return place && !CALENDAR.test(place) ? place : null;
};

export interface Making {
  /** "Hand poured in Leeds. In batches of 60." */
  lines: string;
  run: string;
  /** "Somebody in Leeds poured this by hand." */
  by: string | null;
  /** What was typed after the place: "in batches of 60". */
  more: string | null;
  place: string | null;
}

/** Who made it, where, and how many at a time. */
export function makingIn(typed: string): Making | null {
  const text = bare(typed);
  if (!isMade(text)) return null;
  const place = placeIn(text);
  const verb = (/^hand[- ]?(\w+)/i.exec(text) ?? /^(\w+) by hand\b/i.exec(text))?.[1]?.toLowerCase() ?? '';
  const did = DID[verb] ?? (/ed$/.test(verb) ? verb : null);
  return {
    lines: asLines(text), run: lower(text), place,
    by: did && place ? `Somebody in ${place} ${did} this by hand.` : null,
    more: place ? bare(text.split(place)[1]!.replace(/^[\s,]+/, '')) || null : null,
  };
}

const MATERIAL = new RegExp(`\\b(?:${'soy|wax|beeswax|cotton|linen|wool|merino|leather|suede|silk|cashmere|down|wood|oak|beech|walnut|bamboo|cork|steel|iron|copper|brass|silver|gold|titanium|alumini?um|ceramic|porcelain|stoneware|glass|silicone|rubber|oats?|honey|cocoa|butter|sugar|salt|flour|rye|wheat|milk|'
  + 'chicken|beef|salmon|turkey|lamb|rice|nuts?|almonds?|dates?|fruit|vegetables?|herbs?|spices?|beans|caffeine|collagen|retinol|niacinamide|zinc|magnesium|protein|fib(?:re|er)|shea|aloe|ingredients?'})\\b|\\d\\s?%`, 'i');
const COMPARES = /^(?:half|twice|as|less|more|lighter|stronger|softer|better|works?|good|goes|safe|like)\b|\b(?:than|cheaper|off|or)\b/i;
const LEFT_OUT = /^(?:no|zero|without|free (?:from|of))\s+(?!more\b|longer\b|one\b|need\b|matter\b|trick|.*\b(?:after|afterwards|again|anymore|later|between)\b)/i;

/** What is in it: "Soy wax, no paraffin", "60% chicken". Not what it does, how it was made or what it is better than. */
export const isInside = (text: string): boolean => MATERIAL.test(text) && countWords(text) <= 8 && !isWhole(text) && !does(text) && !isMade(text) && !senseIn(text) && !COMPARES.test(text) && !LEFT_OUT.test(text);
/** What was left out on purpose: "No wheat." */
const leftOut = (texts: readonly string[]): string[] => filled(texts.flatMap((t) => t.split(/\s*[,;]\s*(?:and\s+)?/)).filter((p) => LEFT_OUT.test(p) && countWords(p) <= 5).map((p) => `${upper(p.replace(/^(?:zero|without|free (?:from|of))\s/i, 'no '))}.`));

// ---------------------------------------------------------------------------------------------------------------------
// Presents, dates and offers

const PRESENTS: [RegExp, string][] = [
  [/\bchristmas|\bxmas\b/i, 'Christmas'], [/\bhanukk?ah|\bchanukah/i, 'Hanukkah'], [/\beid\b/i, 'Eid'], [/\bdiwali\b/i, 'Diwali'], [/\bmother'?s'? day/i, "Mother's Day"], [/\bfather'?s'? day/i, "Father's Day"], [/\bvalentine/i, "Valentine's Day"], [/\beaster\b/i, 'Easter'],
  [/\bbirthdays?\b/i, 'birthday'], [/\bweddings?\b/i, 'wedding'], [/\bhousewarming/i, 'housewarming'], [/\bgraduation/i, 'graduation'], [/\bsecret santa/i, 'Secret Santa'],
];
/** Days in everybody's calendar, as opposed to somebody's birthday. */
const ON_A_DATE = /^(?:Christmas|Hanukkah|Eid|Diwali|Easter)$|Day$/;
const PRESENT = /\b(?:gifts?|gifting|presents?|to give)\b/i;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONTH = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const DATE = new RegExp(`\\b(?:(?:the )?\\d{1,2}(?:st|nd|rd|th)?(?: of)? ${MONTH}|${MONTH} \\d{1,2}(?:st|nd|rd|th)?)\\b`, 'i');
/** Black Friday says when something begins, not until when to order. */
const WEEKDAY = /(?<!\b(?:black|good|cyber|easter) )\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b/i;
/** "18 Dec" the way it is said: "18 December". */
const dateIn = (text: string): string | undefined => DATE.exec(text)?.[0].replace(new RegExp(`\\b${MONTH}\\b`, 'i'), (m) => MONTHS.find((name) => name.slice(0, 3).toLowerCase() === m.slice(0, 3).toLowerCase())!);
const dayIn = (text: string): string | null => dateIn(text) ?? WEEKDAY.exec(text)?.[0] ?? null;

export interface Occasion {
  /** "Christmas", or what was typed when it is none of the usual ones. */
  name: string | null;
  /** Whether people buy it for somebody else. */
  present: boolean;
  /** The last day to order. */
  until: string | null;
}

/** What people buy it for. The field for it counts most, then what is said about the people and the product. A date in the offer alone makes nothing a present. */
export function occasionOf(product: Product): Occasion | null {
  const typed = product.occasion?.trim() ?? '';
  const about = [product.description, ...product.benefits, ...product.audiences.flatMap((a) => [a.name, ...a.pains, ...a.desires, ...a.language])].join(' · ');
  const given = PRESENT.test(`${typed} · ${about}`);
  /** Earrings that are "good enough for a wedding" are not a wedding present, unless somebody speaks of presents. */
  const named = (text: string, sure = true) => PRESENTS.find(([test, name]) => test.test(text) && (sure || ON_A_DATE.test(name)))?.[1] ?? null;
  const name = named(typed) ?? named(about, given);
  if (!typed && !given && !name) return null;
  return { name: name ?? named(product.offer) ?? (bare(typed.split(/,|\border|\buntil|\blast/i)[0]!) || null), present: given || !!name, until: dayIn(typed) };
}

/** The ways shops say until when to order. "Delivered by Friday" and "free delivery until Sunday" are something else. */
const LAST_ORDERS = /\border(?:s|ed|ing)?(?: (?:it|yours|them|now|online|placed|received)){0,2} (?:by|before|until|no later than)\b|\borders? (?:close|end|stop)s?\b|\b(?:last|final|latest) (?:[\w']+ ){0,2}?(?:orders?|ordering|day to order|posting|postage|shipping|dispatch)\b|\border(?:ing)? (?:deadline|cut-?off)\b/i;

/** What a page says about the last day to order, the way the field for it holds it: "Christmas, last orders 18 December". And the lines it stands in. */
export function lastOrdersIn(lines: readonly string[]): { occasion: string; said: string[] } | null {
  for (const [i, line] of lines.entries()) {
    if (!LAST_ORDERS.test(line)) continue;
    const next = lines[i + 1] ?? '';
    // "Last orders for Christmas" is often a heading, with the date below it.
    const said = dayIn(line) || countWords(next) > 4 ? [line] : [line, next];
    const name = [...said, lines[i - 1] ?? '', next].flatMap((text) => PRESENTS.find(([test, name]) => ON_A_DATE.test(name) && test.test(text))?.[1] ?? [])[0];
    // "Order by Thursday for Saturday" is what the shop says every week.
    const until = (name ? dayIn : dateIn)(said.join(' '));
    if (until) return { occasion: `${name ? `${name}, last` : 'Last'} orders ${until}`, said };
  }
  return null;
}

const COUNTS: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6 };

export interface Bundle {
  count: number;
  /** "Three for £72" */
  text: string;
  /** "£24 each", when that is less than one alone. */
  each: string | null;
}

export function bundleIn(offer: string, price: string | null): Bundle | null {
  const [text, number, amount] = /\b(\d|two|three|four|five|six) for ([£$€]\s?\d(?:[\d.,]*\d)?)/i.exec(offer) ?? [];
  const count = COUNTS[number?.toLowerCase() ?? ''] ?? Number(number);
  const whole = amount ? amountIn(amount) : null;
  if (!text || !whole || !(count > 1)) return null;
  const one = price ? amountIn(price) : null;
  const each = whole.value / count;
  return { count, text: upper(text), each: one && each < one.value ? `${money(whole.symbol, each)} each` : null };
}

/** Until when, said at the end of an offer. "Order by Friday" is part of the deal itself, and "through our app" is no date. */
const UNTIL = new RegExp(`[\\s,.;:–—-]+((?:(?:only|valid|now) )?(?:until|till|ends?(?: on)?|ending|through(?=[^,.;!]*(?:\\d|day\\b|\\b${MONTH}\\b))) [^,.;!]{3,32}|while (?:stocks?|supplies) lasts?|(?:today|tonight|this (?:week|weekend|month)) only)[.!]?\\s*$`, 'i');

/** An offer in two parts, for two sizes of letters: "Free shipping" and "Until 31 January". One that says no end has none, and nobody may make one up. */
export function dealOf(offer: string): { deal: string; until: string | null } {
  const said = UNTIL.exec(offer)?.[1];
  const deal = said ? bare(offer.slice(0, offer.lastIndexOf(said))) : '';
  return said && deal ? { deal, until: upper(said) } : { deal: offer.trim(), until: null };
}

/** The terms, said to somebody: "Returns within 30 days" becomes "You've got 30 days to send it back." */
export function asTerms(typed: string): string {
  const [, free, time] = /^(free )?returns?\s+(?:within|for|up to|in)\s+(\d+\s+\w+|[a-z]+ (?:days|weeks|months|years))$/i.exec(bare(typed)) ?? [];
  return time ? `You've got ${time} to send it back${free ? ', and that\'s free' : ''}.` : `${upper(bare(typed))}.`;
}

// ---------------------------------------------------------------------------------------------------------------------
// What others say

const REVIEWS = /(\d[\d.,]*\+?(?:\s?k\+?)?)\s*(?:verified |customer |five-star |5-star )?(reviews?|ratings?)/i;

export interface Crowd {
  /** Out of five. */
  rating: string | null;
  /** How many: "2,140". */
  reviews: string | null;
  /** The same with the word that was typed, because ratings are not reviews: "3,100 ratings". */
  crowd: string | null;
  /** Any other number: "1,900 people have baked with it". */
  others: string[];
}

export function crowdIn(proof: readonly ProofPoint[]): Crowd {
  const stats = proof.filter((p) => p.kind === 'stat' && p.text.trim()).map((p) => bare(p.text));
  const numbers = stats.join(' · ');
  const [, reviews, noun] = REVIEWS.exec(numbers) ?? [];
  return { rating: ratingIn(numbers), reviews: reviews ?? null, crowd: reviews ? `${reviews} ${noun!.toLowerCase()}` : null, others: stats.filter((s) => !ratingIn(s) && !REVIEWS.test(s)) };
}

/** Bought over and over, so that paying once is an answer. */
const BOUGHT_AGAIN = /\b(?:new|another|replac\w+|buy\w*|bought|throw\w*)\b.*\b(?:every|again|each|years?)\b/i;

/** Answers a doubt with the fact that speaks to it. Null when none does: "Does it rust?" answered with the return terms sounds like a yes. `ownWords` say what it is, so sharing one of them with the doubt answers nothing. */
function answerTo(doubt: string, claims: readonly string[], pains: readonly string[], ownWords: readonly string[], { price, terms, lasting, unitprice, crowd, rivals, claim }: Known): string | null {
  const with_ = (test: RegExp) => claims.find((c) => test.test(c)) ?? null;
  if (/expens|pric|cost|cheap|worth|money|afford|\ba lot\b|too much/i.test(doubt)) {
    if (lasting?.[0] && unitprice?.[0]) return `${lasting[0]} That's ${unitprice[0]}.`;
    if (!price?.[0]) return null;
    return /\?$/.test(doubt) ? `It's ${price[0]}.` : pains.some((p) => BOUGHT_AGAIN.test(p)) && !/ a \w+$/.test(price[0]) ? `It's ${price[0]}, once.` : null;
  }
  // "Does it itch?" is answered by "Warm without the itch". Whether something is safe is not answered by a word it shares.
  const shared = /\b(?:safe\w*|secure|danger\w*|allerg\w*|harm\w*)\b/i.test(doubt) ? [] : keywords(doubt).filter((w) => !ownWords.includes(w) && !MATERIAL.test(w));
  const speaking = claims.find((c) => shared.some((w) => keywords(c).includes(w)));
  if (speaking) return speaking;
  if (/heavy|weigh|big|bulky|size|small/i.test(doubt)) return with_(/\bkg\b|\blbs?\b|weight|light|\bcm\b|inch|size|fits/i);
  if (/\btime\b|busy|long/i.test(doubt)) return with_(/\d+ (?:minutes?|hours?|lessons?)|weekend|(?:mon|tues|wednes|thurs|fri|satur|sun)day|by itself/i);
  if (/hard|difficult|complicat|clean|maintain|care|learn/i.test(doubt)) return with_(/easy|easily|minutes?|seconds?|dishwasher|wipe|by itself/i);
  if (/last|break|durab|wear|quality|flimsy/i.test(doubt)) return with_(/\d+ years?|warranty|lifetime|tested/i) ?? terms?.[0] ?? null;
  if (/really|true|scam|believe|gimmick|does it work/i.test(doubt)) return crowd?.[0] ? `${upper(crowd[0])}. You can read them.` : null;
  if (/\b(?:like|suit|fussy|wrong|regret|if it)\b/i.test(doubt)) return terms?.[0] ?? null;
  // "I can do that in a spreadsheet" is about what they use now.
  return rivals?.some((r) => keywords(doubt).includes(keywords(r).at(-1) ?? '')) ? (claim?.[0] ?? null) : null;
}

// ---------------------------------------------------------------------------------------------------------------------
// All of it

/** Shelves of a shop. "£79 for cookware?" is not a question anybody asks. */
const DEPARTMENT = /(?:ware|care|cosmetics|ceramics|clothing|fashion|furniture|jewell?er?y|decor|accessories|electronics|camping|cycling)$/i;
/** What stands behind "£28 for": the thing in its name, or the kind that was typed when that names one. */
function thingOf({ name, category }: Product): string | null {
  const kind = category.trim();
  const found = SHOP_KINDS.map((k) => k.words.exec(kind)).find((at) => at && at.index + at[0].length === kind.length);
  return thingIn(name) ?? thingIn(kind.replace(/\b[a-z]/g, upper)) ?? (found && !DEPARTMENT.test(kind) ? lower(kind) : null);
}

/** Something that has to be paid for again and again. */
const COSTS = /\b(?:buy(?:ing|s)?|bought|replac\w+|throw\w*|bin(?:ned|ning)?|wast\w+|spend\w*|spent|costs? (?:a|too|more|so|me|us|you)|pay(?:ing|s)?|paid|bills)\b|\ba new\b.*\bevery (?:week|month|year|season)\b|[$€£]\s?\d/i;
/** Not to be seen in the first seconds, so nobody can be told to watch it. */
const LATER = /\b(?:(?:\d+|an?|one|two|half an) ?(?:h|hours?|days?|weeks?|months?|years?|winter|summer|season)|(?:\d\d|ten|fifteen|twenty|thirty|forty) minutes|next (?:day|morning|week)|overnight|all (?:day|night|week)|lasts?|lifetime|for life)\b/i;

export interface Spoken {
  /** "the Halden pan", or "it" while there is no name. */
  name: string;
  /** Boots and sheets are "they". */
  many: boolean;
  /** Eaten, drunk or rubbed in: people ask what is in it. Of anything else they ask what it is made of. */
  usedUp: boolean;
  software: boolean;
}

/** Everything that is certain, by the name of its slot. */
export function knownOf(product: Product, { name, many, usedUp, software }: Spoken): Known {
  const [benefits, features] = [product.benefits, product.features].map((list) => list.map(bare).filter(Boolean)) as [string[], string[]];
  const texts = [...benefits, ...features, ...product.description.split(/(?<=[.!?])\s+/).map(bare).filter(Boolean)];
  const sentence = (text: string) => (many ? aboutMany(asSentence(text)) : asSentence(text));
  /** Our own words about one of a thing, for things that come in twos and more. */
  const plural = (text: string) => (many ? aboutMany(text).replace('send it back', 'send them back').replace(' this by hand', ' these by hand') : text);
  const price = asPrice(product.price);
  // "Smells of almost nothing" is worth saying, and nothing to close your eyes for.
  const sense = firstOf(texts.filter((t) => !/\bnothing\b/i.test(t)), senseIn);
  const making = firstOf(texts, makingIn);
  const inside = [...benefits, ...features].filter(isInside).map((t) => upper(t.replace(/^(?:it'?s )?(?:made (?:of|from|with)|contains?)\s+/i, '')));
  const without = leftOut([...benefits, ...features]);
  const leaves = without.length > 1 ? without.slice(0, 3) : [];
  const use = price ? perUse(price, [...features, ...texts]) : null;
  const occasion = occasionOf(product);
  const bundle = bundleIn(product.offer, price);
  const offer = bare(product.offer);
  const thing = software ? null : thingOf(product);
  const claims = benefits.filter((t) => !senseIn(t) && !isMade(t) && !isInside(t) && !LEFT_OUT.test(t) && !LASTS.test(t));
  const claim = claims.map((t) => (does(t) && name !== 'it' ? sentence(t).replace(/^(?:It|They) /, `${upper(name)} `) : isWhole(t) ? sentence(t) : asLines(t)));
  const left = listed(leaves.map((w) => lower(bare(w))));
  const difference = (software ? [claims[0], left, inside[0]] : [inside[0], left, making?.run, claims[0]]).find(Boolean);
  const { rating, crowd, others } = crowdIn(product.proof);
  const guarantee = product.proof.find((p) => p.kind === 'guarantee' && p.text.trim());
  const pains = product.audiences.flatMap((a) => a.pains);
  const painsaid = filled(pains.map(asSaid));
  const known: Known = {
    // As a label: "Fig & Cedar candle".
    title: filled([name !== 'it' && upper(name.replace(/^the /, ''))]),
    price: filled([price]),
    senses: filled([sense?.lines]), senserun: filled([sense?.run]), sense: filled([sense?.verb]),
    painsaid, painasked: filled(pains.map(asQuestion)), costly: painsaid.filter((text) => COSTS.test(text)),
    rivals: filled(product.competitors.map(asRivals)), claim: filled(claim), happens: filled(claims.filter((t) => (does(t) || (isWhole(t) && !/^(?:you|we)\b/i.test(t))) && !LATER.test(t)).map(sentence)),
    made: filled([making?.lines]), maderun: filled([making?.run]), madeby: filled([making?.by && plural(making.by)]), mademore: filled([making?.more]), place: filled([making?.place]),
    contents: filled([!software && inside[0] && `What's ${usedUp ? 'in it' : 'it made of'}? ${inside[0]}.`]), inside: inside.slice(0, 1), without: filled([leaves.join(' ')]),
    // Once for the screen, "sorts every purchase by itself", and once to be said, "It sorts every purchase by itself."
    difference: filled([difference && lower(difference)]), contrast: filled([difference && (difference === claims[0] ? sentence(difference) : `${upper(difference)}.`)]),
    unitprice: filled([use?.text]), sum: filled([use?.sum]), lasting: filled([use?.typed && sentence(use.typed)]),
    agift: filled([occasion?.present && oneOf(`${occasion.name ? `${occasion.name} ` : ''}${isBritish(product) ? 'present' : 'gift'}`)]), occasion: filled([occasion?.name && ON_A_DATE.test(occasion.name) && occasion.name]), orderby: filled([occasion?.until]),
    bundle: filled([bundle?.text]), each: filled([bundle?.each]), share: filled([bundle && occasion?.present && bundle.count < 5 && `${['', 'One', 'Two', 'Three'][bundle.count - 1]} to give, one to keep.`]),
    // "It's £28, or three for £72": only an offer about more of the same goes on in the same sentence.
    oroffer: filled([offer && (bundle ? `, or ${lower(offer)}` : `. ${upper(offer)}`)]),
    athing: filled([thing && oneOf(thing)]), opening: openingsFor(product),
    terms: filled([guarantee && plural(asTerms(guarantee.text))]), rating: filled([rating]), crowd: filled([crowd]), stat: others,
  };
  const answered = product.objections.flatMap((o) => {
    const doubt = asDoubt(o);
    const answer = doubt && answerTo(doubt, [...benefits, ...features].map(sentence), pains, keywords(`${product.name} ${product.category}`), known);
    if (!answer) return [];
    const asks = /\?$/.test(doubt);
    return [{ doubt: `${upper(doubt)}${asks ? '' : '.'}`, reply: `${asks ? 'Fair question.' : 'Fair.'} ${plural(answer)}`, answer: plural(answer) }];
  });
  return { ...known, doubt: answered.map((a) => a.doubt), reply: answered.map((a) => a.reply), answer: answered.map((a) => a.answer) };
}

const BRITISH = /£|\b(?:colours?|favourite|flavour\w*|grey|jewellery|cosy|pyjamas|aluminium|organis\w+|realis\w+|litres?|metres?|postcode|jumper|yorkshire|leeds|london|england|scotland|wales|bristol|manchester|cornwall|uk|britain|british|ireland|irish)\b/i;
/** How its owner spells. Pounds and British words say so, dollars say the opposite, and in the rest of Europe people learn British spelling. */
export function isBritish(product: Product): boolean {
  const text = [product.price, product.offer, product.name, product.description, ...product.benefits, ...product.features, ...product.audiences.flatMap((a) => [a.name, ...a.pains])].join(' ');
  return !/(?:^|[^A-Z])\$|\bUSD\b/.test(product.price) && (/£|€|\b(?:GBP|EUR|CHF|kr|AU\$|A\$)/.test(product.price) || BRITISH.test(text));
}
