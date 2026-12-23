/** Documents without a library: briefs, scripts, brand guides, reviews. What is written in them, in the order in which it is read. */
import { readCells } from '@cutroom/core';
import { ApiFailure } from './api';
import { photosInPdf, wordsOfPdf } from './pdf';
import { lettersIn } from './table';
import { readBook } from './xlsx';
import { attribute, elements, plain } from './xml';
import { fileIn, partsOf, textIn } from './zip';

export type Block =
  /** Where a page, a slide or a sheet begins, and which one it is. */
  | { type: 'page'; text: string }
  | { type: 'heading'; text: string }
  | { type: 'list'; items: string[] }
  | { type: 'table'; rows: string[][] }
  | { type: 'text'; text: string };

export interface Written {
  /** "# " begins a heading, "- " an entry of a list, tabs part the cells of a table, and "[Page 2]" says where a page begins. Empty when there are only pictures. */
  text: string;
  blocks: Block[];
  /** Pages or slides, for the kinds of files that have them. */
  pages?: number;
  /** How many of them consist of pictures only. */
  bare?: number;
}

/** The endings of files that can be read. */
export const DOCS = '.pdf,.docx,.pptx,.xlsx,.odt,.odp,.ods,.rtf,.txt,.text,.md,.markdown,.csv,.tsv';

/** A new line inside of a cell. A real one would tear its row apart. */
const BELOW = '\v';

/** The names of the tags in the files of Office and OpenDocument. In the last one the words stand right in the paragraph, in the others in an element of their own. */
const WORDS = new Set(['t']);
const PARAGRAPHS = new Set(['p', 'h']);
const UNSEEN = new Set(['Fallback', 'del', 'moveFrom', 'instrText', 'annotation', 'tracked-changes', 'sequence-decls', 'note', 'page-number', 'footer', 'date-time']);

interface How {
  /** An OpenDocument file. */
  open?: boolean;
  /** What a style stands for: "# ", "- " or nothing. */
  markOf?: (style: string) => string;
}

/** Goes through the tags once. */
function wordsIn(xml: string, { open = false, markOf = () => '' }: How = {}): string {
  let out = '';
  /** How deep it is in something that nobody sees, in words, and in cells. */
  let [unseen, words, cells] = [0, 0, 0];
  let row = 0;
  /** What is put before the next words. */
  let mark = '';
  let entry = '';
  let titled = false;
  const line = () => void (out = `${out.replace(/[ \t]+$/, '')}\n`);
  for (const [, end, tag, attrs, empty, text] of xml.matchAll(/<(\/?)(?:[\w-]+:)?([\w-]+)([^>]*?)(\/?)>|([^<]+)/g)) {
    if (text !== undefined) {
      if (!words || unseen) continue;
      const said = open ? plain(text).replace(/\s+/g, ' ') : plain(text);
      if (mark && !said.trim()) continue;
      out += mark + (cells ? said.replace(/\t/g, ' ') : said);
      mark = '';
      continue;
    }
    if (UNSEEN.has(tag!)) {
      if (!empty) unseen += end ? -1 : 1;
      continue;
    }
    if (unseen) continue;
    if ((open ? PARAGRAPHS : WORDS).has(tag!) && !empty) words += end ? -1 : 1;
    if (tag === 'tc' || tag === 'table-cell') {
      if (!empty) cells += end ? -1 : 1;
      if (end || empty) out = `${out.replace(/[ \v]+$/, '')}${cells ? BELOW : '\t'}`;
    } else if (tag === 'tr' || tag === 'table-row') {
      if (cells) continue;
      if (!end) row = out.length;
      else if (out.slice(row).trim()) line();
      else out = out.slice(0, row);
    } else if (PARAGRAPHS.has(tag!)) {
      if (end || empty) {
        if (cells) out += BELOW;
        else line();
        mark = '';
      } else if (!cells) {
        mark = titled || (open && tag === 'h') ? '# ' : entry || (open ? markOf(attribute(attrs!, 'style-name') ?? '') : '');
        entry = '';
      }
    } else if (cells) {
      if (tag === 'br' || tag === 'line-break') out += BELOW;
    } else if (tag === 'pStyle') mark ||= markOf(attribute(attrs!, 'val') ?? '');
    else if (tag === 'numPr' && !end) mark ||= '- ';
    else if (tag === 'list-item') entry = end ? '' : '- ';
    else if (tag === 'ph') titled = /\btype="(?:ctrT|t)itle"/.test(attrs!);
    else if (tag === 'sp' && end) titled = false;
    else if (tag === 'frame') titled = !end && /:class="title"/.test(attrs!);
    else if (tag === 'tab' && (open || !/val=/.test(attrs!))) out += '\t';
    else if (tag === 'br' || tag === 'cr' || tag === 'line-break') out += '\n';
    else if (tag === 's' && open) out += ' '.repeat(Math.min(200, Number(attribute(attrs!, 'c') ?? 1)));
    else if (tag === 'footnoteReference' || tag === 'commentReference') out += ` [${tag.startsWith('f') ? 'Footnote' : 'Comment'} ${attribute(attrs!, 'id')}]`;
  }
  return out;
}

