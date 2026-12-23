/**
 * A small reader for XML that comes from anywhere. It follows nothing: neither shorthand that a file defines for itself, nor document types, nor other
 * files. What is too large, too deep or broken is refused in words a person can act on.
 */
import { CommandError } from '../commands/define';

export interface XmlNode {
  name: string;
  attrs: Readonly<Record<string, string>>;
  children: readonly XmlNode[];
  /** What is written directly in it. */
  text: string;
}

/** A feature film with thousands of cuts stays well below these. */
const XML_LIMITS = { letters: 60_000_000, depth: 250, nodes: 1_500_000 };

const NONE: Readonly<Record<string, string>> = Object.freeze(Object.create(null) as Record<string, string>);
const NAME = /[^\s/>"'=<]+/y;
const ATTRIBUTE = /\s+([^\s/>"'=<]+)\s*=\s*(?:"([^"<]*)"|'([^'<]*)')/y;
const TAG_END = /\s*(\/?)>/y;

const NAMED: Readonly<Record<string, string>> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/** The five that every reader knows and numbers. Anything else stays as it is written: what it would stand for is not looked up. */
const decode = (text: string): string =>
  text.includes('&')
    ? text.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|(amp|lt|gt|quot|apos));/gi, (whole, hex?: string, decimal?: string, name?: string) => {
        if (name) return NAMED[name.toLowerCase()]!;
        const code = hex ? parseInt(hex, 16) : Number(decimal);
        const real = (code >= 0x20 && code < 0xd800) || (code > 0xdfff && code <= 0x10ffff) || code === 9 || code === 10 || code === 13;
        return real ? String.fromCodePoint(code) : whole;
      })
    : text;

export function readXml(source: string, limits = XML_LIMITS): XmlNode {
  if (source.length > limits.letters) throw new CommandError('This file is larger than any timeline should be, so it was not read.', 'Export only the timeline you want to go on with, not the whole project.');

  const broken = (what: string, at: number): CommandError => {
    let line = 1;
    for (let i = source.indexOf('\n'); i >= 0 && i < at; i = source.indexOf('\n', i + 1)) line++;
    return new CommandError(`This file is damaged: ${what} in line ${line}.`, 'Export it again from the program it comes from.');
  };
  const after = (mark: string, from: number): number => {
    const at = source.indexOf(mark, from);
    if (at < 0) throw broken('it ends in the middle of something that begins', from);
    return at + mark.length;
  };
  /** Behind a document type and all that a file wants to define in it. */
  const afterType = (from: number): number => {
    let inside = false;
    for (let i = from; i < source.length; i++) {
      const c = source[i]!;
      if (c === '"' || c === "'") i = after(c, i + 1) - 1;
      else if (c === '<' && source.startsWith('<!--', i)) i = after('-->', i + 4) - 1;
      else if (c === '[') inside = true;
      else if (c === ']') inside = false;
      else if (c === '>' && !inside) return i + 1;
    }
    throw broken('it ends in the middle of something that begins', from);
  };

  type Open = XmlNode & { children: XmlNode[] };
  const top: Open = { name: '', attrs: NONE, children: [], text: '' };
  const open: Open[] = [top];
  let count = 0;
  let at = 0;
  const write = (text: string): void => void (open[open.length - 1]!.text += text);

  while (at < source.length) {
    const next = source.indexOf('<', at);
    if (next !== at) write(decode(source.slice(at, next < 0 ? undefined : next)));
    if (next < 0) break;
    if (source.startsWith('<!--', next)) at = after('-->', next + 4);
    else if (source.startsWith('<?', next)) at = after('?>', next + 2);
    else if (source.startsWith('<![CDATA[', next)) {
      at = after(']]>', next + 9);
      write(source.slice(next + 9, at - 3));
    } else if (source.startsWith('<!', next)) at = afterType(next + 2);
    else if (source[next + 1] === '/') {
      at = after('>', next);
      const name = source.slice(next + 2, at - 1).trim();
      const last = open.pop()!;
      if (last === top || last.name !== name) throw broken(`"${name.slice(0, 40)}" is closed where ${last === top ? 'nothing' : `"${last.name.slice(0, 40)}"`} is open`, next);
      // Between two tags there are only the ends of lines. In something that holds nothing else a space is a space.
      if (last.children.length && !/\S/.test(last.text)) last.text = '';
    } else {
      NAME.lastIndex = next + 1;
      const name = NAME.exec(source)?.[0];
      if (!name) throw broken('there is a "<" that begins nothing', next);
      at = NAME.lastIndex;
      let attrs: Record<string, string> | null = null;
      for (;;) {
        ATTRIBUTE.lastIndex = at;
        const found = ATTRIBUTE.exec(source);
        if (!found) break;
        attrs ??= Object.create(null) as Record<string, string>;
        attrs[found[1]!] = decode(found[2] ?? found[3] ?? '');
        at = ATTRIBUTE.lastIndex;
      }
      TAG_END.lastIndex = at;
      const end = TAG_END.exec(source);
      if (!end) throw broken(`"${name.slice(0, 40)}" is not written to its end`, next);
      at = TAG_END.lastIndex;
      if (++count > limits.nodes) throw new CommandError('This file holds more than any timeline should, so it was not read.', 'Export only the timeline you want to go on with, not the whole project.');
      const node: Open = { name, attrs: attrs ?? NONE, children: [], text: '' };
      open[open.length - 1]!.children.push(node);
      if (end[1]) continue;
      if (open.push(node) > limits.depth) throw new CommandError('Things lie deeper in each other in this file than in any timeline, so it was not read.', 'Export it again from the program it comes from.');
    }
  }
  if (open.length > 1) throw broken(`it ends before "${open[open.length - 1]!.name.slice(0, 40)}" is closed,`, source.length);
  const [root] = top.children;
  if (!root) throw new CommandError('There is nothing in this file that could be read as a timeline.', 'Export it again from the program it comes from.');
  return root;
}

export const childOf = (node: XmlNode | undefined, name: string): XmlNode | undefined => node?.children.find((c) => c.name === name);
export const childrenOf = (node: XmlNode | undefined, ...names: string[]): XmlNode[] => node?.children.filter((c) => names.includes(c.name)) ?? [];

/** What is written in something that lies along a path, without the space around it. Empty things count as missing. */
export function textOf(node: XmlNode | undefined, ...path: string[]): string | undefined {
  return path.reduce(childOf, node)?.text.trim() || undefined;
}

/** A number that is written there, if there is one. */
export function numberOf(node: XmlNode | undefined, ...path: string[]): number | undefined {
  const text = textOf(node, ...path);
  const value = text === undefined ? NaN : Number(text);
  return Number.isFinite(value) ? value : undefined;
}

/** TRUE and FALSE, in any letters. */
export function flagOf(node: XmlNode | undefined, name: string): boolean | undefined {
  const text = textOf(node, name)?.toLowerCase();
  return text === 'true' || text === '1' ? true : text === 'false' || text === '0' ? false : undefined;
}

// ---------------------------------------------------------------------------------------------------------------------
// Writing

export type Content = XmlNode | string | number | false | null | undefined | readonly Content[];

/** An element for a file that is written here. What is undefined among its attributes, or empty in it, is left out. */
export function element(name: string, attrs: Readonly<Record<string, string | number | undefined>> = {}, ...content: Content[]): XmlNode {
  const children: XmlNode[] = [];
  let text = '';
  const take = (part: Content): void => {
    if (Array.isArray(part)) part.forEach(take);
    else if (typeof part === 'string' || typeof part === 'number') text += part;
    else if (part) children.push(part as XmlNode);
  };
  take(content);
  return { name, attrs: Object.fromEntries(Object.entries(attrs).flatMap(([key, value]) => (value === undefined ? [] : [[key, String(value)]]))), children, text };
}

/** Names can hold signs that no XML may have, such as those that steered a printer. */
const written = (text: string): string => text.replace(/(?![\t\n\r])[\p{Cc}\p{Cs}\uFFFE\uFFFF]/gu, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function printXml(root: XmlNode, type: string): string {
  const lines = ['<?xml version="1.0" encoding="UTF-8"?>', `<!DOCTYPE ${type}>`];
  const print = ({ name, attrs, children, text }: XmlNode, before: string): void => {
    const start = `${before}<${name}${Object.entries(attrs).map(([key, value]) => ` ${key}="${written(value).replace(/"/g, '&quot;').replace(/[\t\n\r]/g, (c) => `&#${c.charCodeAt(0)};`)}"`).join('')}`;
    if (!children.length) lines.push(text ? `${start}>${written(text).replace(/\r/g, '&#13;')}</${name}>` : `${start}/>`);
    else {
      lines.push(`${start}>`);
      for (const child of children) print(child, `${before} `);
      lines.push(`${before}</${name}>`);
    }
  };
  print(root, '');
  return `${lines.join('\n')}\n`;
}
