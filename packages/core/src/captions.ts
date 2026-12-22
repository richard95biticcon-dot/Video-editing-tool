import type { CaptionAnimation, CaptionStyle, CaptionWord, TranscriptWord } from './types';
import { clone } from './util';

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
    font: 'Poppins', weight: 800, size: 72, animation: 'box', activeColor: '#101010', activeBox: '#d7f64a', maxWords: 4,
  }),
  preset('native', 'Native', 'Looks typed in the app; best for UGC-style ads', {
    font: 'Inter', weight: 700, size: 56, fill: '#111111', activeColor: '#111111', accent: '#d0174f', animation: 'none', lineHeight: 1.34, shadow: noShadow,
    box: { mode: 'line', color: '#ffffff', padX: 20, padY: 9, radius: 12 }, maxWords: 7, y: 0.18,
  }),
  preset('clean', 'Clean', 'Quiet and legible; tutorials, founders, B2B', { size: 62, weight: 700, animation: 'none', maxWords: 6, activeColor: '#ffffff' }),
  preset('one-word', 'One word', 'Fast cuts and big statements', {
    font: 'Archivo Black', weight: 400, uppercase: true, size: 128, animation: 'single', maxWords: 1, maxLines: 1, activeColor: '#ffffff', stroke: { color: '#000000', width: 8 }, y: 0.05,
  }),
  preset('build', 'Build', 'Words arrive as they are said; stories and reveals', { font: 'Poppins', weight: 700, size: 70, animation: 'reveal', maxWords: 6, activeColor: '#ffffff' }),
  preset('broadcast', 'Broadcast', 'Solid bar; busy footage and interviews', {
    font: 'Roboto', weight: 700, size: 52, animation: 'none', activeColor: '#ffffff', lineHeight: 1.3, shadow: noShadow, box: { mode: 'block', color: '#000000d9', padX: 26, padY: 14, radius: 8 }, maxWords: 8,
  }),
  preset('editorial', 'Editorial', 'Beauty, interiors, slower premium ads', {
    font: 'Playfair Display', weight: 600, italic: true, size: 72, tracking: -10, animation: 'reveal', activeColor: '#ffffff', maxWords: 5, y: 0.24,
  }),
  preset('comic', 'Comic', 'Gaming, kids, comedy', { font: 'Bangers', weight: 400, size: 100, tracking: 20, stroke: { color: '#1a1030', width: 12 }, activeColor: '#ff5fa2', animation: 'pop', maxWords: 3, maxLines: 1 }),
  preset('marker', 'Marker', 'Handmade, behind the scenes', { font: 'Permanent Marker', weight: 400, size: 74, activeColor: '#ffd23f', maxWords: 4 }),
  preset('terminal', 'Terminal', 'Software and tech demos', {
    font: 'JetBrains Mono', weight: 700, size: 48, tracking: 0, fill: '#c9f7d0', activeColor: '#ffffff', animation: 'reveal', lineHeight: 1.36, shadow: noShadow, box: { mode: 'line', color: '#0b1210e6', padX: 18, padY: 9, radius: 6 }, maxWords: 6,
  }),
];

export const DEFAULT_CAPTION_PRESET = 'punch';

export function captionPreset(id: string): CaptionStyle {
  return clone((CAPTION_PRESETS.find((p) => p.id === id) ?? CAPTION_PRESETS[0]!).style);
}

export const CAPTION_ANIMATIONS: { id: CaptionAnimation; name: string }[] = [
  { id: 'none', name: 'Static' },
  { id: 'highlight', name: 'Colour the spoken word' },
  { id: 'pop', name: 'Pop the spoken word' },
  { id: 'box', name: 'Box follows the voice' },
  { id: 'reveal', name: 'Reveal as spoken' },
  { id: 'single', name: 'One word at a time' },
];