/** The ids of styles are in the language of whoever wrote the document. Their names are not: "heading 1" is called so everywhere. */
function marksOf(xml: string): (style: string) => string {
  const styles = new Map(elements(xml, 'style').map(({ attrs, inner = '' }) => [attribute(attrs, 'styleId'), inner]));
  const markOf = (id: string | undefined, left: number): string => {
    const inner = styles.get(id);
    if (!inner || !left) return '';
    const name = attribute(elements(inner, 'name')[0]?.attrs ?? '', 'val') ?? '';
    if (/^(?:heading \d|title)$/i.test(name)) return '# ';
    return /^list (?:bullet|number)/i.test(name) || inner.includes(':numPr') ? '- ' : markOf(attribute(elements(inner, 'basedOn')[0]?.attrs ?? '', 'val'), left - 1);
  };
  return (id) => markOf(id, 10);
}

/** Here a paragraph has a style of its own that comes from a common one. */
function titlesOf(xml: string): (style: string) => string {
  const titles = new Set(elements(xml, 'style').filter(({ attrs }) => /^(?:Title|Heading)/.test(attribute(attrs, 'parent-style-name') ?? '')).map(({ attrs }) => attribute(attrs, 'name')));
  return (style) => (/^(?:Title|Heading)/.test(style) || titles.has(style) ? '# ' : '');
}

/** Pages with their names in front, so that a person and Claude can speak of them. */
const named = (pages: readonly string[], nameOf: (index: number) => string): string =>
  pages.length > 1 ? pages.map((page, i) => `[${nameOf(i)}]\n${page.trim() || 'Only pictures.'}`).join('\n\n') : (pages[0] ?? '');

const rowsIn = (rows: readonly string[][]): string => rows.map((row) => row.map((cell) => cell.trim().replace(/\r?\n/g, BELOW).replace(/\t/g, ' ')).join('\t').replace(/\t+$/, '')).join('\n');

type Found = Pick<Written, 'text' | 'pages' | 'bare'>;
const inPages = (pages: readonly string[], name: string): Found => {
  const bare = pages.filter((page) => !page.trim()).length;
  return { pages: pages.length, ...(bare ? { bare } : {}), text: bare === pages.length ? '' : named(pages, (i) => `${name} ${i + 1}`) };
};

