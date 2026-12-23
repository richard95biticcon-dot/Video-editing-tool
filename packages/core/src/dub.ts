/**
 * A video in another language: the lines somebody says in it, how much time another voice has for each of them, how long a text takes to say,
 * and which line a translation belongs to that was written elsewhere.
 */
import { cardTemplate } from './cards';
import type { Transcripts } from './commands/define';
import { visibleTracks } from './evaluate';
import { textsOn } from './readyScenes';
import { exactFps } from './time';
import { clipEnd, sequenceDuration } from './timeline';
import { sentences, timelineWords, type Sentence, type TimelineWord } from './transcripts';
import type { Clip, Project, Sequence, SpokenLine } from './types';

/** A line somebody says. All times are seconds on the timeline. */
export interface DubLine {
  /** The clip and the word it begins with, which tells it from the others for as long as the cut stays the same. */
  id: string;
  text: string;
  speaker?: string;
  at: number;
  until: number;
  /** When another voice has to be done with it, so that it does not run into the next line or far on into a silence. */
  latest: number;
  /** The clips it is heard in. */
  clipIds: string[];
}

/** Left free before the next line begins. */
const BREATH = 0.12;
/** How far a line may go on behind the end of the original when nobody speaks there: this many seconds, or half of its own length. */
const RUN_ON = 1;
/** Up to this speed a voice still sounds natural, beyond it hurried. */
export const BRISK = 1.15;
/** Faster than this nobody can follow. */
const MOST = 1.4;
/** Lines shorter than this many seconds are said, and fit, better together with what the same person says right beside them. */
const BRIEF = 1.2;
const BESIDE = 0.5;
const LONGEST = 12;

const latestFor = (at: number, until: number, next: number, end: number): number =>
  Math.max(until, Math.min(next - BREATH, end, until + Math.max(RUN_ON, (until - at) / 2)));

function withoutScraps(lines: readonly Sentence<TimelineWord>[]): Sentence<TimelineWord>[] {
  const out: Sentence<TimelineWord>[] = [];
  for (const line of lines) {
    const last = out.at(-1);
    const brief = last && Math.min(last.end - last.start, line.end - line.start) < BRIEF;
    if (!brief || last.speaker !== line.speaker || line.start - last.end > BESIDE || line.end - last.start > LONGEST) out.push(line);
    else out[out.length - 1] = { ...last, text: `${last.text} ${line.text}`, end: line.end, words: [...last.words, ...line.words] };
  }
  return out;
}

/** The latest translation there is of a timeline into this language. */
export const translationOf = ({ sequences }: Pick<Project, 'sequences'>, sequenceId: string, language: string): Sequence | undefined =>
  Object.values(sequences).filter((seq) => seq.madeFrom === sequenceId && seq.language === language && sequences[sequenceId]?.language !== language).toSorted((a, b) => b.createdAt - a.createdAt)[0];

/** Everything somebody says on a timeline, line by line, in the order it begins. */
export function linesToDub(project: Pick<Project, 'assets' | 'fixes' | 'brand' | 'people' | 'voices'>, seq: Sequence, transcripts: Transcripts): DubLine[] {
  const trackOf = new Map(seq.tracks.flatMap((track) => track.clips.map((clip) => [clip.id, track.id])));
  const voices = new Map<string, TimelineWord[]>();
  // Two people with a microphone each can speak at once. Track by track, their words are not shuffled into each other.
  for (const word of timelineWords(project, seq, transcripts)) {
    const track = trackOf.get(word.clipId)!;
    voices.set(track, [...(voices.get(track) ?? []), word]);
  }
  const lines = [...voices.values()].flatMap((words) => withoutScraps(sentences(words))).sort((a, b) => a.start - b.start);
  const end = sequenceDuration(seq) / exactFps(seq.fps);
  return lines.map(({ text, start, end: until, words, speaker }, i) => ({
    id: `${words[0]!.clipId}:${words[0]!.index}`, text, at: start, until, latest: latestFor(start, until, lines[i + 1]?.start ?? Infinity, end),
    clipIds: [...new Set(words.map((w) => w.clipId))], ...(speaker ? { speaker } : {}),
  }));
}

/** The clips of a translated timeline that say its lines, in the order they are heard, with the seconds each may take where it is now. */
export function spokenLines(seq: Sequence): { clip: Clip; line: SpokenLine; room: number }[] {
  const rate = exactFps(seq.fps);
  const end = sequenceDuration(seq) / rate;
  const clips = seq.tracks.flatMap((track) => track.clips.filter((clip) => clip.line)).sort((a, b) => a.start - b.start);
  return clips.map((clip, i) => {
    const at = clip.start / rate;
    return { clip, line: clip.line!, room: latestFor(at, at + clip.line!.seconds, (clips[i + 1]?.start ?? Infinity) / rate, end) - at };
  });
}

