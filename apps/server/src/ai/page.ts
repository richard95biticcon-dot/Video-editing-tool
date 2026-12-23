/** One pass over a web page that notes everything a product page could say about its product, and the text a visitor reads. */
import { BLOCKS, VOID, tidy, tokenize, type Attributes } from './html';

export interface Picture {
  url: string;
  /** Pixels, 0 when unknown. */
  width: number;
  height: number;
}

/** A thing described with itemscope and itemprop. */
export interface Item {
  type: string;
  props: Map<string, (string | Item)[]>;
}

export interface Page {
  title: string;
  heading: string;
  base: string;
  canonical: string;
  /** By name or property, in lower case. */
  meta: Map<string, string[]>;
  /** The contents of JSON-LD scripts. */
  data: string[];
  items: Item[];
  pictures: Picture[];
  text: string;
  /** The headings between the text, which say what it is about and nothing about the product. */
  headings: string[];
  /** What the page quotes, with the name that stands under it. */
  quotes: { text: string; by: string }[];
  /** The style sheets that are written into the page. */
  styles: string;
}

const SKIPPED = new Set(['script', 'style', 'title', 'textarea', 'noscript', 'template', 'svg', 'math', 'object', 'iframe', 'select', 'datalist', 'button', 'nav', 'footer', 'aside', 'dialog', 'menu']);
/** Never text, not even on a page where nothing else was found. */
const UNREADABLE = new Set(['script', 'style', 'title', 'textarea', 'noscript', 'template', 'svg', 'math', 'object', 'iframe', 'select', 'datalist']);
const SKIPPED_ROLES = new Set(['navigation', 'banner', 'contentinfo', 'search', 'dialog', 'alertdialog', 'menu', 'menubar']);
const NOISE = /(^|[\s_-])(cookies?|consent|gdpr|newsletter|breadcrumbs?|mega-?menu|(cart|menu|search)-drawer|mini-?cart|recommend(ed|ations?)|related-products?|upsells?|cross-sells?|recently-viewed|skip-(to|link)|visually-hidden|sr-only|announcement(-bar)?)([\s_-]|$)/i;
/** A class on one of these says something about the page, not about the element. */
const FRAME = new Set(['html', 'body', 'main', 'article']);
/** A new one of these ends the one before it, because people leave out the closing tag. */
const ENDS_ITSELF = new Set(['p', 'li', 'dt', 'dd', 'tr', 'td', 'th', 'option']);

const MAX_DEPTH = 1000;
const MAX_CAPTURES = 12;
const MAX_VALUE = 5000;
const MAX_TEXT = 200_000;
const MAX_ENTRIES = 2000;
const MAX_HEADINGS = 60;
const ENOUGH = 200;

interface Open {
  name: string;
  skipped: boolean;
  unreadable: boolean;
  main: boolean;
  item?: Item;
  capture?: Capture;
}
interface Capture {
  text: string;
  done(text: string): void;
}

/** Text that is still growing. Kept short, so a page of a hundred megabytes of text cannot fill the memory. */
class Growing {
  value = '';
  add(text: string): void {
    if (this.value.length < MAX_TEXT) this.value += text;
  }
}

/** The largest file named by an image tag. Shops put small ones into src and load the others with a script. */
function pictureOf(attributes: Attributes): Picture | null {
  const get = (name: string) => attributes.get(name)?.trim() ?? '';
  const candidates: Picture[] = [];
  for (const list of [get('srcset'), get('data-srcset')]) {
    const parts = list.split(/\s+/).slice(0, 200);
    for (let i = 0; i < parts.length; i++) {
      const size = /^(\d+(?:\.\d+)?)([wx]),?$/.exec(parts[i + 1] ?? '');
      const url = parts[i]!.replace(/,+$/, '');
      if (url) candidates.push({ url, width: size?.[2] === 'w' ? Number(size[1]) : 0, height: 0 });
      if (size) i++;
    }
  }
  const known = { width: Number.parseInt(get('width')) || 0, height: Number.parseInt(get('height')) || 0 };
  for (const name of ['data-zoom-image', 'data-large_image', 'data-original', 'data-src', 'src']) if (get(name)) candidates.push({ url: get(name), ...known });
  const usable = candidates.filter(({ url }) => !/^(data|blob|javascript|about):/i.test(url));
  return usable.sort((a, b) => b.width - a.width)[0] ?? null;
}

const VALUE_IN: Record<string, string> = { img: 'src', source: 'src', video: 'src', audio: 'src', embed: 'src', iframe: 'src', a: 'href', area: 'href', link: 'href', object: 'data', time: 'datetime', data: 'value', meter: 'value' };