const ENDS_SENTENCE = /[.!?…]["”’)]*$/;
const ENDS_CLAUSE = /[,;:–—]["”’)]*$/;
/** Leaving one of these hanging at the end of a caption makes it read badly. */
const WEAK_ENDING = new Set(['a', 'an', 'the', 'to', 'of', 'in', 'on', 'at', 'for', 'and', 'or', 'but', 'is', 'my', 'your', 'our', 'i', "i'm", 'with', 'that']);

export interface CaptionPage {
  words: TranscriptWord[];
  start: number;
  end: number;
}

/**
 * Groups spoken words into caption phrases the way an editor would: never across a sentence end or a real pause,
 * avoiding a dangling "the" or "to", and holding each phrase until the next begins when the gap is short.
 */
export function pageWords(words: TranscriptWord[], opts: { maxWords: number; maxChars?: number; pause?: number; hold?: number }): CaptionPage[] {
  const { maxWords, maxChars = 34, pause = 0.45, hold = 0.35 } = opts;
  const pages: CaptionPage[] = [];
  let current: TranscriptWord[] = [];
  const flush = () => {
    if (!current.length) return;
    pages.push({ words: current, start: current[0]!.start, end: current[current.length - 1]!.end });
    current = [];
  };
  for (const word of words) {
    if (!word.text.trim()) continue;
    const previous = current[current.length - 1];
    if (previous) {
      const chars = current.reduce((n, w) => n + w.text.length + 1, 0) + word.text.length;
      const full = current.length >= maxWords || chars > maxChars;
      const broke = ENDS_SENTENCE.test(previous.text) || word.start - previous.end > pause || (ENDS_CLAUSE.test(previous.text) && current.length >= Math.max(2, maxWords - 1));
      if (full && !broke && current.length > 2 && WEAK_ENDING.has(previous.text.toLowerCase())) {
        const carried = current.pop()!;
        flush();
        current.push(carried);
      } else if (full || broke) {
        flush();
      }
    }
    current.push(word);
  }
  flush();
  pages.forEach((page, i) => {
    const next = pages[i + 1];
    const limit = page.end + hold;
    page.end = next ? Math.min(limit, next.start) : limit;
    if (next && next.start - page.end < 0.12) page.end = next.start;
  });
  return pages;
}

/** Text for a word as displayed: captions with sentence punctuation look cluttered, but ? and ! carry meaning. */
export function displayWord(text: string, uppercase: boolean): string {
  const cleaned = text.trim().replace(/[.,;:]+(["”’)]*)$/, '$1');
  return uppercase ? cleaned.toUpperCase() : cleaned;
}

export function wordsText(words: Pick<CaptionWord, 'text'>[]): string {
  return words.map((w) => w.text.trim()).join(' ');
}

/** Spreads edited text over the old timing, so retyping a caption does not lose its sync. */
export function retimeWords(oldWords: CaptionWord[], text: string): CaptionWord[] {
  const next = text.split(/\s+/).filter(Boolean);
  if (!next.length) return [];
  if (next.length === oldWords.length) return next.map((t, i) => ({ ...oldWords[i]!, text: t }));
  const start = oldWords[0]?.start ?? 0;
  const end = oldWords[oldWords.length - 1]?.end ?? next.length * 0.3;
  const weights = next.map((t) => t.length + 2);
  const total = weights.reduce((a, b) => a + b, 0);
  let at = start;
  return next.map((t, i) => {
    const length = ((end - start) * weights[i]!) / total;
    const word = { text: t, start: at, end: at + length };
    at += length;
    return word;
  });
}

const FILLERS = new Set(['um', 'uh', 'uhm', 'umm', 'erm', 'er', 'ah', 'hmm', 'mm', 'mhm', 'uh-huh']);

/** Only sounds that are never real words. "Like", "so" and "you know" are left alone: cutting them blindly breaks sentences. */
export function isFiller(text: string): boolean {
  return FILLERS.has(text.toLowerCase().replace(/[^a-z-]/g, ''));
}
