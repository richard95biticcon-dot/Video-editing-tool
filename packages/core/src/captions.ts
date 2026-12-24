import type { CaptionAnimation, CaptionStyle, CaptionWord, TranscriptWord } from './types';
import { clone, partWell } from './util';

const base: CaptionStyle = {
  preset: 'clean',
  font: 'Montserrat',
  weight: 800,
  italic: false,
  size: 74,
  lineHeight: 1.12,
  tracking: -5,
  align: 'center',
  uppercase: false,
  fill: '#ffffff',
  stroke: { color: '#000000', width: 0 },
  shadow: { enabled: true, color: '#000000b3', blur: 16, x: 0, y: 4 },
  box: { mode: 'none', color: '#000000', padX: 24, padY: 12, radius: 14 },
  accent: '#d7f64a',
  animation: 'highlight',
  activeColor: '#d7f64a',
  activeBox: '#d7f64a',
  maxWords: 4,
  maxLines: 2,
  y: 0.2,
  width: 0.82,
};

const noShadow = { enabled: false, color: '#00000000', blur: 0, x: 0, y: 0 };
/** Holds white letters together on a white shirt or a bright window, where a shadow alone is lost, and is too thin to be seen as an outline. */
const hairline = { color: '#000000', width: 4 };

const preset = (id: string, name: string, use: string, style: Partial<CaptionStyle>) => ({ id, name, use, style: { ...base, ...style, preset: id } });

/** `use` is shown in the picker and given to the AI, so style choices have a reason behind them. */
export const CAPTION_PRESETS: { id: string; name: string; use: string; style: CaptionStyle }[] = [
  preset('punch', 'Punch', 'High-energy talking head; the default for hooks and podcasts', {
    weight: 900, uppercase: true, size: 86, stroke: { color: '#000000', width: 12 }, activeColor: '#d7f64a', maxWords: 3, maxLines: 1, animation: 'pop',
  }),
  preset('slab', 'Slab', 'Loudest option for gyms, sport and offers', {
    font: 'Anton', weight: 400, uppercase: true, size: 112, tracking: 5, stroke: { color: '#000000', width: 10 }, activeColor: '#ffd23f', maxWords: 3, maxLines: 1,
  }),
  preset('slider', 'Slider', 'A box follows the voice; clear with the sound off', {
    font: 'Poppins', weight: 800, size: 72, stroke: hairline, animation: 'box', activeColor: '#101010', activeBox: '#d7f64a', maxWords: 4,
  }),
  preset('calm', 'Calm', 'Whole phrases in two lines that light up as they are said; podcasts, interviews and stories', {
    font: 'Inter', weight: 700, size: 62, lineHeight: 1.22, tracking: -10, stroke: hairline, animation: 'karaoke', activeColor: '#ffffff', maxWords: 12,
  }),
  preset('native', 'Native', 'Looks typed in the app; best for UGC-style ads', {
    font: 'Inter', weight: 700, size: 56, fill: '#111111', activeColor: '#111111', accent: '#d0174f', animation: 'none', lineHeight: 1.34, shadow: noShadow,
    box: { mode: 'line', color: '#ffffff', padX: 20, padY: 9, radius: 12 }, maxWords: 7, y: 0.18,
  }),
  preset('clean', 'Clean', 'Quiet and legible; tutorials, founders, B2B', { size: 62, weight: 700, stroke: hairline, animation: 'none', maxWords: 6, activeColor: '#ffffff' }),
  preset('one-word', 'One word', 'Fast cuts and big statements', {
    font: 'Archivo Black', weight: 400, uppercase: true, size: 128, animation: 'single', maxWords: 1, maxLines: 1, activeColor: '#ffffff', stroke: { color: '#000000', width: 8 }, y: 0.05,
  }),
  preset('build', 'Build', 'Words arrive as they are said; stories and reveals', { font: 'Poppins', weight: 700, size: 70, stroke: hairline, animation: 'reveal', maxWords: 6, activeColor: '#ffffff' }),
  preset('broadcast', 'Broadcast', 'Solid bar; busy footage and interviews', {
    font: 'Roboto', weight: 700, size: 58, animation: 'none', activeColor: '#ffffff', lineHeight: 1.3, shadow: noShadow, box: { mode: 'block', color: '#000000d9', padX: 26, padY: 14, radius: 8 }, maxWords: 8,
  }),
  preset('editorial', 'Editorial', 'Beauty, interiors, slower premium ads', {
    font: 'Playfair Display', weight: 800, italic: true, size: 76, tracking: -5, stroke: hairline, animation: 'reveal', activeColor: '#ffffff', maxWords: 5, y: 0.24,
  }),
  preset('comic', 'Comic', 'Gaming, kids, comedy', { font: 'Bangers', weight: 400, size: 100, tracking: 20, stroke: { color: '#1a1030', width: 12 }, activeColor: '#ff5fa2', animation: 'pop', maxWords: 3, maxLines: 1 }),
  preset('marker', 'Marker', 'Handmade, behind the scenes', { font: 'Permanent Marker', weight: 400, size: 74, stroke: hairline, activeColor: '#ffd23f', maxWords: 4 }),
  preset('terminal', 'Terminal', 'Software and tech demos', {
    font: 'JetBrains Mono', weight: 700, size: 48, tracking: 0, fill: '#c9f7d0', activeColor: '#ffffff', animation: 'reveal', lineHeight: 1.36, shadow: noShadow, box: { mode: 'line', color: '#0b1210e6', padX: 18, padY: 9, radius: 6 }, maxWords: 6,
  }),
];