export function readPage(html: string): Page {
  const page: Page = { title: '', heading: '', base: '', canonical: '', meta: new Map(), data: [], items: [], pictures: [], text: '', headings: [], quotes: [], styles: '' };
  const [main, content, everything, styles] = [new Growing(), new Growing(), new Growing(), new Growing()];
  /** Whoever is named inside the quotation that is being read. */
  let quoted = '';
  const stack: Open[] = [];
  /** The things being described at this point, from the outside in. */
  const scopes: Item[] = [];
  const open = new Map<string, number>();
  let skipped = 0;
  let unreadable = 0;
  let inMain = 0;
  let entries = 0;
  let captures: Capture[] = [];

  const write = (text: string) => {
    for (const capture of captures) if (capture.text.length < MAX_VALUE) capture.text += text;
    if (unreadable) return;
    everything.add(text);
    if (skipped) return;
    content.add(text);
    if (inMain) main.add(text);
  };
  const pop = () => {
    const last = stack.pop()!;
    open.set(last.name, open.get(last.name)! - 1);
    skipped -= Number(last.skipped);
    unreadable -= Number(last.unreadable);
    inMain -= Number(last.main);
    if (last.item) scopes.pop();
    if (last.capture) {
      captures = captures.filter((c) => c !== last.capture);
      last.capture.done(tidy(last.capture.text).replace(/\n/g, ' '));
    }
  };
  const add = (item: Item, names: string[], value: string | Item) => {
    if (typeof value === 'string' && !value) return;
    for (const name of names) if (entries++ < MAX_ENTRIES) item.props.set(name, [...(item.props.get(name) ?? []), value]);
  };

  /** What an element says about the thing around it. Returns what has to be remembered until the element ends. */
  function describe(name: string, attributes: Attributes): Pick<Open, 'item' | 'capture'> {
    const props = attributes.get('itemprop')?.split(/\s+/).filter(Boolean) ?? [];
    const around = scopes.at(-1);
    if (attributes.has('itemscope')) {
      const item: Item = { type: attributes.get('itemtype') ?? '', props: new Map() };
      if (around && props.length) add(around, props, item);
      else if (page.items.length < 100) page.items.push(item);
      return { item };
    }
    if (!around || !props.length) return {};
    const value = attributes.get('content') ?? attributes.get(VALUE_IN[name] ?? '');
    if (value !== undefined) add(around, props, value.trim());
    else if (captures.length < MAX_CAPTURES) return { capture: { text: '', done: (text) => add(around, props, text) } };
    return {};
  }

  function begin(name: string, attributes: Attributes, closed: boolean): void {
    const get = (key: string) => attributes.get(key) ?? '';
    if (name === 'meta') {
      const key = (get('property') || get('name')).toLowerCase();
      if (key && get('content') && page.meta.size < MAX_ENTRIES) page.meta.set(key, [...(page.meta.get(key) ?? []), get('content').trim()].slice(0, 30));
    } else if (name === 'base') page.base ||= get('href');
    else if (name === 'link' && /\bcanonical\b/i.test(get('rel'))) page.canonical ||= get('href');
    else if ((name === 'img' || name === 'source') && page.pictures.length < 200 && (!skipped || unreadable)) {
      // A <noscript> holds the real picture of an image that is loaded later.
      const picture = pictureOf(attributes);
      if (picture) page.pictures.push(picture);
    }
    if (BLOCKS.has(name) || name === 'br') write('\n');
    if (ENDS_ITSELF.has(name) && stack.at(-1)?.name === name) pop();
    const described = describe(name, attributes);
    if (VOID.has(name) || closed || stack.length >= MAX_DEPTH) return;
    const entry: Open = {
      name,
      unreadable: UNREADABLE.has(name),
      skipped: SKIPPED.has(name) || SKIPPED_ROLES.has(get('role')) || (name === 'header' && !inMain) || (!FRAME.has(name) && NOISE.test(`${get('id')} ${get('class')}`)),
      main: name === 'main' || get('role') === 'main',
      ...described,
    };
    if (name === 'h1' && !page.heading) entry.capture ??= { text: '', done: (text) => (page.heading ||= text) };
    if (/^h[2-6]$/.test(name) && page.headings.length < MAX_HEADINGS) entry.capture ??= { text: '', done: (text) => void (text && page.headings.push(text)) };
    if (name === 'blockquote' && page.quotes.length < MAX_HEADINGS) {
      quoted = '';
      entry.capture ??= { text: '', done: (text) => {
        const said = quoted && text.endsWith(quoted) ? text.slice(0, -quoted.length).replace(/[\s,~—–-]+$/, '') : text;
        if (said) page.quotes.push({ text: said, by: quoted.replace(/^[\s~—–-]+/, '') });
        quoted = '';
      } };
    }
    if ((name === 'cite' || name === 'footer') && open.get('blockquote')) entry.capture ??= { text: '', done: (text) => (quoted = text) };
    if (name === 'title' && !page.title && !open.get('svg')) entry.capture = { text: '', done: (text) => (page.title ||= text) };
    if (name === 'script' && /^application\/ld\+json/i.test(get('type')) && page.data.length < 50) entry.capture = { text: '', done: () => {} };
    stack.push(entry);
    open.set(name, (open.get(name) ?? 0) + 1);
    skipped += Number(entry.skipped);
    unreadable += Number(entry.unreadable);
    inMain += Number(entry.main);
    if (entry.item) scopes.push(entry.item);
    if (entry.capture) captures.push(entry.capture);
  }

  for (const token of tokenize(html)) {
    if (token.type === 'open') begin(token.name, token.attributes, token.closed);
    else if (token.type === 'close') {
      if (BLOCKS.has(token.name)) write('\n');
      if (open.get(token.name)) {
        while (stack.at(-1)!.name !== token.name) pop();
        pop();
      }
    } else {
      const inside = stack.at(-1);
      if (inside?.name === 'script') {
        if (inside.capture) page.data.push(token.text);
      } else if (inside?.name === 'style') styles.add(`${token.text}\n`);
      else {
        write(token.text.replace(/\s+/g, ' ')); // A line break in the source is only a space.
      }
    }
  }
  while (stack.length) pop();
  // Whatever is left out as decoration must not cost the whole text of a page that is built in an unusual way.
  page.text = [main, content, everything].map((t) => tidy(t.value)).find((t, i) => t.length >= ENOUGH || i === 2)!;
  page.styles = styles.value;
  return page;
}
