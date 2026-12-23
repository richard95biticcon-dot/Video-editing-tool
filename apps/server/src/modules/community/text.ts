/** Text helpers of the community module: excerpts, slugs and search patterns. */

export const EXCERPT_LENGTH = 280;

/** Plain text for feed cards and search results: Markdown syntax removed, whitespace collapsed, cut at a word. */
export function excerptOf(markdown: string, max = EXCERPT_LENGTH): string {
  const text = markdown
    .replace(/(^|\n)(```|~~~)[^\n]*\n[\s\S]*?(\n\2[^\n]*|$)/g, ' ')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/<\/?[a-zA-Z][^>\n]*>/g, ' ')
    // table separator rows, then the cell borders of the remaining rows
    .replace(/^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/gm, ' ')
    .replace(/\|/g, ' ')
    // quote markers (also on otherwise empty lines), heading and list markers, task boxes
    .replace(/^(\s{0,3}>)+\s?/gm, '')
    .replace(/^\s{0,3}(#{1,6}|[-*+]|\d+[.)])\s+(\[[ xX]\]\s+)?/gm, '')
    .replace(/^\s*([-*_])(\s*\1){2,}\s*$/gm, ' ')
    .replace(/[*~`]+/g, '')
    // An underscore is emphasis only at the edge of a word: "_this_" loses them, "@leo_brandt" and "snake_case" keep theirs.
    .replace(/(?<![\p{L}\p{N}])_+|_+(?![\p{L}\p{N}])/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).replace(/[\s.,;:!?-]+$/, '')}…`;
}

/** "Offers & Pricing" -> "offers-pricing". Empty when the name has no letters or digits. */
export function slugify(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/, '');
}

/** A `LIKE ... ESCAPE '\'` pattern that matches the text anywhere. */
export function likePattern(text: string): string {
  return `%${text.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

const MAX_SEARCH_TERMS = 8;
/** Shorter than this, the last word matches as a whole word: "ma" as a prefix is most of what anyone has written. */
const MIN_PREFIX_LENGTH = 3;

/**
 * An FTS5 query for what a member typed: every word must match, the last one as a prefix once it has three
 * characters ("pri" finds "pricing"). Words are quoted, so nothing a member types is read as FTS syntax. Null
 * when there is no word.
 */
export function ftsQuery(text: string): string | null {
  const words = text.toLowerCase().match(/[\p{L}\p{N}]+/gu)?.slice(0, MAX_SEARCH_TERMS) ?? [];
  if (words.length === 0) return null;
  return words.map((word, index) => (index === words.length - 1 && word.length >= MIN_PREFIX_LENGTH ? `"${word}"*` : `"${word}"`)).join(' ');
}

/** `?, ?, ?` for an IN list of `count` values. */
export const placeholders = (count: number): string => Array.from({ length: count }, () => '?').join(', ');
