import { shownWords } from './bleep';
import { wordsText } from './captions';
import { exactFps } from './time';
import { clipEnd } from './timeline';
import type { Bleep, Sequence } from './types';

export interface Cue {
  start: number;
  end: number;
  text: string;
}

/** Captions as lines with times. With the project's bleep they are written the way they are shown. */
export function captionCues(seq: Sequence, bleep?: Bleep): Cue[] {
  const rate = exactFps(seq.fps);
  return seq.tracks
    .filter((t) => t.role === 'captions' || t.clips.some((c) => c.caption))
    .flatMap((t) => t.clips.filter((c) => c.caption && c.enabled).map((c) => ({ start: c.start / rate, end: clipEnd(c) / rate, text: wordsText(shownWords(c.caption!.words, bleep)) })))
    .sort((a, b) => a.start - b.start);
}

function stamp(seconds: number, separator: string): string {
  const ms = Math.round(seconds * 1000);
  const p = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)}${separator}${p(ms % 1000, 3)}`;
}

export const toSrt = (cues: Cue[]): string => cues.map((c, i) => `${i + 1}\n${stamp(c.start, ',')} --> ${stamp(c.end, ',')}\n${c.text}\n`).join('\n');
export const toVtt = (cues: Cue[]): string => `WEBVTT\n\n${cues.map((c) => `${stamp(c.start, '.')} --> ${stamp(c.end, '.')}\n${c.text}\n`).join('\n')}`;

/** Reads .srt and .vtt. Tolerates missing numbers, short times and styling tags. */
export function parseSubtitles(text: string): Cue[] {
  const time = (s: string) => {
    const parts = s.trim().replace(',', '.').split(':').map(Number);
    return parts.reduce((total, p) => total * 60 + p, 0);
  };
  return text
    .replace(/\r/g, '')
    .split(/\n{2,}/)
    .flatMap((block) => {
      const lines = block.split('\n');
      const at = lines.findIndex((l) => l.includes('-->'));
      if (at < 0) return [];
      const [from, to] = lines[at]!.split('-->');
      const start = time(from!);
      const end = time(to!.trim().split(/\s/)[0]!);
      const body = lines.slice(at + 1).join(' ').replace(/<[^>]+>|\{\\[^}]+\}/g, '').replace(/\s+/g, ' ').trim();
      return body && Number.isFinite(start) && end > start ? [{ start, end, text: body }] : [];
    });
}