async function inArchive(bytes: Uint8Array<ArrayBuffer>): Promise<Found> {
  const parts = partsOf(bytes);
  const part = async (name: string): Promise<string> => {
    const found = parts.find((p) => p.name === name);
    return found ? textIn(found) : '';
  };
  const word = await part('word/document.xml');
  if (word) {
    /** They stand in files of their own. Where they belong in the text there is only a mark. */
    const aside = async (file: string, tag: string, name: string) => elements(await part(file), tag).flatMap(({ attrs, inner = '' }) => {
      const [said, author] = [wordsIn(inner).trim().replace(/\s*\n\s*/g, ' '), attribute(attrs, 'author')];
      return said ? [`- ${name} ${attribute(attrs, 'id')}${author ? `, ${author}` : ''}: ${said}`] : [];
    });
    const asides = [...(await aside('word/footnotes.xml', 'footnote', 'Footnote')), ...(await aside('word/comments.xml', 'comment', 'Comment'))];
    return { text: [wordsIn(word, { markOf: marksOf(await part('word/styles.xml')) }), ...(asides.length ? ['', ...asides] : [])].join('\n') };
  }
  const show = await part('ppt/presentation.xml');
  if (show) {
    const targets = async (name: string) => new Map(elements(await part(name), 'Relationship').map(({ attrs }) => [attribute(attrs, 'Id'), attribute(attrs, 'Target') ?? '']));
    const slides = await targets('ppt/_rels/presentation.xml.rels');
    const out: string[] = [];
    for (const { attrs } of elements(show, 'sldId')) {
      const slide = slides.get(/\br:id="([^"]*)"/.exec(attrs)?.[1])?.replace(/^\/?(?:ppt\/)?/, '') ?? '';
      const notes = [...(await targets(`ppt/${slide.replace('slides/', 'slides/_rels/')}.rels`)).values()].find((target) => target.includes('notesSlide'));
      // The number of the slide stands below its notes.
      out.push(withNotes(wordsIn(await part(`ppt/${slide}`)), notes ? wordsIn(await part(`ppt/${notes.replace(/^(?:\.\.|\/ppt)\//, '')}`)).replace(/^\d+$/gm, '') : ''));
    }
    return inPages(out, 'Slide');
  }
  const open = await part('content.xml');
  if (open) {
    const slides = elements(open, 'presentation').length ? elements(open, 'page') : [];
    if (!slides.length) return { text: wordsIn(open, { open: true, markOf: titlesOf(open) }) };
    return inPages(slides.map(({ inner = '' }) => {
      const notes = elements(inner, 'notes')[0];
      return withNotes(wordsIn(notes ? inner.replace(notes.whole, '') : inner, { open: true }), notes ? wordsIn(notes.whole, { open: true }) : '');
    }), 'Slide');
  }
  const { sheets } = await readBook(bytes);
  return { text: named(sheets.map(({ rows }) => rowsIn(rows)), (i) => `Sheet "${sheets[i]!.name}"`) };
}

const withNotes = (slide: string, notes: string): string => [slide.trim(), notes.trim() && `Notes: ${notes.trim()}`].filter(Boolean).join('\n\n');

/** Groups in an RTF file that hold no words of the document. */
const ASIDE = /^\\(?:\*|fonttbl|colortbl|stylesheet|info|pict|object|header[lrf]?|footer[lrf]?|listtable|listoverridetable|generator|themedata|datastore|xmlnstbl)/;
const SIGNS: Record<string, string> = { emdash: '—', endash: '–', lquote: '‘', rquote: '’', ldblquote: '“', rdblquote: '”', bullet: '•', tab: '\t', cell: '\t', row: '\n', sect: '\n' };

/** The kind of file that TextEdit writes. */
function fromRtf(source: string): string {
  let out = '';
  const letters = new TextDecoder(`windows-${/\\ansicpg(125\d)/.exec(source)?.[1] ?? 1252}`);
  const kept: { hidden: boolean; skip: number }[] = [];
  let state = { hidden: false, skip: 1 };
  let [left, table] = [0, false];
  const say = (text: string) => {
    if (!state.hidden) out += text;
  };
  for (let match, token = /\\([a-z]+)(-?\d+)? ?|\\'([0-9a-f]{2})|\\([^a-z])|([{}])|([^\\{}\r\n]+)/gi; (match = token.exec(source));) {
    const [, word, number, hex, sign, brace, text] = match;
    if (brace === '{') {
      kept.push(state);
      state = { ...state, hidden: state.hidden || ASIDE.test(source.slice(token.lastIndex, token.lastIndex + 24)) };
    } else if (brace) state = kept.pop() ?? state;
    else if (word === 'uc') state = { ...state, skip: Number(number) };
    else if (word === 'u') {
      say(String.fromCharCode(Number(number) & 0xffff));
      // After it stands the same letter for programs that do not know it.
      left = state.skip;
    } else if (word === 'intbl' || word === 'pard') table = word === 'intbl';
    else if (word === 'par' || word === 'line') say(table ? BELOW : '\n');
    else if (word) say(SIGNS[word] ?? '');
    else if (hex !== undefined) {
      if (left) left--;
      else say(letters.decode(Uint8Array.of(parseInt(hex, 16))));
    } else if (sign !== undefined) say(sign === '~' ? ' ' : sign === '\n' || sign === '\r' ? '\n' : /[\\{}]/.test(sign) ? sign : '');
    else if (text !== undefined) {
      say(text.slice(left));
      left = Math.max(0, left - text.length);
    }
  }
  return out.replace(/[ \v]+(?=\t)/g, '');
}

