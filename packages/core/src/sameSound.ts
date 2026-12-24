/**
 * A version with a better picture or a clean voice says the same as before. What was decided about its words is kept file by file: which are
 * corrected, which are covered, and who says them. So all of it goes along when a clip gets another version of its recording.
 */
import { saysTheSame, stepBack } from './alternates';
import { isBleeped } from './bleep';
import type { Transcripts } from './commands/define';
import { giveTurn } from './speakers';
import { exactFps } from './time';
import { allClips, clipEnd } from './timeline';
import { wordsOfPart, withPause, type Range } from './transcripts';
import type { Asset, BleepedWord, CaptionWord, Clip, Project, Sequence } from './types';

interface Heard {
  /** The recording whose words a file has. */
  recording: Asset;
  /** The parts that were taken out of it on the way there, one after the other. */
  parts: { from: number; duration: number }[];
}

function heardIn(assets: Project['assets'], file: Asset): Heard {
  const parts: Heard['parts'] = [];
  const seen = new Set<string>();
  let recording = file;
  while (!seen.has(recording.id)) {
    seen.add(recording.id);
    const step = saysTheSame(recording) ? stepBack(recording) : null;
    const before = step && assets[step.id];
    if (!before) break;
    parts.unshift({ from: step.from, duration: recording.duration });
    recording = before;
  }
  return { recording, parts };
}

const beginning = ({ parts }: Heard): number => parts.reduce((sum, { from }) => sum + from, 0);

/** The words of a file with the numbers they have in the recording. */
const wordsFrom = ({ recording, parts }: Heard, transcripts: Transcripts): number[] =>
  parts.reduce((words, { from, duration }) => wordsOfPart(words, from, duration), (transcripts[recording.id]?.words ?? []).map((word, number) => ({ ...word, number }))).map((w) => w.number);

type Decided = Pick<Project, 'assets' | 'fixes' | 'voices' | 'bleep' | 'pauses'>;

/**
 * Whatever was decided about the words of `before` counts for `take` as well. What was decided about `take` itself stays. Null when they do not
 * say the same. What comes back finds a word that a caption shows ("asset id:word number") in the other file.
 */
export function carryWords(project: Decided, transcripts: Transcripts, before: Asset, take: Asset): ((ref: string) => string | undefined) | null {
  if (before.id === take.id) return null;
  const [was, is] = [heardIn(project.assets, before), heardIn(project.assets, take)];
  if (was.recording.id !== is.recording.id) return null;
  const by = beginning(was) - beginning(is);
  const place = ({ start, end }: Range): Range | null => {
    const at = { start: Math.max(0, start + by), end: Math.min(take.duration, end + by) };
    return at.end > at.start ? at : null;
  };
  const { bleep, voices, fixes, pauses } = project;
  for (const word of bleep?.words.filter((w) => w.assetId === before.id) ?? []) {
    const at = place(word);
    if (at && !isBleeped(bleep!.words, take.id, at)) bleep!.words.push({ ...word, ...at, assetId: take.id });
  }
  for (const turn of voices?.[before.id] ?? []) {
    const at = place(turn);
    if (at) voices![take.id] = giveTurn(voices![take.id] ?? [], at, turn.person);
  }
  for (const second of pauses?.[before.id] ?? []) {
    const at = second + by;
    if (at > 0 && at < take.duration) pauses![take.id] = withPause(pauses![take.id] ?? [], at);
  }
  const said = wordsFrom(is, transcripts);
  // Somebody had this file listened to again, so its words are counted differently.
  if (transcripts[take.id] && transcripts[take.id]!.words.length !== said.length) return () => undefined;
  const numbers = new Map(said.map((number, i) => [number, `${take.id}:${i}`]));
  const refs = new Map<string, string>();
  wordsFrom(was, transcripts).forEach((number, i) => { const to = numbers.get(number); if (to) refs.set(`${before.id}:${i}`, to); });
  for (const [from, to] of refs) if (fixes[from] !== undefined) fixes[to] = fixes[from];
  return (ref) => refs.get(ref);
}

/** The words in captions that are said while a clip is there. */
export const wordsOver = (seq: Sequence, clip: Clip, fps: number): CaptionWord[] => allClips(seq).flatMap(({ clip: page }) => (page.caption?.words ?? []).filter(({ start, end }) => {
  const at = page.start + ((start + end) / 2) * exactFps(fps);
  return at >= clip.start && at < clipEnd(clip);
}));

/** Covered words, each one once, however many versions of the recording there are. */
export function bleepedOnce({ assets, bleep }: Pick<Project, 'assets' | 'bleep'>): BleepedWord[] {
  const known = new Map<string, number[]>();
  return (bleep?.words ?? []).filter((word) => {
    const file = assets[word.assetId];
    const heard = file && heardIn(assets, file);
    const at = word.start + (heard ? beginning(heard) : 0);
    const id = heard?.recording.id ?? word.assetId;
    const others = known.get(id) ?? [];
    known.set(id, [...others, at]);
    return !others.some((other) => Math.abs(other - at) < 0.02);
  });
}