export const DEFAULT_CAPTION_PRESET = 'punch';

/** Black or white, whichever can be read on this colour. */
export function inkOn(color: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255) as [number, number, number];
  return 0.299 * r + 0.587 * g + 0.114 * b > 0.55 ? '#101010' : '#ffffff';
}

export function captionPreset(id: string): CaptionStyle {
  return clone((CAPTION_PRESETS.find((p) => p.id === id) ?? CAPTION_PRESETS[0]!).style);
}

export const CAPTION_ANIMATIONS: { id: CaptionAnimation; name: string }[] = [
  { id: 'none', name: 'Static' },
  { id: 'highlight', name: 'Colour the spoken word' },
  { id: 'pop', name: 'Pop the spoken word' },
  { id: 'box', name: 'Box follows the voice' },
  { id: 'karaoke', name: 'Light up as spoken' },
  { id: 'reveal', name: 'Reveal as spoken' },
  { id: 'single', name: 'One word at a time' },
];
/** Whether the word that is being said has a colour of its own. */
export const colorsSpoken = (animation: CaptionAnimation): boolean => !['none', 'karaoke', 'reveal'].includes(animation);

export const ENDS_SENTENCE = /[.!?…]["”’)]*$/;
export const ENDS_CLAUSE = /[,;:–—]["”’)]*$/;
/** Leaving one of these hanging at the end of a caption makes it read badly. */
export const WEAK_ENDING: ReadonlySet<string> = new Set(['a', 'an', 'the', 'to', 'of', 'in', 'on', 'at', 'for', 'and', 'or', 'but', 'is', 'my', 'your', 'our', 'i', "i'm", 'with', 'that']);

/** Words that begin something, so a phrase may end before them. */
const OPENS: ReadonlySet<string> = new Set([
  'and', 'but', 'or', 'so', 'because', 'that', 'which', 'who', 'when', 'where', 'while', 'if', 'than', 'as', 'with', 'for', 'from', 'to', 'in', 'on', 'at', 'by', 'about', 'into', 'until', 'after', 'before', 'without', 'like', 'i', "i'm", 'he', 'she', 'we', 'they',
]);
/** Words that belong to the next one, and those among them that nobody ever stops after. Short words must not end a phrase in any language. */
const CLINGS: ReadonlySet<string> = new Set([
  ...WEAK_ENDING, 'as', 'by', 'from', 'than', 'if', 'so', 'because', 'his', 'her', 'their', 'its', 'we', 'you', 'he', 'she', 'they', 'it', 'this', 'these', 'very', 'no', 'not', 'who', 'what', 'which', 'when', 'where', 'why', 'how', 'was', 'were', 'are', 'be', 'have', 'has', 'had', 'do', 'does', 'did', 'can', 'will', 'would', 'into', 'about',
]);
const NEVER_LAST: ReadonlySet<string> = new Set(['a', 'an', 'the', 'to', 'of', 'my', 'your', 'our', 'his', 'her', 'their', 'its', 'very']);
/** Belong to the next word in "you said", "her coat" and "did you", but not in "told you about", "asked her when" and "what we did in". */
const EITHER: ReadonlySet<string> = new Set(['you', 'it', 'her', 'this', 'these', 'do', 'does', 'did']);
const bare = (text: string): string => text.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');

/** A word with its time, and who says it. */
export type Said = Pick<TranscriptWord, 'text' | 'start' | 'end'> & { speaker?: string | undefined };

/** What it costs to break between two words: nothing where a sentence is over, much where a phrase is torn apart. */
export function breakCost(before: Said, after: Said): number {
  const silence = after.start - before.end;
  if (ENDS_SENTENCE.test(before.text) || before.speaker !== after.speaker) return 0;
  if (ENDS_CLAUSE.test(before.text) || silence > 0.6) return 0.6;
  const [last, opens] = [bare(before.text), OPENS.has(bare(after.text))];
  const free = opens && EITHER.has(last);
  return (silence > 0.25 ? 1 : opens ? 1.4 : 3) + (!free && NEVER_LAST.has(last) ? 5 : !free && CLINGS.has(last) ? 2.5 : last.length < 4 ? 0.8 : 0);
}

export interface CaptionPage {
  words: TranscriptWord[];
  start: number;
  end: number;
}

/** Seconds. Somebody whose words go on after less than this did not stop for what others said meanwhile. */
const GOES_ON = 0.15;
/** Seconds. Where people talk at once, how long a caption waits for the one before it, how long one stays at the least, and the latest it comes. */
const WAITS = 0.5;
const STAYS = 0.5;
const LATEST = 1;

const voiceOf = (word: TranscriptWord | undefined): string => word?.speaker ?? '';

/** Keeps together what each person says in one go. Where two talk at once, their words come mixed. */
export function untangled(words: TranscriptWord[]): TranscriptWord[] {
  const turns: TranscriptWord[][] = [];
  const latest = new Map<string, TranscriptWord[]>();
  for (const word of words) {
    const own = latest.get(voiceOf(word));
    if (own && (own === turns[turns.length - 1] || word.start - own[own.length - 1]!.end < GOES_ON)) { own.push(word); continue; }
    const turn = [word];
    turns.push(turn);
    latest.set(voiceOf(word), turn);
  }
  return latest.size > 1 ? turns.flat() : words;
}

/** Lets captions of people who talk at once follow each other, each for long enough to be read, instead of cutting each other off. */
function inTurn(pages: CaptionPage[]): CaptionPage[] {
  const sorted = pages.sort((a, b) => a.start - b.start);
  const spoken = sorted.map(({ start, end }) => ({ start, end }));
  sorted.forEach((page, i) => {
    const before = sorted[i - 1];
    if (!before) return;
    const { start, end } = spoken[i - 1]!;
    const atOnce = page.start < end && voiceOf(page.words[0]) !== voiceOf(before.words[0]);
    if (!atOnce && before.start <= start) return;
    const due = Math.max(before.start + STAYS, page.start, atOnce ? Math.min(end, page.start + WAITS) : 0);
    page.start = Math.max(before.start + GOES_ON, Math.min(due, page.start + LATEST));
    page.end = Math.max(page.end, page.start + STAYS);
  });
  return sorted;
}

/** How many words and letters a caption has room for. */
interface Room {
  maxWords: number;
  maxChars: number;
}
const lettersOf = (words: readonly TranscriptWord[]): number => words.reduce((n, w) => n + w.text.length + 1, -1);

/** A few words at a time in the rhythm of the voice, without a "the" or "to" left hanging. */
function inBeats(run: TranscriptWord[], { maxWords, maxChars }: Room): TranscriptWord[][] {
  const out: TranscriptWord[][] = [[]];
  for (const word of run) {
    const current = out.at(-1)!;
    const previous = current.at(-1);
    if (previous) {
      const full = current.length >= maxWords || lettersOf([...current, word]) > maxChars;
      const clause = ENDS_CLAUSE.test(previous.text) && current.length >= Math.max(2, maxWords - 1);
      if (full && !clause && current.length > 2 && WEAK_ENDING.has(previous.text.toLowerCase())) out.push([current.pop()!]);
      else if (full || clause) out.push([]);
    }
    out.at(-1)!.push(word);
  }
  return out;
}

/** From so many words at once on, a caption is a phrase that is read and not a beat that is felt, so it has to end where a phrase does. */
const PHRASE = 4;
/** Seconds. A caption that is shown for less than this is hurried, such as the last word of a sentence on its own, and one below the second number only flickers. */
const READABLE = 1;
const FLICKER = 0.35;

/** Whole phrases, as few of them torn apart as possible, and about as long as each other. */
function inPhrases(run: TranscriptWord[], { maxWords, maxChars }: Room): TranscriptWord[][] {
  const priceOf = (first: number, to: number): number | null => {
    const words = run.slice(first, to);
    const letters = lettersOf(words);
    if (words.length > 1 && (words.length > maxWords || letters > maxChars)) return null;
    const [last, next] = [words.at(-1)!, run[to]];
    const empty = Math.max(0, 1 - Math.max(letters / maxChars, words.length / maxWords));
    const shown = (next?.start ?? last.end) - words[0]!.start;
    // One caption more is better than a phrase torn apart, unless there is next to nothing in it. One that nobody can read is worse than both.
    return 0.3 + 0.7 * empty ** 2 + Math.max(0, READABLE - shown) * 3 + (shown < FLICKER ? 4 : 0) + (next ? breakCost(last, next) : 0);
  };
  return partWell(run.length, priceOf).map(([first, to]) => run.slice(first, to));
}

/** What is said in one go: until a sentence is over, somebody stops for a moment, or another one speaks. */
function inOneGo(words: TranscriptWord[], pause: number): TranscriptWord[][] {
  const out: TranscriptWord[][] = [];
  for (const word of words) {
    const previous = out.at(-1)?.at(-1);
    if (!previous || ENDS_SENTENCE.test(previous.text) || word.start - previous.end > pause || voiceOf(word) !== voiceOf(previous)) out.push([word]);
    else out.at(-1)!.push(word);
  }
  return out;
}

/**
 * Groups spoken words into captions the way an editor would: never across a sentence end, a real pause or two speakers, long ones as whole
 * phrases, and holding each of them until the next begins when the gap is short.
 */
export function pageWords(words: TranscriptWord[], opts: { maxWords: number; maxChars?: number; pause?: number; hold?: number }): CaptionPage[] {
  const { maxWords, maxChars = 34, pause = 0.45, hold = 0.35 } = opts;
  const divide = maxWords < PHRASE ? inBeats : inPhrases;
  const pages = inOneGo(untangled(words).filter((w) => w.text.trim()), pause).flatMap((run) => divide(run, { maxWords, maxChars }))
    .map((page): CaptionPage => ({ words: page, start: page[0]!.start, end: page.at(-1)!.end }));
  const shown = inTurn(pages);
  shown.forEach((page, i) => {
    const next = shown[i + 1];
    const limit = page.end + hold;
    page.end = next ? Math.min(limit, next.start) : limit;
    if (next && next.start - page.end < 0.12) page.end = next.start;
  });
  return shown;
}

/** Seconds. How far from a cut a caption still comes with the new picture, how exact the end of a word is, and how long it takes to read one. */
const [NEAR_CUT, INEXACT, READ] = [0.12, 0.04, 0.3];

/** A caption whose words are over goes with its picture instead of hanging over the next one, and one whose words come right after a cut comes with the cut. Seconds, both in order. */
export function goWithPicture(pages: CaptionPage[], cuts: readonly number[]): void {
  let from = 0;
  pages.forEach((page, i) => {
    const before = pages[i - 1]?.end ?? 0;
    while (from < cuts.length && cuts[from]! < page.start - NEAR_CUT) from++;
    const first = cuts[from];
    if (first !== undefined && first < page.start && first >= before) page.start = first;
    const said = page.words.at(-1)!.end - INEXACT;
    let next = from;
    while (next < cuts.length && cuts[next]! < Math.max(said, page.start + READ)) next++;
    const cut = cuts[next];
    if (cut !== undefined && cut < page.end) page.end = cut;
  });
}

/**
 * Words that stand together as they are drawn. The end of a caption is a break itself, and a full stop or a comma there only looks cluttered, while ? and !
 * carry meaning. In the middle every sign stays: without it "This is Brisk. It is cold" reads as one sentence.
 */
export const displayWords = (texts: readonly string[], uppercase: boolean): string[] => texts.map((text, i) => {
  const shown = i < texts.length - 1 ? text.trim() : text.trim().replace(/[.,;:]+(["”’)]*)$/, '$1');
  return uppercase ? shown.toUpperCase() : shown;
});
export const displayWord = (text: string, uppercase: boolean): string => displayWords([text], uppercase)[0]!;

/** Scripts written without spaces between words: Chinese, Japanese, Thai, Lao, Khmer, Burmese. */
export const UNSPACED = /[\u0e00-\u0eff\u1000-\u109f\u1780-\u17ff\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff]/;

/** Splits a stretch of such a script into words; everything else stays whole, with its punctuation. */
export function withoutSpaces(chunk: string): string[] {
  if (!UNSPACED.test(chunk)) return [chunk];
  const out: string[] = [];
  for (const { segment, isWordLike } of new Intl.Segmenter(undefined, { granularity: 'word' }).segment(chunk)) {
    // Punctuation belongs to the word before it, as in every other language.
    if (isWordLike || !out.length) out.push(segment);
    else out[out.length - 1] += segment;
  }
  return out;
}

export function wordsText(words: readonly Pick<CaptionWord, 'text'>[]): string {
  return words.map((w) => w.text.trim()).join(' ');
}

const retyped = (word: CaptionWord, text: string): CaptionWord => {
  if (word.text === text) return word;
  const { unsure: _, ...rest } = word;
  return { ...rest, text };
};

/** Old words `from` to `to` that became the new words `at` to `until`. */
interface Change { from: number; to: number; at: number; until: number }

/** Where an edited text differs from the old words. Everything in between is the same word in the same order. */
function changesOf(oldWords: readonly { text: string }[], next: readonly string[]): Change[] {
  const [n, m] = [oldWords.length, next.length];
  /** How many words the rest of the old text and the rest of the new one have in common. */
  const common = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  const same = (i: number, j: number) => i < n && j < m && oldWords[i]!.text === next[j];
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) common[i]![j] = same(i, j) ? common[i + 1]![j + 1]! + 1 : Math.max(common[i + 1]![j]!, common[i]![j + 1]!);
  const out: Change[] = [];
  let [from, at, i, j] = [0, 0, 0, 0];
  const close = () => { if (i > from || j > at) out.push({ from, to: i, at, until: j }); };
  while (i < n || j < m) {
    if (same(i, j)) {
      close();
      [from, at] = [++i, ++j];
    } else if (j === m || (i < n && common[i + 1]![j]! >= common[i]![j + 1]!)) i++;
    else j++;
  }
  close();
  return out;
}

/** Words typed in between two others need time from a neighbour. At the ends of a caption there may be `free` time for them. */
function withRoom(changes: Change[], last: number, free: { before: boolean; after: boolean }): Change[] {
  const out: Change[] = [];
  for (const { from, to, at, until } of changes) {
    const fits = from < to || (from === 0 && free.before) || (from === last && free.after);
    const change = fits ? { from, to, at, until } : from > 0 ? { from: from - 1, to, at: at - 1, until } : { from, to: Math.min(last, to + 1), at, until: until + Math.min(last, 1) };
    const before = out.at(-1);
    // Both sides of one word at the start asked for the time of that word.
    if (before && change.from < before.to) Object.assign(before, { to: Math.max(before.to, change.to), until: change.until });
    else out.push(change);
  }
  return out;
}

interface Span { start: number; end: number }

/** Words one after the other over a stretch of time, longer ones for longer. */
export function wordTimes(texts: readonly string[], { start, end }: Span): Span[] {
  const total = texts.reduce((sum, t) => sum + t.length + 2, 0);
  let at = start;
  return texts.map((text) => ({ start: at, end: (at += ((end - start) * (text.length + 2)) / total) }));
}

/** New words in the time of old ones. */
function spread(old: CaptionWord[], texts: string[], span: Span): CaptionWord[] {
  const times = wordTimes(texts, span);
  return texts.map((text, i) => {
    // The first word keeps its link to the transcript, so correcting it again still knows what it stands for.
    const { ref, moved } = i === 0 ? (old[0] ?? {}) : {};
    const emoji = i === 0 ? old.find((w) => w.emoji)?.emoji : undefined;
    const bleep = old.some((w) => w.bleep && w.text === text);
    return { text, ...times[i]!, ...(ref ? { ref } : {}), ...(ref && moved ? { moved } : {}), ...(emoji ? { emoji } : {}), ...(bleep ? { bleep } : {}) };
  });
}

/**
 * Spreads edited text over the old timing, so retyping a caption does not lose its sync. Untouched words keep theirs exactly. `within` is the time there
 * is for all of them, when it is more than the old words took: what is new at the ends uses it.
 */
export function retimeWords(oldWords: CaptionWord[], text: string, within?: Span): CaptionWord[] {
  const next = text.split(/\s+/).filter(Boolean);
  if (!next.length) return [];
  const last = oldWords.length;
  const own = { start: oldWords[0]?.start ?? 0, end: oldWords[last - 1]?.end ?? next.length * 0.3 };
  const { start, end } = within ?? own;
  const free = { before: start < own.start, after: end > own.end };
  const out: CaptionWord[] = [];
  let done = 0;
  for (const { from, to, at, until } of withRoom(changesOf(oldWords, next), last, free)) {
    const [old, texts] = [oldWords.slice(from, to), next.slice(at, until)];
    const time = { start: from === 0 ? start : (old[0]?.start ?? own.end), end: to === last ? end : (old.at(-1)?.end ?? own.start) };
    const longer = (from === 0 && free.before) || (to === last && free.after);
    out.push(...oldWords.slice(done, from));
    if (old.length !== texts.length || (longer && texts.length > 1)) out.push(...spread(old, texts, time));
    else out.push(...texts.map((t, i) => ({ ...retyped(old[i]!, t), ...(longer ? time : {}) })));
    done = to;
  }
  return [...out, ...oldWords.slice(done)];
}

/** Seconds. A caption stays for a moment after its words. With more time than this before or after them, somebody has made it longer. */
const SPARE = 0.5;
/** Seconds by which times may differ that are the same: captions begin and end on frames. */
const SAME = 0.05;

/** Seconds that so many words take to be read, and that a caption stays at least. */
export const readingTime = (words: number): number => Math.max(1, words * 0.4);

/** The words of a caption of `length` seconds one after the other over all of it, each for as long as it takes to say it. */
export function fillCaption(words: CaptionWord[], length: number): CaptionWord[] {
  const times = spread([], words.map((w) => w.text), { start: 0, end: length });
  return words.map((word, i) => ({ ...word, start: times[i]!.start, end: times[i]!.end }));
}

/** Whether nobody says these words, and nobody gave them times of their own either: they go along when their caption gets longer. */
export const fillsCaption = (words: CaptionWord[], length: number): boolean =>
  !words.some((w) => w.ref) && fillCaption(words, length).every((w, i) => Math.abs(w.start - words[i]!.start) < SAME && Math.abs(w.end - words[i]!.end) < SAME);

/**
 * Another wording for a caption of `length` seconds. Words that stay keep their times, and others take the time of those they replace, with what the caption
 * was made longer by. Words that nobody says have no times: they fill the caption.
 */
export function rewordCaption(words: CaptionWord[], text: string, length: number): CaptionWord[] {
  const next = text.split(/\s+/).filter(Boolean);
  const kept = words.length - changesOf(words, next).reduce((n, { from, to }) => n + to - from, 0);
  if (!words.some((w) => w.ref) && (kept * 2 < next.length || fillsCaption(words, length))) return fillCaption(retimeWords(words, text), length);
  const [first, last] = [words[0]?.start ?? 0, words.at(-1)?.end ?? length];
  return retimeWords(words, text, { start: first > SPARE ? 0 : first, end: length - last > SPARE ? length : last });
}

/** What somebody typed for some words. */
export interface Typed {
  /** What stands in the place of each word now. An empty one joins the word before. */
  places: string[];
  /** What was typed in between, by the number of the word before it; -1 is in front of all of them. */
  between: Map<number, string>;
}

const bareWord = (text: string): string => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '') || text;

/** A text typed anew, told word by word. Words that are still there keep their place, also with another comma or capital, so that they keep their times. */
export function typedAnew(words: readonly { text: string }[], text: string): Typed {
  const next = text.split(/\s+/).filter(Boolean);
  const places: string[] = [];
  const between = new Map<number, string>();
  let same = 0;
  for (const { from, to, at, until } of changesOf(words.map((w) => ({ text: bareWord(w.text) })), next.map(bareWord))) {
    const [old, after] = [to - from, next.slice(at, until)];
    places.push(...next.slice(same, at));
    if (!old) between.set(from - 1, after.join(' '));
    const share = (i: number): number => (after.length > old ? Math.floor((i * after.length) / old) : i);
    for (let i = 0; i < old; i++) places.push(after.slice(share(i), share(i + 1)).join(' '));
    same = until;
  }
  return { places: [...places, ...next.slice(same)], between };
}

/** The same without anything in between: it goes along with the word before, or with the first one. */
export function withBetween({ places, between }: Typed): string[] {
  return places.map((text, i) => [i ? '' : (between.get(-1) ?? ''), text, between.get(i) ?? ''].filter(Boolean).join(' '));
}

/** What an edited caption says about the transcript, as entries for `project.fixes`, so that making the captions again keeps the correction. */
export function captionFixes(oldWords: CaptionWord[], text: string): Record<string, string> {
  const next = withBetween(typedAnew(oldWords, text));
  return Object.fromEntries(oldWords.flatMap(({ ref, text: was }, i) => (ref && next[i] !== was ? [[ref, next[i]!]] : [])));
}

/** A caption after corrections of the transcript, both by the `ref` of a word. Where somebody has written something else than what `was` there, it stays. */
export function correctCaption(words: readonly CaptionWord[], next: ReadonlyMap<string, string>, was: ReadonlyMap<string, string>): CaptionWord[] {
  const out: CaptionWord[] = [];
  for (let i = 0; i < words.length; i++) {
    const word = words[i]!;
    const [text, before] = [next.get(word.ref ?? ''), was.get(word.ref ?? '')];
    // Words added by hand belong to the one before them, and to its correction.
    const added = words.slice(i + 1).findIndex((w) => w.ref);
    const until = added < 0 ? words.length : i + 1 + added;
    const reads = (upTo: number) => before === undefined || bare(wordsText(words.slice(i, upTo))) === bare(before);
    if (text === undefined || !(reads(i + 1) || reads(until))) {
      out.push(word);
      continue;
    }
    const { unsure: _, ...rest } = word;
    const { end } = words[reads(i + 1) ? i : until - 1]!;
    const last = out.at(-1);
    if (text) out.push({ ...rest, text, end });
    else if (last) out[out.length - 1] = { ...last, end };
    if (!reads(i + 1)) i = until - 1;
  }
  return out;
}

const FILLERS = new Set(['um', 'uh', 'uhm', 'umm', 'erm', 'er', 'ah', 'hmm', 'mm', 'mhm', 'uh-huh']);

/** Only sounds that are never real words. "Like", "so" and "you know" are left alone: cutting them blindly breaks sentences. */
export function isFiller(text: string): boolean {
  return FILLERS.has(text.toLowerCase().replace(/[^a-z-]/g, ''));
}
