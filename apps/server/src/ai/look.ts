/** What a shop looks like: the colours of its text, its ground and its buttons, and its typefaces, read from the style sheets that are written into the page. */
import type { PageLook } from '@cutroom/core';

interface Rule {
  selectors: string[];
  set: Map<string, string>;
}

const MAX_RULES = 5000;

function withoutComments(css: string): string {
  let out = '';
  for (let at = 0; ; ) {
    const start = css.indexOf('/*', at);
    if (start < 0) return out + css.slice(at);
    out += css.slice(at, start);
    const end = css.indexOf('*/', start + 2);
    if (end < 0) return out;
    at = end + 2;
  }
}

/** Of rules inside of other ones, such as @media, only the inner ones say how something looks. */
function rulesIn(css: string): Rule[] {
  return withoutComments(css).split('}', MAX_RULES).flatMap((piece): Rule[] => {
    const brace = piece.lastIndexOf('{');
    if (brace < 0) return [];
    const head = piece.slice(piece.lastIndexOf('{', brace - 1) + 1, brace);
    const set = new Map(piece.slice(brace + 1).split(';').flatMap((line): [string, string][] => {
      const colon = line.indexOf(':');
      return colon < 0 ? [] : [[line.slice(0, colon).trim().toLowerCase(), line.slice(colon + 1).replace(/!important/i, '').trim()]];
    }));
    return [{ selectors: head.split(',').map((s) => s.trim().toLowerCase()), set }];
  });
}

const hex = (parts: number[]): string => `#${parts.map((n) => Math.min(255, n).toString(16).padStart(2, '0')).join('')}`;

/** The first colour in a value. Null when there is none, or it cannot be seen. */
function colorIn(value: string): string | null {
  const [, short] = /#([\da-f]{3,8})\b/i.exec(value) ?? [];
  if (short) {
    const digits = short.length < 6 ? [...short].map((d) => d + d).join('') : short;
    return digits.length < 6 || (digits.length === 8 && digits.endsWith('00')) ? null : `#${digits.slice(0, 6).toLowerCase()}`;
  }
  const [, r, g, b, alpha] = /rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})\s*(?:[,/]\s*([\d.]{1,6}))?/i.exec(value) ?? [];
  if (r) return alpha !== undefined && Number(alpha) === 0 ? null : hex([Number(r), Number(g), Number(b)]);
  return /^\s*white\b/i.test(value) ? '#ffffff' : /^\s*black\b/i.test(value) ? '#000000' : null;
}

/** How far a colour is from grey, 0 to 1. */
const strength = (color: string): number => {
  const parts = [1, 3, 5].map((i) => Number.parseInt(color.slice(i, i + 2), 16));
  return (Math.max(...parts) - Math.min(...parts)) / 255;
};

const PAGE = /^(?::root|html|body)$/;
const HEADING = /^(?:h[12]|\.h[12]|\.title|\.product__title(?: h1)?)$/;
const BUTTON = /(?:^|[\s.#_-])(?:button|btn|buy|cta|add-?to-?(?:cart|bag|basket)|submit)(?:$|[\s.#_-])/;
/** Pointed at, switched off or outlined, it does not have its usual colour. */
const UNUSUAL = /:|disabled|secondary|tertiary|outline|link|close|menu/;

export function lookOf(css: string, themeColor = ''): PageLook {
  const rules = rulesIn(css);
  const variables = new Map<string, string>();
  for (const { set } of rules) for (const [name, value] of set) if (name.startsWith('--') && !variables.has(name)) variables.set(name, value);
  const settled = (value: string): string => {
    let now = value.slice(0, 500);
    for (let i = 0; i < 5 && now.includes('var('); i++) now = now.replace(/var\(\s*(--[\w-]+)\s*(?:,([^()]*))?\)/g, (_, name: string, other?: string) => variables.get(name)?.slice(0, 500) ?? other ?? '').slice(0, 1000);
    return now.trim();
  };
  const values = (on: (selector: string) => boolean, ...names: string[]): string[] => rules.filter(({ selectors }) => selectors.some(on)).flatMap(({ set }) => names.flatMap((name) => (set.has(name) ? [settled(set.get(name)!)] : [])));
  const colors = (on: (selector: string) => boolean, ...names: string[]): string[] => values(on, ...names).flatMap((value) => colorIn(value) ?? []);
  const isPage = (selector: string) => PAGE.test(selector);
  const [text] = colors(isPage, 'color');
  const [ground] = colors(isPage, 'background-color', 'background');
  const buttons = colors((s) => BUTTON.test(s) && !UNUSUAL.test(s), 'background-color', 'background').filter((c) => c !== ground);
  const theme = colorIn(themeColor);
  const accent = [...buttons, ...(theme ? [theme] : [])].find((c) => strength(c) > 0.15) ?? buttons[0];
  const [bodyFont] = values(isPage, 'font-family');
  const [headingFont] = values((s) => HEADING.test(s), 'font-family');
  return { ...(text ? { text } : {}), ...(ground ? { ground } : {}), ...(accent ? { accent } : {}), ...(headingFont ?? bodyFont ? { headingFont: (headingFont ?? bodyFont)! } : {}), ...(bodyFont ? { bodyFont } : {}) };
}
