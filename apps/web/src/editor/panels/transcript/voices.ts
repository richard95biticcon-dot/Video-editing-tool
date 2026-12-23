/** The people heard in a script: what they are called, their colour, and how much they say. */
import { freeColor, personNamed, type Project, type Range } from '@cutroom/core';
import type { Span, SpokenWord } from './text';

export interface Voice {
  name: string;
  /** Their own, or the one they get as soon as somebody names them. */
  color: string;
  /** The line under the name on their label. */
  about: string;
  seconds: number;
  /** Recordings they are heard in. */
  files: string[];
}

/** In the order in which they first speak. */
export function voicesIn(project: Pick<Project, 'people'>, words: readonly SpokenWord[]): Voice[] {
  const people = Object.values(project.people ?? {});
  const out = new Map<string, Voice>();
  for (const { speaker, start, end, assetId } of words) {
    if (!speaker) continue;
    let voice = out.get(speaker);
    if (!voice) {
      const person = personNamed(project, speaker);
      voice = { name: speaker, color: person?.color ?? freeColor([...people, ...out.values()]), about: person?.about ?? '', seconds: 0, files: [] };
      out.set(speaker, voice);
    }
    voice.seconds += end - start;
    if (!voice.files.includes(assetId)) voice.files.push(assetId);
  }
  return [...out.values()];
}

/** Seconds that are enough to know a voice by. */
const SAMPLE = 6;

/** Where somebody is heard for the longest time without a break, in the words of one recording. */
export function sampleOf(words: readonly SpokenWord[], name: string): Range | null {
  let best: Range | null = null;
  let now: Range | null = null;
  for (const { speaker, start, end } of words) {
    now = speaker !== name ? null : now && start - now.end < 1 ? { start: now.start, end } : { start, end };
    if (now && (!best || now.end - now.start > best.end - best.start)) best = now;
  }
  return best && { start: best.start, end: Math.min(best.end, best.start + SAMPLE) };
}

/** Recordings in which nobody has a name or a number, as when a single person talks. */
export function namelessIn(words: readonly SpokenWord[]): string[] {
  const named = new Set(words.filter((w) => w.speaker).map((w) => w.assetId));
  return [...new Set(words.map((w) => w.assetId))].filter((id) => !named.has(id));
}

/** Words on show as stretches of word numbers, the way edits name them. */
export function refsOf(words: readonly SpokenWord[], { from, to }: Span): { assetId: string; from: number; to: number }[] {
  const out: { assetId: string; from: number; to: number }[] = [];
  for (const { assetId, index } of words.slice(from, to + 1)) {
    const last = out[out.length - 1];
    if (last?.assetId === assetId && index === last.to + 1) last.to = index;
    else out.push({ assetId, from: index, to: index });
  }
  return out;
}
