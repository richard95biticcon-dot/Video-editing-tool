/**
 * Reads HTML the way it is found in the wild: unclosed tags, broken quotes, scripts full of "<". It never fails and never
 * goes back over what it has read, so a page made to waste time cannot do that.
 */

export type Attributes = ReadonlyMap<string, string>;
export type Token = { type: 'open'; name: string; attributes: Attributes; closed: boolean } | { type: 'close'; name: string } | { type: 'text'; text: string };

/** Elements whose content is text up to their own closing tag, whatever it looks like. */
const RAW = new Set(['script', 'style', 'textarea', 'title', 'xmp', 'iframe', 'noembed', 'noframes']);
/** In these two even that text has its characters escaped. */
const ESCAPED = new Set(['textarea', 'title']);
/** Elements that never have a closing tag. */
export const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);

/** The names of characters 160 to 255, in order. */
const LATIN =
  'nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml';
const NAMES: Record<string, string> = {
  ...Object.fromEntries(LATIN.split(' ').map((name, i) => [name, String.fromCharCode(160 + i)])),
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", AMP: '&', LT: '<', GT: '>', QUOT: '"', hellip: '…', mdash: '—', ndash: '–', lsquo: '‘', rsquo: '’', sbquo: '‚', ldquo: '“', rdquo: '”', bdquo: '„', bull: '•', euro: '€', trade: '™',
  minus: '−', larr: '←', rarr: '→', check: '✓', star: '☆', starf: '★', ensp: ' ', emsp: ' ', thinsp: ' ', zwnj: '', zwj: '', lrm: '', rlm: '', OElig: 'Œ', oelig: 'œ', Scaron: 'Š', scaron: 'š', Zcaron: 'Ž', zcaron: 'ž', NewLine: '\n', Tab: '\t', num: '#', percnt: '%', dollar: '$', lpar: '(', rpar: ')', comma: ',', period: '.', colon: ':', excl: '!', quest: '?', sol: '/',
};

function character(code: number): string {
  // Numbers from 128 to 159 mean what they meant in old Windows programs.
  if (code >= 128 && code < 160) return new TextDecoder('windows-1252').decode(Uint8Array.of(code));
  return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code < 0xe000) ? String.fromCodePoint(code) : '\ufffd';
}

export const decode = (text: string): string =>
  text.includes('&')
    ? text.replace(/&(?:#(\d{1,8})|#[xX]([\da-fA-F]{1,7})|([A-Za-z]\w{1,30}));?/g, (whole, decimal?: string, hex?: string, name?: string) =>
        name ? (Object.hasOwn(NAMES, name) ? NAMES[name]! : whole) : character(decimal ? Number(decimal) : parseInt(hex!, 16)),
      )
    : text;

const isSpace = (c: string | undefined): boolean => c === ' ' || c === '\n' || c === '\t' || c === '\r' || c === '\f';
const isLetter = (c: string | undefined): boolean => c !== undefined && /[a-z]/i.test(c);

export function* tokenize(html: string): Generator<Token> {
  let at = 0;
  const to = (what: string, from = at): number => {
    const found = html.indexOf(what, from);
    return found < 0 ? html.length : found;
  };
  while (at < html.length) {
    const start = to('<');
    if (start > at) yield { type: 'text', text: decode(html.slice(at, start)) };
    if (start === html.length) return;
    at = start + 1;
    const next = html[at];
    // From right behind the "!", because <!--> is a complete comment.
    if (html.startsWith('!--', at)) at = to('-->', at + 1) + 3;
    else if (html.startsWith('![CDATA[', at)) {
      const end = to(']]>', at + 8);
      yield { type: 'text', text: html.slice(at + 8, end) };
      at = end + 3;
    } else if (next === '!' || next === '?') at = to('>') + 1;
    else if (next === '/' && isLetter(html[at + 1])) {
      const end = to('>');
      yield { type: 'close', name: /^[^\s/>]*/.exec(html.slice(at + 1, Math.min(end, at + 60)))![0].toLowerCase() };
      at = end + 1;
    } else if (isLetter(next)) {
      const tag = readTag(html, at);
      at = tag.end;
      yield { type: 'open', name: tag.name, attributes: tag.attributes, closed: tag.closed };
      if (!RAW.has(tag.name) || tag.closed) continue;
      const closing = new RegExp(`</${tag.name}(?=[\\s/>])`, 'gi');
      closing.lastIndex = at;
      const end = closing.exec(html)?.index ?? html.length;
      const text = html.slice(at, end);
      if (text) yield { type: 'text', text: ESCAPED.has(tag.name) ? decode(text) : text };
      at = end;
    } else yield { type: 'text', text: '<' };
  }
}

function readTag(html: string, start: number): { name: string; attributes: Attributes; closed: boolean; end: number } {
  let at = start;
  const until = (stop: (c: string) => boolean): string => {
    const from = at;
    while (at < html.length && !stop(html[at]!)) at++;
    return html.slice(from, at);
  };
  const name = until((c) => isSpace(c) || c === '/' || c === '>').toLowerCase();
  const attributes = new Map<string, string>();
  let closed = false;
  while (at < html.length) {
    until((c) => !isSpace(c) && c !== '/');
    if (html[at] === '>') {
      closed = html[at - 1] === '/';
      at++;
      break;
    }
    // A stray "=" is taken as part of the name, as browsers do.
    const key = html[at++]! + until((c) => isSpace(c) || c === '=' || c === '>' || c === '/');
    until((c) => !isSpace(c));
    let value = '';
    if (html[at] === '=') {
      at++;
      until((c) => !isSpace(c));
      const quote = html[at];
      if (quote === '"' || quote === "'") {
        const end = html.indexOf(quote, at + 1);
        value = html.slice(at + 1, end < 0 ? html.length : end);
        at = end < 0 ? html.length : end + 1;
      } else value = until((c) => isSpace(c) || c === '>');
    }
    const lower = key.toLowerCase();
    if (!attributes.has(lower)) attributes.set(lower, decode(value));
  }
  return { name, attributes, closed, end: at };
}

/** The visible text of a piece of HTML, for descriptions that shops store as HTML. */
export function plainText(html: string): string {
  let out = '';
  let hidden = false;
  for (const token of tokenize(html)) {
    if (token.type === 'text') out += hidden ? '' : token.text.replace(/\s+/g, ' ');
    else {
      if (token.name === 'script' || token.name === 'style') hidden = token.type === 'open';
      if (BLOCKS.has(token.name)) out += '\n';
    }
  }
  return tidy(out);
}

/** Elements that begin and end a line. */
export const BLOCKS = new Set(
  'address article aside blockquote br dd details dialog div dl dt fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 header hr legend li main menu nav ol option p pre section select summary table tbody td tfoot th thead tr ul'.split(' '),
);

/** One space between words, one line break between lines, and nothing invisible. */
export const tidy = (text: string): string =>
  text
    .replace(/[\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff\u00ad\u0000-\u0008\u000e-\u001f]/g, '')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
