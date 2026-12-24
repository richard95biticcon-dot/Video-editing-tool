import { clipEnd, type Clip } from '@cutroom/core';

/** Titles as they are read: from top to bottom when they are seen together, or else one after the other. */
export function inReadingOrder(titles: Clip[]): Clip[] {
  const together = Math.max(...titles.map((c) => c.start)) < Math.min(...titles.map(clipEnd));
  return [...titles].sort((a, b) => (together ? a.transform.y - b.transform.y : a.start - b.start));
}

/** Wraps words in asterisks, which colours them, or takes the marks off again. With nothing selected it means the word at the caret. */
export function toggleAccent(text: string, from: number, to: number): { text: string; from: number; to: number } {
  if (from === to) {
    while (from > 0 && /\S/.test(text[from - 1]!)) from--;
    while (to < text.length && /\S/.test(text[to]!)) to++;
  }
  // A mark only counts when it touches its words.
  while (from < to && /\s/.test(text[from]!)) from++;
  while (to > from && /\s/.test(text[to - 1]!)) to--;
  if (from === to) return { text, from, to };
  const swap = (start: number, end: number, middle: string) => ({ text: text.slice(0, start) + middle + text.slice(end), from: start, to: start + middle.length });
  const words = text.slice(from, to);
  if (text[from - 1] === '*' && text[to] === '*') return swap(from - 1, to + 1, words);
  if (/^\*[^*]+\*$/.test(words)) return swap(from, to, words.slice(1, -1));
  return swap(from, to, `*${words.replace(/\*/g, '')}*`);
}
