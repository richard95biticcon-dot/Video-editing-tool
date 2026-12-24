/** Reads a shop page without AI: what can be recognised by its shape. Everything found is shown for the person to confirm. */
import type { ProductPage, ProofPoint } from '@cutroom/core';
import { pricesIn } from '../../../lib/amounts';
import { lastOrdersIn } from './known';
import { asOutcome, asPain, asPrice, asRival, countWords, lower, overlap, sameLine, spokenName, upper } from './wording';

export interface Found {
  name: string;
  callIt: string;
  brand: string;
  price: string;
  offer: string;
  /** What people buy it for, with the last day to order. */
  occasion: string;
  description: string;
  benefits: string[];
  features: string[];
  competitors: string[];
  proof: Pick<ProofPoint, 'kind' | 'text' | 'source'>[];
  pains: string[];
  desires: string[];
}

export function hostOf(url: string): string {
  try {
    return new URL(/^https?:/i.test(url) ? url : `https://${url}`).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** Adds the "https://" people leave out. Null when it is not an address. */
export function asLink(typed: string): string | null {
  const text = typed.trim();
  if (!text || /\s/.test(text)) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
    return url.hostname.includes('.') || url.hostname === 'localhost' ? url.href : null;
  } catch {
    return null;
  }
}

/** What a thing costs, as a note says it: "£28" in "Was £38, now £28. Save £10", and in "28 pounds". */
export function priceIn(text: string): string {
  const prices = pricesIn(text);
  const pounds = /\b(\d+(?:\.\d\d)?) (?:pounds|quid)\b/i.exec(text)?.[1];
  return (prices.find((p) => !p.before) ?? prices[0])?.value ?? (pounds ? `£${pounds}` : '');
}

const GUARANTEE = /\b(?:returns?|refunds?|money.back|guarantee[ds]?|warranty|free trial|risk.free|send it back|\d+ (?:nights?|days?) to try|arrives? (?:broken|damaged))\b/i;
/** "£28 or three for £72" holds an offer: "Three for £72". In a note it is often "three for 72", which gets the currency of the price. */
const SEVERAL = /\b(?:\d{1,2}|two|three|four|five|six|ten) for (?:only |just )?[$€£]?\s?\d+(?:[.,]\d{2})?(?!\d|\s?(?:seconds?|minutes?|hours?|days?|nights?|weeks?|months?|years?|people|persons?)\b)/i;
const SENT = /\b(?:sent|ships?|shipped|dispatched|delivered|delivery|posted)\b.*\b(?:days?|hours?|tomorrow)\b/i;
const OFFER = /\b(?:\d+\s?% off|save (?:[$€£]\s?)?\d+|half price|buy \w+,? get \w+|free (?:\w+ )?(?:shipping|delivery) (?:on|over|with|until|this)|use code \w+|code [A-Z0-9]{4,}|today only|ends (?:on )?\w+|black friday|while (?:stocks?|supplies) last)\b/i;
const NOISE = /\b(?:cookies?|privacy|terms|sign (?:in|up)|log ?in|newsletter|subscribe|add to (?:cart|bag|basket)|checkout|quantity|copyright|all rights|skip to|menu|search|facebook|instagram|tiktok|javascript|sold out|in stock|sku|share|write a review|read more|view all|customer service|wishlist)\b/i;
const MEASURE = /\d+(?:[.,]\d+)?\s?(?:cm|mm|m|in|inch(?:es)?|ft|g|kg|oz|lbs?|ml|l|w|v|mah|gb|tb|°\s?[cf]|°|%|hours?|hrs?|h|minutes?|mins?|years?|pieces?|layers?|watts?)\b/i;
const MADE = /\b(?:made (?:of|from|with|in)|hand[- ]?(?:made|poured|sewn|crafted|painted|woven|knitted|cut)|pre-?\w+ed|stainless|steel|cotton|linen|wool|silk|bamboo|(?:soy |bees)wax|recycled|leather|wood|glass|ceramic|organic|waterproof|dishwasher|compatible|recyclable|vegan|handmade|patented|removable|adjustable)\b/i;

/** Splits running text and bullet lists into short claims. */
export function claims(text: string): string[] {
  const parts = text.replace(/([.!?])\s+(?=[A-Z0-9“"])/g, '$1\n').split(/\n|•|·|\s[–—|]\s|✓|✔|★/).map((s) => s.replace(/\s+/g, ' ').replace(/^[-*\s]+|[.\s]+$/g, '').trim());
  const seen = new Set<string>();
  return parts.filter((s) => {
    const key = sameLine(s);
    if (!key || seen.has(key) || NOISE.test(s) || countWords(s) > 14 || (countWords(s) < 2 && !MEASURE.test(s) && !MADE.test(s)) || /^\W*$/.test(s)) return false;
    seen.add(key);
    return true;
  });
}

const STOPS = /^(?:and|or|but|that|which|while|when|because|so|with|for|in|on|to|is|are|was|were|will|can|has|have|had|it|its|they|you|we|i|ever|before|most|others?|any|expected|usual|other|normal|anything|everything|ours|yours|this|these|those|than|just|at|by|from|of|after|per)$/i;

/** What the page itself compares the product with: "hotter than cast iron" names cast iron. */
export function rivalsIn(text: string): string[] {
  const found: string[] = [];
  for (const [, tail] of text.matchAll(/\b(?:than|instead of|unlike|compared (?:to|with)|replac(?:es|ed)|vs\.?|versus|weight of|price of|half the \w+ of)\s+((?:[\w'-]+\s*){1,5})/gi)) {
    const words = tail!.trim().replace(/^(?:my|your|our|the|a|an|old|regular|traditional|conventional|ordinary|typical)\s+/i, '').split(/\s+/);
    const end = words.findIndex((w) => STOPS.test(w));
    const name = words.slice(0, end < 0 ? 2 : Math.min(end, 3)).join(' ');
    if (name && !/^\d/.test(name) && asRival(name)) found.push(name.toLowerCase());
  }
  return [...new Set(found)];
}

/** What people were rid of: "no more scrubbing", "stopped replacing pans". */
function painsIn(texts: string[]): string[] {
  const found = texts.flatMap((text) => [...text.matchAll(/\b(?:no more|tired of|sick of|fed up with|never again|goodbye to|got rid of|used to (?:hate|dread))\s+([^.,;!?]+)/gi)].map((m) => m[1]!));
  return [...new Set(found.map((p) => asPain(p)).filter((p): p is string => !!p && countWords(p) <= 7))];
}

/** "A pan that heats fast and turns non-stick" makes two claims: "Heats fast" and "Turns non-stick". */
function claimsOf(sentence: string): string[] {
  const after = /\b(?:that|which)\s+(.+)$/i.exec(sentence.replace(/[.\s]+$/, ''))?.[1];
  const parts = after?.split(/,\s*(?:and\s+)?|\s+and\s+/) ?? [];
  return parts.filter((p) => /^\w+s\b/.test(p) && !/^(?:is|was|has|this|its)\b/i.test(p) && countWords(p) <= 9).map((p) => upper(p));
}

/** "4.8 out of 5, 2,140 reviews" is proof, which is read from the rating. It is not something the product does. */
const RATING = /\d\s*(?:\/\s*5\b|out of 5\b|stars?\b)|\d\s*(?:reviews?|ratings?)\b/i;

/** "Fig & Cedar, 220 g, 28 pounds" is the price once more, and nothing the product has. */
function saysPrice(claim: string, price: string): boolean {
  const amount = /\d+/.exec(price)?.[0];
  return !!amount && new RegExp(`[$€£]\\s?${amount}(?!\\d)|(?<![\\d.,])${amount}(?:[.,]00)?\\s?(?:[$€£]|(?:pounds|quid|euros?|dollars)\\b)`, 'i').test(claim);
}

/** Reviews the way people write them down: "My flat smells like a cabin" (Priya), or with the name after a dash. */
export function quotesIn(text: string): Pick<ProductPage, 'reviews'> & { reviewers: Record<string, string> } {
  const signed = [...text.matchAll(/["“]([^"“”\n]{8,300})["”][ \t]*(?:\([ \t]*|[–—~,-][ \t]*)(\p{Lu}[\p{L}.'’]*(?: \p{Lu}[\p{L}.'’]*)?)/gu)].map(([, said, by]) => [said!.trim(), by!] as const).filter(([said]) => countWords(said) > 2);
  const bare = text.split('\n').map((l) => l.trim()).filter((l) => /^["“]/.test(l) && !signed.some(([said]) => l.includes(said)));
  return { reviews: [...signed.map(([said]) => said), ...bare], reviewers: Object.fromEntries(signed) };
}

/** Headings that ask what it smells or tastes like. The line under them is the answer, and often the best one on the page. */
const SENSE = /\b(smell|taste)s?\s+like\b|^(?:the )?(scent|fragrance|flavou?r)$/i;

/** The text without its headings and reviews, and what stands under a heading about the scent or the taste as a claim of its own. */
function underHeadings({ text, headings = [], reviews, reviewers = {} }: ProductPage): { text: string; sensed: string[] } {
  const known = new Set([...headings, ...Object.values(reviewers)].map(sameLine));
  const [kept, sensed]: [string[], string[]] = [[], []];
  let asked: string | null = null;
  for (const line of reviews.filter(Boolean).reduce((rest, review) => rest.replaceAll(review, '\n'), text).split('\n')) {
    if (known.has(sameLine(line))) {
      const [found, verb] = SENSE.exec(line.trim()) ?? [];
      asked = found ? (/taste|flavou?r/i.test(verb ?? found) ? 'Tastes' : 'Smells') : null;
    } else if (asked && countWords(line) <= 24 && !/\b(?:smell|taste)/i.test(line)) {
      sensed.push(`${asked} of ${lower(line.trim().replace(/[.\s]+$/, ''))}`);
      asked = null;
    } else kept.push(line);
  }
  return { text: kept.join('\n'), sensed };
}

export function readPage(page: ProductPage): Found {
  const source = hostOf(page.url);
  const name = page.title.split(/\s[|–—]\s/)[0]!.trim();
  const reviews = page.reviews.map((r) => r.replace(/\s+/g, ' ').trim()).filter((r) => r && countWords(r) <= 60);
  const { text, sensed } = underHeadings(page);
  const all = claims(`${text}\n${page.description}`).filter((c) => overlap(c, name) < 0.99 && !reviews.some((r) => sameLine(r) === sameLine(c)) && ![name, page.description].some((t) => sameLine(t) === sameLine(c)));
  const guarantee = all.filter((c) => GUARANTEE.test(c)).slice(0, 2);
  const isOffer = (c: string) => !guarantee.includes(c) && (SEVERAL.test(c) || OFFER.test(c));
  const price = asPrice(page.price) ?? page.price.trim();
  const [front, back] = [/^\p{Sc}/u, /\s?\p{Sc}$/u].map((sign) => sign.exec(price)?.[0] ?? '');
  const inFull = (several: string) => (/\p{Sc}/u.test(several) ? several : several.replace(/\d+(?:[.,]\d{2})?$/, (n) => `${front}${n}${front ? '' : back}`));
  const [offer = '', ...others] = all.filter(isOffer).map((c) => upper(SEVERAL.test(c) ? inFull(SEVERAL.exec(c)![0]) : c));
  const last = lastOrdersIn(all.filter((c) => !isOffer(c)));
  const rest = all.filter((c) => !guarantee.includes(c) && !isOffer(c) && !last?.said.includes(c) && !/^[$€£]?\s?\d+(?:[.,]\d+)?\s?[$€£]?$/.test(c) && !RATING.test(c) && !saysPrice(c, price));
  const features = [...rest.filter((c) => MEASURE.test(c) || MADE.test(c) || SENT.test(c)), ...others].slice(0, 8);
  const benefits = [...new Set([...sensed, ...page.description.split(/(?<=[.!?])\s+/).flatMap(claimsOf), ...rest.filter((c) => !features.includes(c) && !claimsOf(c).length && countWords(c) <= 9)])].slice(0, 8);
  const rating = page.rating.trim();
  const [stars, count] = [/\d(?:[.,]\d)?/.exec(rating)?.[0], /(\d[\d.,]{1,}|\d+)\s*(?:reviews?|ratings?)/i.exec(rating)?.[1]];
  return {
    name, callIt: spokenName(name), brand: page.brand.trim(),
    price, offer, occasion: last?.occasion ?? '',
    description: page.description.trim(),
    benefits, features,
    competitors: rivalsIn([page.description, page.text, ...reviews].join('. ')).slice(0, 4),
    proof: [
      ...(stars ? [{ kind: 'stat' as const, text: `${stars.replace(',', '.')} out of 5${count ? ` from ${count} reviews` : ''}`, source }] : []),
      ...guarantee.map((text) => ({ kind: 'guarantee' as const, text, source })),
      ...reviews.slice(0, 12).map((text) => ({ kind: 'testimonial' as const, text, source: `Review ${page.reviewers?.[text] ? `by ${page.reviewers[text]} ` : ''}on ${source}` })),
    ],
    pains: painsIn([...reviews, page.text]),
    desires: [...new Set(reviews.flatMap((r) => r.split(/(?<=[.!?])\s+/)).filter((s) => /^(?:my|the|our)\s/i.test(s) && countWords(s) <= 10).map((s) => asOutcome(s)).filter((s): s is string => !!s))].slice(0, 4),
  };
}
