import { shownWords } from './bleep';
import { wordsText } from './captions';
import { exactFps } from './time';
import { clipEnd } from './timeline';
import type { Bleep, Sequence } from './types';

export interface Cue {
  start: number;
  end: number;
  text: string;
  /** Who says it, where a transcript knows. */
  speaker?: string;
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

const seconds = (stamp: string): number => stamp.trim().replace(',', '.').split(':').map(Number).reduce((total, part) => total * 60 + part, 0);

const SIGNS: Readonly<Record<string, string>> = { amp: '&', lt: '<', gt: '>', nbsp: ' ' };
/** A line without its styling. */
const bare = (line: string): string => line.replace(/<[^>]+>|\{\\[^}]+\}/g, '').replace(/&(amp|lt|gt|nbsp);/g, (_, sign: string) => SIGNS[sign]!).replace(/\s+/g, ' ').trim();

/** The stretches of an .srt or .vtt file with their lines as they stand there. Tolerates missing numbers and short times. */
function stretchesOf(text: string): { start: number; end: number; lines: string[] }[] {
  return text.replace(/\r\n?/g, '\n').split(/\n{2,}/).flatMap((block) => {
    const lines = block.split('\n');
    const at = lines.findIndex((l) => l.includes('-->'));
    if (at < 0) return [];
    const [from, to] = lines[at]!.split('-->');
    const [start, end] = [seconds(from!), seconds(to!.trim().split(/\s/)[0]!)];
    return Number.isFinite(start) && end > start ? [{ start, end, lines: lines.slice(at + 1) }] : [];
  });
}

/** Reads .srt and .vtt as lines to show. */
export function parseSubtitles(text: string): Cue[] {
  return stretchesOf(text).flatMap(({ start, end, lines }) => {
    const said = bare(lines.join(' '));
    return said ? [{ start, end, text: said }] : [];
  });
}

/** "Maya Okafor: ", "SPEAKER 2: ", also after a dash or two arrows, which stand where somebody else begins. */
const CALLED = /^(?:[-–—]|>>)?\s*(\p{Lu}[\p{L}\p{M}\p{N}.'’&-]*(?: [\p{L}\p{M}\p{N}.'’&()-]+){0,3}):\s+(?=\S)/u;
const TURN = /^(?:[-–—]|>>)\s+/;

/** The names a file puts in front of its lines. Others say "Remember: never hurry", so a name has to come back, or nearly every line has one. */
function speakersOf(stretches: string[][]): Set<string> {
  const uses = new Map<string, number>();
  for (const line of stretches.flat()) {
    const name = CALLED.exec(line)?.[1];
    if (name) uses.set(name, (uses.get(name) ?? 0) + 1);
  }
  const first = stretches.map(([line = '']) => CALLED.exec(line)?.[1]);
  const each = first.filter(Boolean).length > stretches.length / 2;
  const names = new Set([...uses].filter(([, times]) => each || times > 1).map(([name]) => name));
  // Somebody has to say the first line. Without a name there, the others are not names either.
  return first.slice(0, 3).some((name) => name && names.has(name)) ? names : new Set();
}

interface Piece {
  text: string;
  speaker: string | undefined;
  /** Where the file has a time inside the line. */
  at: number | undefined;
}

/** Pieces without a time of their own share what lies between those that have one, by their length. */
function timed(pieces: Piece[], start: number, end: number): Cue[] {
  const out: Cue[] = [];
  for (let from = 0, to = 1; from < pieces.length; from = to++) {
    while (to < pieces.length && pieces[to]!.at === undefined) to++;
    const run = pieces.slice(from, to);
    const begin = Math.max(out.at(-1)?.end ?? start, Math.min(end, pieces[from]!.at ?? start));
    const room = Math.max(begin, Math.min(end, pieces[to]?.at ?? end)) - begin;
    const whole = run.reduce((sum, p) => sum + p.text.length, 0);
    let before = 0;
    for (const { text, speaker } of run) {
      const now = begin + (room * before) / whole;
      before += text.length;
      out.push({ start: now, end: begin + (room * before) / whole, text, ...(speaker ? { speaker } : {}) });
    }
  }
  return out.filter((cue) => cue.end > cue.start);
}

/**
 * Reads .srt and .vtt as what was said in a recording: names in front of the lines and voices of .vtt files become the speakers, words with a time
 * of their own keep it, and no line runs into the next one.
 */
export function parseTranscript(text: string): Cue[] {
  const stretches = stretchesOf(text).sort((a, b) => a.start - b.start);
  const names = speakersOf(stretches.map(({ lines }) => lines.map(bare).filter(Boolean)));
  // Captions with a time for every word roll up the screen: each line is written again with the next one.
  const rolls = /<\d+:[\d:.]+>/.test(text);
  let speaker: string | undefined;
  let shown: string[] = [];
  return stretches.flatMap(({ start, end, lines }, i) => {
    const pieces: Piece[] = [];
    const again = shown;
    shown = lines.map(bare);
    let at: number | undefined;
    for (const line of lines) {
      if (rolls && again.includes(bare(line))) continue;
      // Only times and voices are kept, so that a word in two styles stays one word.
      let rest = line.replace(/<(?!\d|v[ .])[^>]*>/g, '').trim();
      const called = CALLED.exec(rest);
      if (called && names.has(called[1]!)) [speaker, rest] = [called[1], rest.slice(called[0].length)];
      else rest = rest.replace(TURN, '');
      for (const part of rest.split(/(<[^>]*>)/)) {
        const [, time, voice] = /^<(?:(\d[\d:.]*)|v(?:\.[^\s>]*)?\s+([^>]+))>$/.exec(part) ?? [];
        if (time) at = seconds(time);
        if (voice) speaker = bare(voice);
        const said = bare(part);
        if (!said) continue;
        const last = pieces.at(-1);
        if (last && at === undefined && last.speaker === speaker) last.text += ` ${said}`;
        else pieces.push({ text: said, speaker, at });
        at = undefined;
      }
    }
    const next = stretches[i + 1]?.start ?? end;
    return timed(pieces, start, next > start ? Math.min(end, next) : end);
  });
}
