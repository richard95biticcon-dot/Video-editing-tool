/** What customers have written about the product: who said it, and how one of these stands on a card in an ad. */
import type { Product, ProofPoint } from './types';

const RATING = /\b([1-5](?:[.,]\d)?)\s*(?:\/\s*5|out of (?:5|five)|stars?|★)/i;
/** Out of five: "4.9". */
export const ratingIn = (text: string): string | null => RATING.exec(text)?.[1]?.replace(',', '.') ?? null;

const NO_NAME = /^(?:app|google|trustpilot|amazon|etsy|ebay|instagram|facebook|tiktok|review|product|page|email|website|web|shop|store|customer|buyer|the|our|a|an|from|on)$/i;

/** Who said it, when a person is named: "Review by Anna, March 2026" is Anna's. */
export function authorIn(source: string): string | null {
  const bareName = source.trim().replace(/^(?:an? )?(?:review|quote|e-?mail|comment|message)\s+(?:by|from)\s+/i, '');
  const name = /^(\p{Lu}[\p{L}'’-]+(?:\s\p{Lu}\.?)?)(?=$|[,(]|\s(?:in|from|on|about)\b)/u.exec(bareName)?.[1];
  return name && !NO_NAME.test(name) ? name : null;
}

const plain = (text: string): string => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const reviewsOf = ({ proof }: Pick<Product, 'proof'>): ProofPoint[] => proof.filter((p) => p.kind === 'testimonial' && plain(p.text));

/** A review of the product by its id, or by its words. */
export const reviewOf = (product: Pick<Product, 'proof'>, wanted: string | null | undefined): ProofPoint | undefined =>
  (wanted ? reviewsOf(product).find((p) => p.id === wanted || plain(p.text) === plain(wanted)) : undefined);

/** The review that is read out in a line, word for word. */
export const reviewIn = (product: Pick<Product, 'proof'>, line: string): ProofPoint | undefined => reviewsOf(product).find((p) => ` ${plain(line)} `.includes(` ${plain(p.text)} `));

export interface ReviewCard {
  text: string;
  name: string;
  /** The small line under the name. */
  about: string;
  stars: number;
  source: string;
}

/** What stands on the card of a review. The stars are those of the shop and need a line that says so: nobody knows how many this one customer gave. */
export function reviewCard({ text, source }: Pick<ProofPoint, 'text' | 'source'>, line: string): ReviewCard {
  const author = authorIn(source);
  // It says nothing new when it is the name once more, or the words of the review.
  const below = (author && plain(line).startsWith(plain(author))) || (plain(line) && plain(text).includes(plain(line))) ? '' : line.trim();
  return { text: text.trim().replace(/^["“”']+|["“”']+$/g, '').trim().slice(0, 500), name: (author ?? below).slice(0, 40), about: author ? below.slice(0, 60) : '', stars: Number(ratingIn(line) ?? 0), source: source.trim().slice(0, 300) };
}
