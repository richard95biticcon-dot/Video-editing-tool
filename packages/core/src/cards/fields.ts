/** What can be written on a ready-made graphic. The Inspector makes its rows from these descriptions and the AI reads them. */
import { inkOn } from '../captions';
import { emptyBrand, emptyProduct } from '../defaults';
import { authorIn } from '../reviews';
import type { BrandKit, CardValue, Project } from '../types';

/** What a new card takes over from the project. */
export interface Given {
  /** The brand's two plain colours by how bright they are, whichever of them it writes with. */
  light: string;
  dark: string;
  accent: string;
  /** The one of those two on which the accent shows best. */
  ground: string;
  heading: string;
  /** How heavy the brand sets its headings, when it says so. */
  headingWeight?: number;
  body: string;
  brand: string;
  logo: string | null;
  price: string;
  benefits: string[];
  /** Something a customer really said, who that is when it is known, and where. */
  review: { text: string; name: string | null; source: string };
}

/** What a new card starts with. */
type Start<T> = T | ((given: Given) => T);

export type CardField = {
  key: string;
  name: string;
  /** What belongs there, when the name does not say it. */
  hint?: string;
  /** Only makes a difference then. */
  when?: (card: CardFields) => boolean;
  /** Seconds until it can be seen. Everything else is there from the start. */
  appears?: (card: CardFields) => number;
  /** What cannot be shown as it is filled in, and what to do about it. Null when all is well. */
  trouble?: (card: CardFields) => string | null;
} & (
  | { type: 'text'; start: Start<string>; max: number; /** One entry per line. */ lines?: boolean; /** Kept with the card, never drawn. */ hidden?: boolean }
  | { type: 'number'; start: number; min: number; max: number; /** Where a slider ends that would be useless with all of the range on it. */ usual?: number; step: number; unit?: string }
  | { type: 'switch'; start: boolean }
  | { type: 'choice'; start: string; options: { value: string; name: string }[] }
  | { type: 'color'; start: Start<string> }
  | { type: 'font'; start: Start<string> }
  | { type: 'picture'; start: Start<string | null> }
);

const brightness = (color: string): number => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255) as [number, number, number];
  return 0.299 * r + 0.587 * g + 0.114 * b;
};
/** How well one colour can be told from another, 0 to 1. */
export const apart = (a: string, b: string): number => Math.abs(brightness(a) - brightness(b));

/** The brand's own text colour on a panel, or plain black or white when the brand has none that can be read there. */
export function readable(panel: string, { light, dark }: Pick<Given, 'light' | 'dark'>): string {
  const ink = apart(light, panel) > apart(dark, panel) ? light : dark;
  return apart(ink, panel) > 0.4 ? ink : inkOn(panel);
}

/** The colours of a brand by what they are good for. */
export function tonesOfBrand({ colors }: Pick<BrandKit, 'colors'>): Pick<Given, 'light' | 'dark' | 'accent' | 'ground'> {
  const plain = emptyBrand().colors as [string, string, string];
  const [ink = plain[0], paper = plain[1], accent = plain[2]] = colors.map((c) => c.slice(0, 7));
  const [dark, light] = brightness(ink) > brightness(paper) ? [paper, ink] : [ink, paper];
  return { light, dark, accent, ground: apart(accent, dark) >= apart(accent, light) ? dark : light };
}

export function givenBy({ brand, ad: { product } }: Pick<Project, 'brand' | 'ad'>): Given {
  const said = product.proof.find((p) => p.kind === 'testimonial' && p.text.trim());
  return {
    ...tonesOfBrand(brand),
    heading: brand.headingFont, ...(brand.headingWeight ? { headingWeight: brand.headingWeight } : {}), body: brand.bodyFont, brand: brand.name.trim() || product.name.trim(), logo: brand.logoAssetId,
    price: product.price.trim(), benefits: product.benefits, review: { text: said?.text.trim() ?? '', name: said ? (authorIn(said.source)?.slice(0, 40) ?? '') : null, source: said?.source.trim() ?? '' },
  };
}

const NOTHING_GIVEN = givenBy({ brand: emptyBrand(), ad: { product: emptyProduct() } as Project['ad'] });

export const startOf = (field: CardField, given = NOTHING_GIVEN): CardValue => (typeof field.start === 'function' ? field.start(given) : field.start);
export const startValues = (fields: readonly CardField[], given?: Given): Record<string, CardValue> => Object.fromEntries(fields.map((f) => [f.key, startOf(f, given)]));

/** The fields of one card. One that was never set, or came with a later version, reads as what a new card starts with. */
export class CardFields {
  private readonly values: Record<string, CardValue>;

  constructor(fields: readonly CardField[], values: Record<string, CardValue>) {
    this.values = { ...startValues(fields), ...values };
  }

  text(key: string): string {
    const value = this.values[key];
    return typeof value === 'string' ? value.trim() : '';
  }

  lines(key: string): string[] {
    return this.text(key).split('\n').map((line) => line.trim()).filter(Boolean);
  }

  number(key: string): number {
    return Number(this.values[key]) || 0;
  }

  on(key: string): boolean {
    return this.values[key] === true;
  }
}
