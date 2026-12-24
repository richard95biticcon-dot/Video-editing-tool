/**
 * In which videos of a project something is said: in the episode, in the clips that were cut from it, in every version of an ad. Somebody who takes
 * back a sentence takes it back in all of them.
 */
import type { Transcripts } from './commands/define';
import { holdsBack } from './closed';
import { common, essence } from './takes';
import { exactFps } from './time';
import { audibleClips, clipReader, type TimelineWord } from './transcripts';
import type { Project, Sequence, Track } from './types';

/** Words of a recording by their numbers in its transcript, the last one included. */
export interface Said {
  assetId: string;
  from: number;
  to: number;
}

export interface SaidOn {
  seq: Sequence;
  /** These, or the same line out of another recording or another take. */
  words: Said[];
  /** The name of the track on account of which they cannot be cut out there. */
  held?: string;
}

/** Shorter lines, such as "Yes, I do.", are said more than once and mean something else each time. */
const LEAST = 5;
/** This part of the words has to be the same: a transcriber hears the sound of a camera a little differently than that of a microphone. */
const ALIKE = 0.8;

/** Where a line is said in a row of words, as the positions of its first and its last one. */
function placesOf(line: readonly string[], words: readonly { text: string; at: number }[]): { from: number; to: number }[] {
  const found: { from: number; to: number }[] = [];
  for (let i = 0; i < words.length; i++) {
    if (words[i]!.text !== line[0] && words[i]!.text !== line[1]) continue;
    const there = words.slice(i, i + line.length + 2);
    if (common(line, there.map((w) => w.text)) < line.length * ALIKE) continue;
    const end = there.findLastIndex((w) => w.text === line.at(-1) || w.text === line.at(-2));
    const last = end < 0 ? Math.min(line.length, there.length) - 1 : end;
    found.push({ from: words[i]!.at, to: there[last]!.at });
    i += last;
  }
  return found;
}

/** Numbers that follow each other as one stretch. */
function stretches(assetId: string, numbers: ReadonlySet<number>): Said[] {
  const out: Said[] = [];
  for (const n of [...numbers].sort((a, b) => a - b)) {
    if (out.at(-1)?.to === n - 1) out.at(-1)!.to = n;
    else out.push({ assetId, from: n, to: n });
  }
  return out;
}

/** The timelines on which these words can be heard. */
export function saidOn(project: Project, said: readonly Said[], transcripts: Transcripts, canEdit = (track: Track): boolean => !track.locked): SaidOn[] {
  const line = said.length === 1 ? essence((transcripts[said[0]!.assetId]?.words ?? []).slice(said[0]!.from, said[0]!.to + 1)) : [];
  // One for each frame rate, because a long transcript takes a moment to be looked through.
  const readers = new Map<number, ReturnType<typeof clipReader>>();
  return Object.values(project.sequences).flatMap((seq) => {
    if (seq.scene) return [];
    if (!readers.has(seq.fps)) readers.set(seq.fps, clipReader(project, seq.fps, transcripts));
    const read = readers.get(seq.fps)!;
    const words = audibleClips(project, seq).flatMap(({ clip }) => read(clip)).sort((a, b) => a.start - b.start);
    const found = new Map<string, Set<number>>();
    let first = Infinity;
    const add = ({ assetId, index, start }: TimelineWord) => {
      found.set(assetId, (found.get(assetId) ?? new Set()).add(index));
      first = Math.min(first, start);
    };
    for (const word of words) if (said.some((s) => s.assetId === word.assetId && word.index >= s.from && word.index <= s.to)) add(word);
    if (line.length >= LEAST) for (const { from, to } of placesOf(line, words.flatMap((w, at) => essence([w]).map((text) => ({ text, at }))))) words.slice(from, to + 1).forEach(add);
    if (!found.size) return [];
    const held = holdsBack(project, seq, Math.floor(first * exactFps(seq.fps)), transcripts, canEdit);
    return [{ seq, words: [...found].flatMap(([assetId, numbers]) => stretches(assetId, numbers)), ...(held && { held: held.name }) }];
  });
}
