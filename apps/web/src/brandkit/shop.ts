/** The look of a shop as a brand kit: the name, the colours and the typefaces its page uses, in the terms the kit has. */
import { contrast, emptyBrand, type BrandKit, type CaptionStyle, type FontFamily, type ProductPage } from '@cutroom/core';

/** A look for captions that a brand has written down, as the command for the look of new captions takes it. */
export interface OwnCaptions {
  preset: string;
  style: Partial<Pick<CaptionStyle, 'font' | 'weight' | 'fill' | 'activeColor'>> & { box?: { color: string } };
  /** In the words of the paper: "Poppins, white on a deep green box". */
  said: string;
}

export interface ShopBrand {
  kit: Partial<Pick<BrandKit, 'name' | 'website' | 'colors' | 'headingFont' | 'headingWeight' | 'bodyFont' | 'captionPreset'>>;
  /** What the shop writes its titles in, when that is not here and something close takes its place. */
  instead: string | null;
  captions?: OwnCaptions;
}

/** What comes closest to a typeface that is not here. Of the elegant ones here none can be read in small letters. */
const CLOSEST: [RegExp, heading: string, body: string][] = [
  [/mono|courier|consolas|menlo/i, 'JetBrains Mono', 'JetBrains Mono'],
  [/didot|bodoni|playfair/i, 'Playfair Display', 'Inter'],
  [/(?<!sans[- ]?)serif|georgia|garamond|times|caslon|baskerville|merriweather|lora/i, 'DM Serif Display', 'Inter'],
  [/futura|gotham|avenir|proxima|circular|gilroy|gothic/i, 'Montserrat', 'Montserrat'],
  [/cursive|script|hand/i, 'Caveat', 'Inter'],
  [/./, 'Inter', 'Inter'],
];

/** Captions that go with titles like these. Loud ones under a quiet shop look like somebody else's ad. */
const CAPTIONS: Partial<Record<FontFamily['mood'], string>> = { elegant: 'editorial', technical: 'terminal' };

const plain = (name: string): string => ` ${name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
const firstOf = (stack: string): string => (stack.split(',')[0] ?? '').trim().replace(/^["']|["']$/g, '');

/** The one that is here for a typeface that somebody names. `use` is 1 for titles and 2 for small text. */
export function typeface(stack: string, use: 1 | 2, here: readonly FontFamily[]): { family: string; same: boolean } {
  const first = plain(firstOf(stack));
  const same = here.find((f) => first.includes(plain(f.family)));
  return same ? { family: same.family, same: true } : { family: CLOSEST.find(([names]) => names.test(stack))![use], same: false };
}

/** Null when the page says nothing that a brand kit could use. */
export function brandOfShop({ url, brand, look = {} }: Pick<ProductPage, 'url' | 'brand' | 'look'>, here: readonly FontFamily[]): ShopBrand | null {
  const { text, ground = '#ffffff', accent, headingFont, bodyFont } = look;
  const readable = !!text && contrast(text, ground) >= 4.5;
  const heading = headingFont ? typeface(headingFont, 1, here) : null;
  const captionPreset = CAPTIONS[here.find((f) => f.family === heading?.family)?.mood ?? 'clean'];
  const kit: ShopBrand['kit'] = {
    ...(brand.trim() ? { name: brand.trim() } : {}),
    // A shop without a coloured button sets them in the colour of its text.
    ...(readable && (accent || look.ground) ? { colors: [text, ground, accent ?? text] } : {}),
    ...(heading ? { headingFont: heading.family } : {}),
    ...(bodyFont ? { bodyFont: typeface(bodyFont, 2, here).family } : {}),
    ...(captionPreset ? { captionPreset } : {}),
  };
  if (!Object.keys(kit).length) return null;
  const host = URL.canParse(url) ? new URL(url).hostname.replace(/^www\./, '') : '';
  return { kit: { ...kit, ...(host ? { website: host } : {}) }, instead: heading && !heading.same ? firstOf(headingFont!) : null };
}

/** What of it is new to a kit. A name and an address that somebody typed stay, and so do captions that somebody chose. */
export function newToKit({ name, website, ...kit }: ShopBrand['kit'], now: BrandKit): ShopBrand['kit'] {
  return {
    ...(name && !now.name.trim() ? { name } : {}), ...(website && !now.website.trim() ? { website } : {}),
    ...(kit.colors && kit.colors.some((color, i) => color !== now.colors[i]) ? { colors: kit.colors } : {}),
    ...(kit.headingFont && kit.headingFont !== now.headingFont ? { headingFont: kit.headingFont } : {}),
    ...(kit.headingWeight && kit.headingWeight !== now.headingWeight ? { headingWeight: kit.headingWeight } : {}),
    ...(kit.bodyFont && kit.bodyFont !== now.bodyFont ? { bodyFont: kit.bodyFont } : {}),
    ...(kit.captionPreset && now.captionPreset === emptyBrand().captionPreset && !now.captionStyle ? { captionPreset: kit.captionPreset } : {}),
  };
}
