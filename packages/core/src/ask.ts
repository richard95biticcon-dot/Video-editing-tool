/** What the closing card of an ad says: a line about the offer, and a button that says what to do. */
import { languageIn } from './language';
import type { BrandKit, Product, ScriptBeat } from './types';

/** Words that ask for something when they come first. */
const ASKS = /^(?:shop|get|try|order|buy|start|learn|see|find|take|book|join|download|watch|claim|grab|tap|discover|explore|sign|send|comment|pick|go|check|read|use|add|save|subscribe|reserve|request|compare|meet|visit|call|text|message|choose|build|make)\b/i;
/** Longer than this it does not fit on a button. */
const BUTTON = 26;
/** Small words that nearly every English sentence has, and what offers are made of. Other languages have none of them. */
const ENGLISH = /^(?:the|and|you|your|you're|are|it|it's|its|for|with|this|that|my|not|have|they|from|what|when|just|no|than|don't|i|i'm|our|only|every|until|today|days|off|free|shipping|delivery|returns)$/i;
/** So few words may have none of them: "24 hours cold. Halden bottle, $34." An ad without a voice has no more. */
const FEW = 15;
/** Nobody puts these into a basket. */
const NOT_GOODS = /\b(?:app|software|saas|platform|online course|newsletter|podcast|service|services|agency|clinic|consulting|insurance|bank|law|legal|school|classes|membership|website)\b/i;

/** Whether an ad is in English. Where its own words do not tell, it is in the language in which its product is described. */
function soundsEnglish(text: string, { description, benefits, features }: Pick<Product, 'description' | 'benefits' | 'features'>): boolean {
  const words = text.split(/[^\p{L}'’]+/u).filter(Boolean).map((w) => w.replace('’', '\''));
  if (words.length < 4) return /^[\x20-\x7e]*$/.test(text);
  if (words.filter((w) => ENGLISH.test(w)).length / words.length >= 0.1) return true;
  return words.length < FEW && languageIn(text) === null && languageIn([description, ...benefits, ...features].join('. ')) === 'en';
}

const siteOf = (url: string): string => /^(?:https?:\/\/)?(?:www\.)?([^/?#\s]+\.[^/?#\s]+)/i.exec(url.trim())?.[1] ?? '';

/** How large the offer is on a closing card. "Three for £72" is what the ad is about and may be large, a sentence leaves the first place to the picture and the button. */
export const offerSize = (text: string): number => Math.max(68, Math.round(112 - text.trim().length * 1.6));

/** What it is and what it costs, which nobody should have to remember from the shots before. */
const nameAndPrice = ({ name, price }: Pick<Product, 'name' | 'price'>): string => [name.trim(), price.trim() && `*${price.trim()}*`].filter(Boolean).join('\n');

/** What a beat before the closing card writes in the picture. "Halden pan, $79" is a name and what it costs: there the price has a line of its own, and stands out. */
export function overlayWords({ overlay }: Pick<ScriptBeat, 'overlay'>, { price }: Pick<Product, 'price'>): string {
  const [text, cost] = [overlay.trim(), price.trim()];
  const name = cost && text.endsWith(cost) ? text.slice(0, -cost.length).trimEnd() : '';
  return name.endsWith(',') && !/[*\n]/.test(name) ? nameAndPrice({ name: name.slice(0, -1), price }) : text;
}

/**
 * The line and the button of a closing card. What the script puts on the screen becomes the button when it asks for something in a few words, and the
 * line says what there is to buy. Otherwise it stays a line, and the button says what people know from everywhere, in English, or names the shop's own address.
 */
export function closingWords(beat: Pick<ScriptBeat, 'overlay' | 'button'>, script: { beats: readonly Pick<ScriptBeat, 'vo' | 'overlay'>[] }, { product, brand }: { product: Product; brand: BrandKit }): { line: string; button: string } {
  const said = beat.overlay.trim();
  const own = beat.button?.trim();
  // Neither words nor a button is what somebody wanted to have there.
  if (own === '') return { line: said, button: '' };
  const goods = nameAndPrice(product);
  if (own) return { line: said && said.toLowerCase() !== own.toLowerCase() ? said : goods, button: own };
  const asks = ASKS.test(said);
  if (asks && said.length <= BUTTON) return { line: goods, button: said[0]!.toUpperCase() + said.slice(1) };
  if (asks) return { line: said, button: '' };
  if (soundsEnglish(script.beats.map((b) => `${b.vo} ${b.overlay}`).join(' '), product)) return { line: said || goods, button: NOT_GOODS.test(product.category) ? 'Learn more' : 'Shop now' };
  const site = siteOf(product.url || brand.website);
  return site ? { line: said || goods, button: site } : said.length <= BUTTON && !/\d/.test(said) ? { line: goods, button: said } : { line: said, button: '' };
}