/** One way to write what every program writes differently. The last two signs are bullets in the fonts of Office. */
const tidy = (text: string): string =>
  text.replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ').replace(/^[ \t]*[•‣◦▪●○■·\uf0b7\uf0a7][ \t]+/gm, '- ').replace(/^[ \t]*(\d{1,3}[.)])\t+(?=[^\t\n]*$)/gm, '$1 ').replace(/[ \t\v]+$/gm, '').replace(/\n{3,}/g, '\n\n').replace(/^\n+|\s+$/g, '');

const PAGE = /^\[((?:Page|Slide|Sheet) .+)\]$/;

export function blocksOf(text: string): Block[] {
  const blocks: Block[] = [];
  let last: Block | undefined;
  const add = (block: Block) => void blocks.push((last = block));
  for (const line of tidy(text).split('\n')) {
    const page = PAGE.exec(line)?.[1];
    const [, heading] = /^#{1,6} +(.+)/.exec(line) ?? [];
    const [, item] = /^\s*[-*] +(.+)/.exec(line) ?? [];
    if (!line.trim()) last = undefined;
    else if (page) add({ type: 'page', text: page });
    else if (heading) add({ type: 'heading', text: heading });
    else if (last?.type === 'table' ? line.includes('\t') : /\S.*\t/.test(line)) {
      const cells = line.split('\t').map((cell) => cell.trim());
      if (last?.type === 'table') last.rows.push(cells);
      else add({ type: 'table', rows: [cells] });
    } else if (item) {
      if (last?.type === 'list') last.items.push(item);
      else add({ type: 'list', items: [item] });
    } else if (last?.type === 'text') last.text += `\n${line}`;
    else add({ type: 'text', text: line });
  }
  return blocks;
}

/** Below this many bytes it is a bullet, a line or an icon. */
const PICTURE = 3000;
const MOST_PICTURES = 60;

/** The pictures in a document as files, each once. None when it cannot be read. */
export async function picturesIn(bytes: Uint8Array<ArrayBuffer>, name: string): Promise<File[]> {
  const found: { blob: Blob; ending: string }[] = [];
  try {
    if (String.fromCharCode(...bytes.subarray(0, 1024)).includes('%PDF-')) for (const photo of await photosInPdf(bytes)) found.push({ blob: new Blob([photo]), ending: 'jpg' });
    else if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
      const seen = new Set<number>();
      const inOrder = partsOf(bytes).sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
      for (const part of inOrder) {
        const ending = /^(?:(?:word|ppt|xl)\/media|Pictures)\/.+\.(png|jpe?g|webp|gif)$/i.exec(part.name)?.[1]?.toLowerCase();
        if (!ending || part.size < PICTURE || seen.has(part.crc) || found.length >= MOST_PICTURES) continue;
        seen.add(part.crc);
        found.push({ blob: await fileIn(part), ending });
      }
    }
  } catch {
    return [];
  }
  const base = name.replace(/\.\w{2,8}$/, '');
  return found.slice(0, MOST_PICTURES).map(({ blob, ending }, i) => new File([blob], `${base}, picture ${i + 1}.${ending}`, { type: `image/${ending === 'jpg' ? 'jpeg' : ending}` }));
}

/** `ending`: what kind of file it is called. Tables that are plain text do not say so themselves. */
export async function readDoc(bytes: Uint8Array<ArrayBuffer>, name: string, ending = name.split('.').pop()): Promise<Written> {
  const begins = String.fromCharCode(...bytes.subarray(0, 1024));
  try {
    const found: Found = begins.includes('%PDF-') ? inPages(await wordsOfPdf(bytes), 'Page')
      : begins.startsWith('PK') ? await inArchive(bytes)
      : begins.startsWith('{\\rtf') ? { text: fromRtf(lettersIn(bytes)) }
      : { text: /^[ct]sv$/i.test(ending ?? '') ? rowsIn(readCells(lettersIn(bytes))) : lettersIn(bytes) };
    const text = tidy(found.text);
    return { ...found, text: text.replace(/ *\v+ */g, ' / '), blocks: blocksOf(text) };
  } catch (error) {
    if (error instanceof ApiFailure) throw new ApiFailure('unsupported', error.message.replace(/^This (?:file|PDF|Excel file)/, `"${name}"`), error.hint, 0);
    throw new ApiFailure('unsupported', `"${name}" cannot be read.`, 'Save it again as Word or PDF, or copy its text.', 0);
  }
}
