/** What a brand guide says about the look, in the terms of the brand kit: the colours with what each is for, the typefaces, and what captions look like. */
import { contrast, readableOn, type FontFamily } from '@cutroom/core';
import type { Block } from '../lib/docs';
import { brandPalette } from './colors';
import { typeface, type OwnCaptions } from './shop';

export interface Swatch {
  hex: string;
  /** "Deep green" */
  name: string;
  /** "Backgrounds, text on light" */
  use: string;
}

export interface GuideLook {
  /** Text, background, accent, then the rest, as the brand kit has them. */
  colors?: string[];
  headingFont?: string;
  headingWeight?: number;
  bodyFont?: string;
  /** What the guide sets its titles in, when that is not here and something close takes its place. */
  instead?: string;
  captions?: OwnCaptions;
  swatches: Swatch[];
}

interface Line {
  text: string;
  heading: boolean;
}
const linesOf = (blocks: readonly Block[]): Line[] =>
  blocks.flatMap((b) => (b.type === 'page' ? [] : b.type === 'list' ? b.items : b.type === 'table' ? b.rows.map((row) => row.join('\t')) : b.text.split('\n')).map((text) => ({ text: text.trim(), heading: b.type === 'heading' }))).filter((l) => l.text);

const HEX = /#(?:[0-9a-f]{6}|[0-9a-f]{3})\b|\bhex\s*:?\s*[0-9a-f]{6}\b/gi;
/** The same colour once more, for other machines: "RGB 31 / 58 / 52". */
const OTHER_NUMBERS = /^(?:(?:rgb|cmyk|hsl|hsb|lab|pantone|pms|ral|ncs)\b.*|[\s\drgbcmyk.,:/%°()-]+)$/i;
const toHex = (found: string): string => {
  const digits = found.replace(/^hex\s*:?\s*|#/gi, '').toLowerCase();
  return `#${digits.length === 3 ? digits.replace(/./g, '$&$&') : digits}`;
};
const trimmed = (text: string): string => text.replace(/^[\s:;,=()[\]|–—-]+|[\s:;,=()[\]|–—-]+$/g, '');

/** Every colour once. Its name stands in front of the number or on the line above, what it is for behind it or on the line below. */
export function swatchesIn(blocks: readonly Block[]): Swatch[] {
  const lines = linesOf(blocks).filter((l) => !OTHER_NUMBERS.test(l.text) || l.text.match(HEX));
  const hexes = lines.map((l) => [...l.text.matchAll(HEX)]);
  const inFront = (i: number): string => trimmed(lines[i]!.text.slice(0, hexes[i]![0]!.index));
  const out: Swatch[] = [];
  const add = (hex: string, name: string, use: string) => {
    if (!out.some((s) => s.hex === hex)) out.push({ hex, name: name.replace(/\s+/g, ' '), use: use.replace(/\s+/g, ' ') });
  };
  lines.forEach(({ text }, i) => {
    const found = hexes[i]!;
    const [above, below] = [lines[i - 1], lines[i + 1]];
    if (found.length > 1) {
      // Side by side, with the names in a row of their own.
      const names = above && !hexes[i - 1]!.length ? above.text.split('\t') : [];
      found.forEach(([hex], n) => add(toHex(hex), names.length === found.length ? trimmed(names[n]!) : '', ''));
    } else if (found.length) {
      const [before, after] = [inFront(i), trimmed(text.slice(found[0]!.index + found[0]![0].length))];
      const name = before || (above && !hexes[i - 1]!.length && !above.heading && above.text.split(' ').length < 6 ? trimmed(above.text) : '');
      // The line below is the name of the next one when that has none in front of its number.
      const next = !below || below.heading || hexes[i + 1]!.length || (hexes[i + 2]?.length === 1 && !inFront(i + 2)) ? '' : below.text;
      const [, first, second] = /^([^:]+):\s*(.+)$/.exec(name) ?? [];
      add(toHex(found[0]![0]), second ?? name, [first, after || next].filter(Boolean).join(', '));
    }
  });
  return out;
}

const FOR = { ground: /\bback ?grounds?\b/i, text: /\b(?:text|type|copy|letters?|headlines?)\b/i, accent: /\b(?:buttons?|accents?|cta|calls? to action|highlights?|links?)\b/i };
/** In the order of the brand kit, as far as the guide says what they are for, and otherwise the way the colours of a logo are sorted. */
export function colorsOf(swatches: readonly Swatch[], current: string[]): string[] {
  const hexes = swatches.map((s) => s.hex);
  const meant = (what: keyof typeof FOR) => swatches.filter((s) => FOR[what].test(`${s.name}, ${s.use}`)).map((s) => s.hex);
  const [accent] = meant('accent');
  const ground = meant('ground').find((hex) => hex !== accent);
  if (!ground) return brandPalette(hexes, current);
  const readable = (hex: string) => hex !== ground && hex !== accent && contrast(hex, ground) >= 4.5;
  const text = meant('text').find(readable) ?? hexes.find(readable) ?? readableOn(ground);
  const first = [text, ground, accent ?? brandPalette(hexes, current)[2]!];
  return [...first, ...hexes.filter((hex) => !first.includes(hex))].slice(0, 8);
}

const WEIGHTS: [RegExp, number][] = [[/\b(?:thin|hairline)\b/i, 100], [/\b(?:extra|ultra)[- ]?light\b/i, 200], [/\blight\b/i, 300], [/\b(?:regular|roman|book)\b/i, 400], [/\bmedium\b/i, 500], [/\b(?:semi|demi)[- ]?bold\b/i, 600], [/\b(?:extra|ultra)[- ]?bold\b/i, 800], [/\b(?:black|heavy)\b/i, 900], [/\bbold\b/i, 700]];
const weightIn = (text: string) => WEIGHTS.find(([name]) => name.test(text));

/** "Poppins SemiBold, sentence case" names one that is here. One that is not is known by its weight: "Gotham Book". */
function faceIn(text: string, here: readonly FontFamily[]): string | null {
  const known = here.filter((f) => new RegExp(`\\b${f.family}\\b`, 'i').test(text)).sort((a, b) => b.family.length - a.family.length)[0];
  if (known) return known.family;
  const [first = ''] = text.split(/[,.;(]/);
  const weight = weightIn(first)?.[0].exec(first);
  const name = weight ? first.slice(0, weight.index).trim() : '';
  return /^\p{Lu}[\w' -]{2,30}$/u.test(name) ? name : null;
}

const SAID_OF: Record<'heading' | 'body' | 'captions', RegExp> = {
  heading: /^(?:headlines?|headings?|headers?|titles?|display|h1)\b/i, body: /^(?:small(?:er)? text|body|copy|text|running text|paragraphs?|everything else)\b/i, captions: /^(?:captions?|subtitles?)\b/i,
};
/** What stands behind "Headlines:", "Captions are set in" and the like. */
function saidOf(lines: readonly Line[], what: keyof typeof SAID_OF): string | null {
  for (const line of lines.filter((l) => !l.heading).flatMap((l) => l.text.split(/(?<=[.!?])\s+(?=\p{Lu})/u))) {
    const said = SAID_OF[what].test(line) && /^.{3,40}?(?::|\t|\s[–—-]\s|\bset in\b|\bin\b)\s*(.+)$/i.exec(line)?.[1];
    if (said) return said;
  }
  return null;
}

/** A colour as people write it: its number, its name in the guide, or black and white. */
function colorNamed(words: string, swatches: readonly Swatch[]): string | null {
  const [hex] = words.match(HEX) ?? [];
  if (hex) return toHex(hex);
  const said = words.toLowerCase();
  const named = swatches.find((s) => s.name && said.includes(s.name.toLowerCase()));
  return named?.hex ?? (/\bwhite\b/.test(said) ? '#ffffff' : /\bblack\b/.test(said) ? '#000000' : null);
}

/** "Poppins, white on a deep green box" */
function captionsIn(said: string, swatches: readonly Swatch[], here: readonly FontFamily[]): OwnCaptions | undefined {
  const face = faceIn(said, here);
  const weight = weightIn(said)?.[1];
  const [, letters, ground] = /(?:^|[,.;]\s*|\s)([^,.;]+?) on (?:an? |the )?([^,.;]+)/i.exec(said) ?? [];
  const fill = colorNamed(letters ?? said, swatches);
  const box = ground ? colorNamed(ground, swatches) : null;
  if (!face && !fill) return undefined;
  return { said: said.replace(/[.\s]+$/, ''), preset: box ? 'broadcast' : 'clean', style: { ...(face ? { font: typeface(face, 1, here).family } : {}), ...(weight ? { weight } : {}), ...(fill ? { fill, activeColor: fill } : {}), ...(box ? { box: { color: box } } : {}) } };
}

/** Null when the paper says nothing about the look. */
export function lookOf(blocks: readonly Block[], here: readonly FontFamily[], current: string[]): GuideLook | null {
  const lines = linesOf(blocks);
  const swatches = swatchesIn(blocks);
  const [titles, small] = [saidOf(lines, 'heading') ?? '', saidOf(lines, 'body') ?? ''];
  const [heading, body] = [faceIn(titles, here), faceIn(small, here)];
  // Behind the first comma it can also say what not to do: "Poppins, never light".
  const weight = weightIn(titles.split(/[,.;(]/)[0]!)?.[1];
  const captions = captionsIn(saidOf(lines, 'captions') ?? '', swatches, here);
  // One colour is somebody's remark, two and more are a palette.
  const colors = swatches.length > 1 ? colorsOf(swatches, current) : undefined;
  if (!colors && !heading && !body && !captions) return null;
  const title = heading ? typeface(heading, 1, here) : null;
  return {
    swatches, ...(colors ? { colors } : {}), ...(title ? { headingFont: title.family, ...(weight ? { headingWeight: weight } : {}) } : {}), ...(title && !title.same ? { instead: heading! } : {}),
    ...(body ? { bodyFont: typeface(body, 2, here).family } : {}), ...(captions ? { captions } : {}),
  };
}
