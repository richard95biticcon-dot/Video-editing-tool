/** Takes apart a script that somebody has written elsewhere: a table with columns, lines with labels in front of them, parts with headings, or plain text. */
import { rolesOfLines } from '@cutroom/core';
import { ROLE_CRAFT, type BeatRole } from '@cutroom/core/marketing';
import type { Block } from '../../../lib/docs';
import type { Facts } from './facts';
import { secondsFor, sourceForShot, visualFor, type BeatDraft } from './script';
import { countWords, sameLine, upper } from './wording';

export interface ReadyBeat {
  role: BeatRole;
  /** What the script calls this part. Empty when it only says what is said. */
  name: string;
  vo: string;
  overlay: string;
  visual: string;
  button?: string;
  /** Only when the script says how long it lasts. */
  seconds: number | null;
}
export interface ReadyScript {
  title: string;
  beats: ReadyBeat[];
  /** Other openings that the same script is meant to be tried with. */
  hooks: string[];
}

/** Beats that one script may have, and words that one beat of a plain text gets at most. */
const MOST = 40;
const WORDS = 24;

// ---------------------------------------------------------------------------------------------------------------------
// What the labels mean

const NAMES: [names: string, role: BeatRole][] = [
  ['hook|opening|opener|intro|attention(?: grabber)?|pattern interrupt|aufhänger|einstieg|accroche|gancho', 'hook'],
  ['agitat(?:e|ion|ing)|consequences?|what it costs', 'agitate'],
  ['problem|pain(?: points?)?|struggle|problema|problème', 'problem'],
  ['solution|reveal|turn(?:ing point)?|introduc(?:tion|e|ing)|product (?:intro(?:duction)?|reveal)|discovery|lösung|solución', 'turn'],
  ['how it works|mechanism|why it works|ingredients', 'mechanism'],
  ['demo(?:nstration)?|in use|showcase|tutorial|how to use', 'demo'],
  ['benefits?|results?|outcome|transformation|features?|nutzen|vorteile?', 'benefit'],
  ['(?:social )?proof|testimonials?|reviews?|credibility|authority|trust', 'proof'],
  ['objections?|doubts?|risk reversal|guarantee', 'objection'],
  ['comparison|us vs\\.? them|before (?:and|&|/|vs\\.?) after', 'comparison'],
  ['story|context|set-?up|back ?story', 'story'],
  ['offer|deal|price|discount|urgency|scarcity|angebot|oferta|offre', 'offer'],
  ['cta|call[ -]to[ -]action|clos(?:e|ing)|outro|end(?:ing| ?card| ?frame)|final (?:shot|frame)|abschluss', 'cta'],
];
const ROLES = NAMES.map(([names, role]) => [new RegExp(`^(?:(?:the|main|key|strong|short) )?(?:${names})(?: (?:line|shot|section|part|moment|variation|option|version))?(?: ?#?(?:\\d{1,2}|[A-H]))?(?:\\s*(?:[/&+,]|and|und)\\s*.{2,30})?$`, 'i'), role] as const);
/** "Scene 3", "2.", "Beat 4". */
const COUNTED = /^(?:(scene|szene|shot|frame|escena|scène|plan)|(?:beat|part|teil|section|step|segment|block))?\s*#?\s*(\d{1,2})\s*[.):–—-]*\s*/i;
/** Everything between the opening and the ending. */
const BODY = /^(?:body(?: copy)?|main(?: part| body)?|middle|core|hauptteil|cuerpo|corps)$/i;
const HOOKS = /\bhooks\b|\bhook (?:options|variations|ideas|alternatives|versions)\b|^(?:alternative|other|extra) (?:hook|opening)s?\b/i;
/** Parts of a brief that hold no part of the script. */
const BESIDE = /^(?:notes?|references?|links?|deliverables?|formats?|specs?|(?:target )?audience|tone.*|do'?s? .*|don'?ts?|about.*|background|music|talent|creators?|wardrobe|props?|locations?|schedule|deadline|budget|usage.*|legal|disclaimers?|hashtags?|(?:post|ad|primary) (?:copy|text|caption)|caption|product|client|platforms?|campaign|objective|goal)$/i;
/** Those that whoever films it should know. */
const ON_SET = /^(?:talent|creators?|wardrobe|props?|locations?)$/i;
/** "Ad 2", "Script B: the commuter". */
/** Everything before it is the brief. */
const ALONE = /^(?:the |full |final )?(?:script|skript|guion|voice ?over script|video script)$/i;
const TITLED = /^(?:(?:ugc |video |ad )?(?:ad|video|script|version|concept|spot|creative|skript|guion)\s*(?:#|no\.?|nr\.?)?\s*(?:\d{1,2}|[A-H])\b\s*[:.–—|-]*\s*(.*)|(?:.{0,40}\s)?script\s*[:–—-]\s*(.+))$/i;

type Field = 'vo' | 'overlay' | 'visual' | 'sound' | 'button' | 'time' | 'name';
const FIELDS: [labels: RegExp, field: Field][] = [
  [/^(?:(?:on[- ]?screen|screen|overlay|super(?:s|imposed)?|title|graphics?|gfx|ost)(?: (?:text|copy|title|graphics?|captions?))?|captions?|text|text (?:on(?: the)? screen|overlay|super)|texte|texto|einblendung|bildtext)$/i, 'overlay'],
  [/^(?:v\.? ?o\.?|voice(?:[- ]?over)?(?: script)?|narrat(?:or|ion)|audio|spoken(?: words| line)?|dialog(?:ue)?|speaker|talent|creator|presenter|host|script|lines?|copy|says?|words|(?:what (?:is|'s) |words )?(?:said|heard|spoken)|(?:what )?(?:we|you|they|people) hear|what (?:we|you|they|she|he|i) says?|sprecher(?:in)?|sprechertext|ton|off|voix(?: off)?|voz(?: en off)?|locución|locutor)$/i, 'vo'],
  [/^(?:visuals?|video|pictures?|images?|imagery|shots?|footage|b-?roll|action|scenes?|(?:scene|shot|visual) description|(?:what )?(?:we|you|they|people) see|what (?:is|'s) (?:seen|shown)|what happens|camera|direction|bild(?:ebene)?|visuel|imagen|plano)$/i, 'visual'],
  [/^(?:sfx|sounds?(?: effects?| design)?|music|musik|geräusche?)$/i, 'sound'],
  [/^(?:cta )?button$/i, 'button'],
  [/^(?:time|timing|time ?codes?|tc|seconds?|secs?|duration|length|zeit|dauer|temps|durée|tiempo|duración)$/i, 'time'],
  [/^(?:parts?|sections?|beats?|segments?|phases?|stages?|elements?|structure|purpose|teil|abschnitt|partie|parte)$/i, 'name'],
];
/** "Audio (VO)", "Visual / Action", "On-screen text". */
const fieldOf = (label: string): Field | undefined => {
  const words = label.replace(/’/g, '\'').replace(/\(.*?\)|[*#"“”]/g, ' ').split(/\/|&|\+|,|\band\b/i).map((w) => w.replace(/\s+/g, ' ').trim());
  return words.map((w) => FIELDS.find(([labels]) => labels.test(w))?.[1]).find(Boolean);
};
const LABEL = /^([^:]{1,40}?)\s*:\s*([^]*)$/;
const roleOf = (name: string): BeatRole | null => ROLES.find(([names]) => names.test(name.replace(COUNTED, '').trim()))?.[1] ?? null;

// ---------------------------------------------------------------------------------------------------------------------
// Times

interface Time {
  from?: number;
  to?: number;
  long?: number;
}
const POINT = String.raw`(?:\d{1,2}:(?=\d{1,2}:))?(?:(\d{1,2}):)?(\d{1,3}(?:[.,]\d+)?)`;
const UNIT = String.raw`\s?(?:s|secs?|seconds?|sek(?:unden)?|"|″)(?!\p{L})`;
const RANGE = new RegExp(`${POINT}(${UNIT})?\\s*(?:-|–|—|to|bis)\\s*${POINT}(${UNIT})?`, 'iu');
const LONG = new RegExp(`(\\d{1,3}(?:[.,]\\d+)?)${UNIT}`, 'iu');
const MOMENT = new RegExp(`^${POINT}`, 'u');
const at = (minutes: string | undefined, seconds: string): number => Number(minutes ?? 0) * 60 + Number(seconds.replace(',', '.'));
const EDGE = /^[\s[\](){}|,;:–—-]+|[\s[({|,;:–—-]+$/g;

/** The time in front of a line or behind the name of a part, and the line without it. `alone`: the cell of a table that holds nothing else. */
function timeIn(text: string, alone = false): { time: Time; rest: string } | null {
  const cut = (found: RegExpExecArray, time: Time): { time: Time; rest: string } | null => {
    const [before, after] = [text.slice(0, found.index), text.slice(found.index + found[0].length)];
    const name = before.replace(EDGE, '');
    // "Ready in 3 to 5 seconds." says something, "Hook, 3 to 5 seconds" says when.
    if (!alone && name && !roleOf(name) && !COUNTED.test(name)) return null;
    if (!alone && !name && time.long !== undefined && !/^\s*(?:$|[\])|:–—-])/.test(after)) return null;
    return { time, rest: [name, after.replace(EDGE, '').trim()].filter(Boolean).join(': ') };
  };
  const range = RANGE.exec(text);
  if (range) {
    const [whole, m1, s1, u1, m2, s2, u2] = range;
    const boxed = /[[(]\s*$/.test(text.slice(0, range.index)) && /^\s*[\])]/.test(text.slice(range.index + whole.length));
    if (alone || boxed || m1 || m2 || u1 || u2) return cut(range, { from: at(m1, s1!), to: at(m2, s2!) });
  }
  const long = LONG.exec(text);
  if (long) return cut(long, { long: at(undefined, long[1]!) });
  const moment = MOMENT.exec(text.replace(/^[\s[(]+/, ''));
  if (!moment || (!moment[1] && !alone)) return null;
  return { time: alone && !moment[1] ? { long: at(undefined, moment[2]!) } : { from: at(moment[1], moment[2]!) }, rest: text.replace(/^[\s[(]+/, '').slice(moment[0].length).replace(EDGE, '').trim() };
}

// ---------------------------------------------------------------------------------------------------------------------
// The parts

interface Line {
  /** Spoken by a label or by quotation marks. "Plain" is what says neither that it is heard nor that it is seen. */
  as: 'vo' | 'plain' | 'overlay' | 'visual';
  text: string;
}
interface Part {
  name: string;
  role: BeatRole | null;
  time: Time;
  lines: Line[];
  button?: string;
  /** Each of its lines is another opening. */
  hooks: boolean;
}
interface Draft {
  title: string;
  parts: Part[];
}
const newPart = (name = '', role: BeatRole | null = null, time: Time = {}): Part => ({ name, role, time, lines: [], hooks: false });
const linesAs = (p: Part, ...kinds: Line['as'][]): string[] => p.lines.filter((l) => kinds.includes(l.as)).map((l) => l.text);

const QUOTED = /^["“„«](.+)["”“»]\.?$/s;
/** A direction and no words: "(She opens it.)", "[steam]". */
const DIRECTION = /^[[(]\s*([^\])]+?)\s*[\])]\.?$/;
/** How something is said: "(smiling) Look at this." */
const MANNER = /^\(([^)]{2,60})\)\s*(?=\S)/;
/** What is seen, and behind it what is said: 'Close-up of a cup. "Cold again?"' */
const SEEN_AND_SAID = /^([^"“”„]{4,}[.:,!)–—-])\s*["“„]([^"“”]+)["”]\s*$/;
const asSentence = (text: string): string => (/[.!?…]$/.test(text) ? upper(text) : `${upper(text)}.`);

function put(part: Part, field: Field | 'plain', text: string): void {
  let line = text.trim();
  if (!line || /^(?:-|–|—|n\/a|none|x)$/i.test(line)) return;
  const add = (as: Line['as'], what: string) => part.lines.push({ as, text: what });
  const direction = DIRECTION.exec(line)?.[1];
  if (direction && field !== 'overlay') return void add('visual', asSentence(direction));
  if (field === 'sound') return void add('visual', `Sound: ${asSentence(line)}`);
  if (field === 'button') return void (part.button = line.replace(QUOTED, '$1'));
  if (field === 'time') return void (part.time = timeIn(line, true)?.time ?? part.time);
  if (field === 'name') {
    part.name = line;
    part.role = roleOf(line) ?? part.role;
    return;
  }
  if (field === 'vo' || field === 'plain') {
    const manner = MANNER.exec(line);
    if (manner) add('visual', asSentence(manner[1]!));
    line = line.slice(manner?.[0].length ?? 0);
  }
  const both = field === 'plain' ? SEEN_AND_SAID.exec(line) : null;
  if (both) {
    add('visual', both[1]!.replace(/[:,–—-]$/, '.'));
    return void add('vo', both[2]!);
  }
  const quoted = QUOTED.exec(line)?.[1];
  add(field === 'plain' && quoted ? 'vo' : field, field === 'visual' ? line : (quoted ?? line));
}

/** Lines that stand below each other in one cell, or in one paragraph, each with its label if it has one. In a text that is shown, " / " parts the lines of a cell. */
function putAll(part: Part, field: Field | 'plain', text: string): void {
  let current = field;
  for (const line of text.split(/[\v\n]/)) {
    const [, label = '', rest = ''] = LABEL.exec(line.trim()) ?? [];
    const named = label && !/\d$/.test(label) ? fieldOf(label) : undefined;
    current = named ?? current;
    put(part, current, named ? rest : line);
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Tables

type Column = Field | null;
interface Columns {
  columns: Column[];
  rows: string[][];
  /** The names of its columns, when there are any. */
  head?: string;
}

/** `above`: the table before it, when this one may be the rest of it on the next page. */
function columnsOf([head = [], ...rows]: readonly string[][], above: Columns | null): Columns | null {
  const named = head.map((cell): Column => fieldOf(cell) ?? null);
  if (named.includes('vo') || (named.includes('visual') && (named.includes('time') || named.includes('overlay')))) {
    // "Scene" is mostly a number.
    return { rows, head: head.join('|'), columns: named.map((field, i) => (field === 'visual' && rows.every((r) => !r[i] || /^\D{0,8}\d{0,3}$/.test(r[i]!)) ? null : field)) };
  }
  if (named.filter(Boolean).length > 1 && (named.includes('visual') || named.includes('overlay'))) {
    // "Beat | Anna | Super": of the columns whose name says nothing, the one with the most to say is the voice.
    const open = named.flatMap((field, i) => (field ? [] : [{ i, words: rows.reduce((sum, r) => sum + countWords(r[i] ?? ''), 0) }]));
    const voice = open.sort((a, b) => b.words - a.words)[0];
    if (voice && voice.words > 2 * rows.length) return { rows, head: head.join('|'), columns: named.map((field, i) => (i === voice.i ? 'vo' : field)) };
  }
  // Nobody has written above the columns what is in them. A script shows itself by its times, or by the names of its parts.
  const all = [head, ...rows];
  if (above && above.columns.length === head.length) return { ...above, rows: all };
  const most = (i: number, holds: (cell: string) => boolean) => all.filter((r) => r[i] && holds(r[i]!)).length > all.length * 0.6;
  const timed = (cell: string) => (/\d/.test(cell) ? timeIn(cell, true) : null);
  const columns = head.map((_, i): Column => (most(i, (c) => timed(c)?.rest === '' && timed(c)?.time.from !== undefined) ? 'time' : most(i, (c) => roleOf(c) !== null) ? 'name' : null));
  if (columns.includes('name')) columns.forEach((c, i) => { columns[i] = c ?? (most(i, (cell) => timed(cell)?.rest === '') ? 'time' : null); });
  const open = columns.flatMap((c, i) => (c ? [] : [i]));
  if (!columns.some(Boolean) || !open.length || open.length > 3) return null;
  // What is seen usually stands to the left of what is heard.
  const usual: Column[] = open.length === 1 ? ['vo'] : open.length === 2 ? ['visual', 'vo'] : ['visual', 'vo', 'overlay'];
  open.forEach((column, i) => { columns[column] = usual[i]!; });
  return { rows: all, columns };
}

const partsIn = ({ columns, rows }: Columns): Part[] => rows.map((row) => {
  const part = newPart();
  columns.forEach((field, i) => field && row[i] && putAll(part, field, row[i]!.replaceAll(' / ', '\v')));
  return part;
}).filter((p) => p.lines.length);

function fromTables(blocks: readonly Block[]): Draft[] {
  const drafts: Draft[] = [];
  let title = '';
  let above: Columns | null = null;
  for (const block of blocks) {
    if (block.type === 'page') continue;
    if (block.type === 'table') {
      const found = columnsOf(block.rows, above);
      const parts = found ? partsIn(found) : [];
      if (above && found?.head === above.head) drafts.at(-1)!.parts.push(...parts);
      else if (parts.length > 1) drafts.push({ title, parts });
      else continue;
      above = found;
      continue;
    }
    above = null;
    if (block.type === 'list') continue;
    const [last = ''] = block.text.split('\n').slice(-1);
    title = TITLED.exec(last)?.slice(1).find(Boolean) ?? (block.type === 'heading' || TITLED.test(last) ? last : title);
  }
  return drafts;
}

// ---------------------------------------------------------------------------------------------------------------------
// Lines

/** What begins a part: its name, its time, or both. Null for a line that only says something. */
function headOf(line: string, heading: boolean): { part: Part; rest: string; scene: boolean } | null {
  const timed = timeIn(line);
  const left = (timed?.rest ?? line).replace(/^[[(]+/, '').trim();
  const [, first = '', after = ''] = /^([^:|–—\])]{1,48}?)\s*(?:[:|–—\])]|\s-\s|$)\s*([^]*)$/.exec(left) ?? [];
  const counted = COUNTED.exec(first);
  const name = first.replace(COUNTED, '').trim();
  const role = roleOf(first);
  if (BODY.test(name)) return { part: newPart('', null, timed?.time), rest: after.replace(EDGE, ''), scene: false };
  if (HOOKS.test(name) && countWords(name) <= 5) return { part: { ...newPart(name, 'hook'), hooks: true }, rest: after, scene: false };
  if (role) return { part: newPart(name, role, timed?.time), rest: after.replace(EDGE, ''), scene: false };
  // "Beat 2: Problem", "Scene 1 – Kitchen".
  if (counted && (counted[1] || name || after) && (heading || timed || /^\p{L}/u.test(first))) {
    const next = after && roleOf(after);
    return next ? { part: newPart(after, next, timed?.time), rest: '', scene: false } : { part: newPart('', null, timed?.time), rest: [name, after].filter(Boolean).join('. '), scene: !!counted[1] && !fieldOf(name) };
  }
  if (timed) return { part: newPart('', null, timed.time), rest: left, scene: false };
  return null;
}

/** Goes through the document once. A new title begins a new script. */
function fromLines(blocks: readonly Block[]): { drafts: Draft[]; labelled: boolean } {
  const drafts: Draft[] = [{ title: '', parts: [] }];
  let part: Part | null = null;
  let field: Field | 'plain' = 'plain';
  /** `beside`: in a part of the document that is no part of the script. `played`: it is written like a screenplay. */
  let [labelled, beside, played] = [false, false, false];
  /** The label that every part begins with. */
  let opener: Field | null = null;
  const begin = (next: Part): Part => {
    [part, field, beside] = [next, 'plain', false];
    drafts.at(-1)!.parts.push(next);
    return next;
  };
  const say = (text: string) => {
    if (beside) return;
    if (!part) begin(newPart());
    put(part!, field, text);
  };
  const line = (raw: string, heading: boolean, item: boolean) => {
    const text = raw.replace(/\*\*|__/g, '').trim();
    if (!text) return;
    if (heading && ALONE.test(text)) {
      drafts.splice(0, Infinity, { title: drafts[0]!.title, parts: [] });
      [part, field, beside, labelled] = [null, 'plain', false, false];
      return;
    }
    const [, titled, called] = (heading || countWords(text) <= 10) && !/[.!?]$/.test(text) ? (TITLED.exec(text) ?? []) : [];
    if (titled !== undefined || called !== undefined) {
      if (drafts.at(-1)!.parts.length) drafts.push({ title: '', parts: [] });
      drafts.at(-1)!.title = titled || called || text;
      [part, field, beside] = [null, 'plain', false];
      return;
    }
    const head = headOf(text, heading);
    if (head && !(part?.hooks && item)) {
      [labelled, opener] = [true, null];
      begin(head.part);
      if (head.rest) putAll(head.part, head.scene ? 'visual' : 'plain', head.rest);
      return;
    }
    const [, label = '', rest = ''] = LABEL.exec(text) ?? [];
    const named = fieldOf(label);
    if (heading) {
      if (BESIDE.test(text.replace(/’/g, '\'')) && !named) [beside, part] = [true, null];
      else if (!drafts.at(-1)!.parts.length && !drafts.at(-1)!.title) drafts.at(-1)!.title = text;
      else begin(newPart(text));
      return;
    }
    if (label && !named && BESIDE.test(label)) {
      if (part && ON_SET.test(label)) put(part, 'visual', `${upper(label)}: ${asSentence(rest)}`);
      return;
    }
    if (named) {
      labelled = true;
      const again = part?.lines.some((l) => l.as === named);
      if (!part || (part.lines.length > 0 && (named === opener || (again && part.role === null)))) begin(newPart());
      opener ??= named;
      [field, beside] = [named, false];
      if (rest) put(part!, named, rest);
      return;
    }
    // A name in capital letters stands above or in front of what somebody says in a screenplay.
    if (/^(?:INT|EXT)\b[. /]/.test(text)) {
      [labelled, played] = [true, true];
      begin(newPart()).lines.push({ as: 'visual', text: asSentence(text) });
      return;
    }
    const speaks = /^[A-Z][A-Z .'’-]{1,28}(\s*\((?:V\.?O\.?|O\.?S\.?|cont'?d)\.?\))?\s*(?::\s*(.*))?$/.exec(text);
    if (speaks && (speaks[2] || speaks[1] || played)) {
      [labelled, field] = [true, 'vo'];
      if (speaks[2]) say(speaks[2]);
      return;
    }
    say(text);
  };
  for (const block of blocks) {
    // In a screenplay an empty line ends what somebody says.
    if (played) field = 'plain';
    if (block.type === 'heading') line(block.text, true, false);
    else if (block.type === 'list') for (const item of block.items) line(item, false, true);
    else if (block.type === 'text') for (const text of block.text.split('\n')) line(text, false, false);
    // "Hook | Is your coffee cold again?" is a line with a label as well. Every other table is no part of the script.
    else if (block.type === 'table') for (const [label = '', ...cells] of block.rows) if (cells.length < 3 && (roleOf(label) || fieldOf(label))) line(`${label}: ${cells.filter(Boolean).join(' ')}`, false, false);
  }
  return { drafts, labelled };
}

// ---------------------------------------------------------------------------------------------------------------------
// Plain text

const ENGLISH = /\b(?:the|and|you|your|is|it|this|to|with|my|i|of|for)\b/gi;
export const looksEnglish = (text: string): boolean => (text.match(ENGLISH)?.length ?? 0) >= countWords(text) * 0.12;
const sentencesOf = (text: string): string[] => text.split(/(?<=[.!?…]["”']?)\s+(?=\S)/).filter((s) => /[\p{L}\p{N}]/u.test(s));

/** Sentences of one kind belong together, up to what fits into a few seconds. */
function plainBeats(lines: readonly string[], opened = false): ReadyBeat[] {
  const said = lines.flatMap(sentencesOf).map((s) => s.trim());
  const roles = rolesOfLines(opened ? ['', ...said] : said, looksEnglish(said.join(' '))).slice(opened ? 1 : 0);
  const beats: ReadyBeat[] = [];
  said.forEach((text, i) => {
    const last = beats.at(-1);
    const short = last?.role === 'hook' && (countWords(last.vo) < 4 || (beats.length === 1 && countWords(text) <= 3));
    if (last && (short || (last.role === roles[i] && countWords(last.vo) + countWords(text) <= WORDS))) last.vo += ` ${text}`;
    else beats.push({ role: roles[i]!, name: '', vo: text, overlay: '', visual: '', seconds: null });
  });
  return beats;
}

// ---------------------------------------------------------------------------------------------------------------------
// Put together

const join = (lines: readonly string[]): string => lines.join(' ').replace(/\s+/g, ' ').trim();

/** The name a script gives its part, unless it is only what the part is called anyway. */
function ownName({ name, role }: Part): string {
  const plain = name.replace(/\s*#?\d+$/, '').trim();
  return role && (sameLine(plain) === role || sameLine(plain) === sameLine(ROLE_CRAFT[role].name)) ? '' : (/\p{Ll}/u.test(plain) ? plain : upper(plain.toLowerCase())).slice(0, 120);
}

function finish({ title, parts }: Draft, labelled = false): ReadyScript | null {
  const known = parts.filter((p) => p.lines.length);
  const voiced = known.some((p) => linesAs(p, 'vo').length);
  // What stands above the first label is the title, and notes for whoever makes it.
  if (labelled && known.length > 1 && !known[0]!.name && known[0]!.lines.every((l) => l.as === 'plain')) {
    const [head] = known.shift()!.lines;
    title ||= countWords(head!.text) <= 10 ? head!.text : '';
  }
  const hooks: string[] = [];
  const beats: (Omit<ReadyBeat, 'role'> & { role: BeatRole | null })[] = [];
  known.forEach((p, i) => {
    // Where a script marks what is said, everything else is seen.
    const seen = voiced && !p.hooks && (p.role === null || linesAs(p, 'vo').length > 0);
    const vo = seen ? linesAs(p, 'vo') : linesAs(p, 'vo', 'plain');
    const visual = join(seen ? linesAs(p, 'visual', 'plain') : linesAs(p, 'visual'));
    const opened = beats.some((b) => b.role === 'hook');
    if (p.hooks) {
      const taken = opened || known.some((q) => q.role === 'hook' && !q.hooks);
      if (!taken && vo[0]) beats.push({ role: 'hook', name: '', vo: vo[0], overlay: '', visual, seconds: null });
      return void hooks.push(...(taken ? vo : vo.slice(1)));
    }
    // "Hook 1", "Hook 2", "Hook 3" and then the rest: the first opens it, the others are for trying.
    if (p.role === 'hook' && opened) return void hooks.push(join(vo));
    const { from, to = known[i + 1]?.time.from, long } = p.time;
    const seconds = long ?? (from !== undefined && to !== undefined && to > from ? to - from : null);
    const overlay = join(linesAs(p, 'overlay'));
    if (p.role === null && !overlay && !visual && seconds === null && countWords(join(vo)) > WORDS) return void beats.push(...plainBeats(vo, beats.length > 0));
    beats.push({ role: p.role, name: ownName(p), vo: join(vo), overlay, visual, seconds, ...(p.button ? { button: p.button } : {}) });
  });
  const guessed = rolesOfLines(beats.map((b) => b.vo || b.overlay), looksEnglish(beats.map((b) => b.vo).join(' ')));
  const [first, ...rest] = beats.slice(0, MOST).map((b, i): ReadyBeat => ({ ...b, role: i ? (b.role === 'hook' ? 'story' : (b.role ?? guessed[i]!)) : 'hook' }));
  if (!first || (!rest.length && countWords(first.vo) < 12)) return null;
  return { title: title.trim(), hooks: hooks.filter((h) => h.trim()), beats: [first, ...rest] };
}

/** The scripts in a document, in their order. None when there is nothing in it that could be said or shown. */
export function readScripts(blocks: readonly Block[]): ReadyScript[] {
  const tables = fromTables(blocks);
  const { drafts, labelled } = fromLines(tables.length ? blocks.filter((b) => b.type !== 'table') : blocks);
  if (tables.length) {
    // Beside a table only the other openings count.
    const hooks = drafts.flatMap((d) => d.parts.filter((p) => p.hooks).flatMap((p) => linesAs(p, 'plain', 'vo')));
    return tables.flatMap((draft) => finish(draft) ?? []).map((script, i) => (i ? script : { ...script, hooks: [...script.hooks, ...hooks] }));
  }
  if (labelled) return drafts.flatMap((draft) => finish(draft, true) ?? []);
  // A paper with chapters or tables, and no sign of a script in it.
  if (blocks.some((b) => b.type === 'table') || blocks.filter((b) => b.type === 'heading').length > 2) return [];
  return drafts.flatMap(({ title: name, parts }) => {
    const beats = plainBeats(parts.flatMap((p) => [...(p.name ? [p.name] : []), ...linesAs(p, 'plain', 'vo')]));
    return beats.length > 1 ? [{ title: name, beats: beats.slice(0, MOST), hooks: [] }] : [];
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// Into the studio

/** Seconds that a beat needs in which nobody speaks. */
const toRead = (overlay: string): number => Math.max(2, 0.8 + countWords(overlay) * 0.35);
const PRODUCT = /\b(?:logo|pack ?shot|end ?(?:card|frame)|product (?:shot|picture|photo|image|hero))\b/i;

/** What the studio gets: a length for every beat, and an idea for the picture where the script names none. */
export const draftsOf = ({ beats }: ReadyScript, facts: Facts, pace: number): BeatDraft[] => beats.map(({ seconds, vo, overlay, visual, ...beat }) => {
  const shotId = visual ? null : (ROLE_CRAFT[beat.role].shots[0] ?? null);
  return {
    ...beat, shotId,
    vo: vo.slice(0, 2000), overlay: overlay.slice(0, 300), visual: (shotId ? visualFor(shotId, beat.role, facts) : visual).slice(0, 1500),
    source: shotId ? sourceForShot(shotId) : PRODUCT.test(visual) ? 'product' : 'footage',
    seconds: Math.min(120, Math.max(0.5, seconds ?? (vo ? Math.max(1, secondsFor(vo, pace)) : toRead(overlay)))),
  };
});