/** How fast a recording has to play to fit. It is never slowed down: what is left over is a pause, as people make them. */
export const paceFor = (seconds: number, room: number): number => Math.min(MOST, Math.max(1, seconds / Math.max(0.1, room)));

// ---------------------------------------------------------------------------------------------------------------------
// Length

/** Letters a voice says in a second. */
const PACE = 15;
/** A sign that is read out as a whole word or syllable takes as long as several letters. */
const WORDY = /[\p{N}%$€£&]/u;
const SYLLABIC = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
const PER_SYLLABLE = 3;

/** About how long it takes to say this, in any language. Counting words would not do for Japanese or Thai, which have no spaces. */
export const secondsToSay = (text: string): number => [...text.trim()].reduce((sum, sign) => sum + (WORDY.test(sign) ? 4 : SYLLABIC.test(sign) ? PER_SYLLABLE : 1), 0) / PACE;

/** How many letters of a language can be said in this time without hurry. */
export const lettersFor = (seconds: number, language: string): number => Math.max(4, Math.floor((seconds * PACE * BRISK) / (/^(zh|ja|ko)\b/.test(language) ? PER_SYLLABLE : 1)));

const names = new Intl.DisplayNames(['en'], { type: 'language' });

/** "German" for "de". Empty when nobody knows the language, as with subtitles from a file. */
export const languageName = (code: string): string => {
  if (!code || code === 'und') return '';
  try {
    return names.of(code) ?? code;
  } catch {
    return code;
  }
};

// ---------------------------------------------------------------------------------------------------------------------
// What is written

/** Something that is written on the screen, with every place it stands in: a title, a field of a card, or a text on a scene by its key. */
export interface Written {
  text: string;
  places: { clipId: string; field?: string }[];
}

export function writtenOn(seq: Sequence, project?: Pick<Project, 'sequences'>): Written[] {
  const found = new Map<string, Written>();
  const add = (text: unknown, place: Written['places'][number]) => {
    if (typeof text !== 'string' || !/\p{L}/u.test(text)) return;
    const known = found.get(text) ?? { text, places: [] };
    known.places.push(place);
    found.set(text, known);
  };
  const clips = visibleTracks(seq).flatMap((track) => track.clips.filter((clip) => clip.enabled)).sort((a, b) => a.start - b.start || clipEnd(a) - clipEnd(b));
  for (const clip of clips) {
    const { id: clipId, text, card } = clip;
    if (text) add(text.text, { clipId });
    for (const field of (card && cardTemplate(card.template)?.fields) ?? []) if (field.type === 'text') add(card!.fields[field.key], { clipId, field: field.key });
    for (const { key, text: words } of project ? textsOn(project, clip) : []) add(words, { clipId, field: key });
  }
  return [...found.values()];
}

// ---------------------------------------------------------------------------------------------------------------------
// A translation from elsewhere

/** "12. ", "[12] ", "12) ", "12 - ", or a number in the first column of a table. "1.000 people", "3 reasons" and "4 - 5 minutes" begin with a number of their own. */
const NUMBERED = /^[^\p{L}\p{N}]{0,3}(\d{1,4})(?:[^\p{L}\p{N}\s]{1,3}\s+|\s[-–—:]\s+(?!\d)|\t\s*)(\S.*)$/u;

/**
 * Which line each row of a pasted translation belongs to, from 1: by the numbers in front, or one after the other when there are as many rows as
 * lines. Null when neither can be told.
 */
export function readTranslation(pasted: string, count: number): Map<number, string> | null {
  const rows = pasted.split(/\r?\n/).map((row) => row.trim()).filter(Boolean);
  const numbered = new Map<number, string>();
  let last = 0;
  let own = 0;
  for (const row of rows) {
    const [, number, text] = NUMBERED.exec(row) ?? [];
    if (text && Number(number) > last && Number(number) <= count) {
      numbered.set((last = Number(number)), text);
      own++;
    } else if (last) numbered.set(last, `${numbered.get(last)} ${row}`);
  }
  if (own && (own === rows.length || (rows.length !== count && own * 2 >= count))) return numbered;
  return rows.length === count ? new Map(rows.map((row, i) => [i + 1, Number(NUMBERED.exec(row)?.[1]) === i + 1 ? NUMBERED.exec(row)![2]! : row])) : null;
}
