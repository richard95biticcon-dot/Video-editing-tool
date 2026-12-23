/**
 * Subtitles for a file beside the video. Captions in the picture come a few words at a time and keep up with the voice. Whoever switches subtitles
 * on in a player wants whole lines that stay for long enough to be read, so the same words are laid out again, the way subtitlers do it.
 */
import { coveredWords, shownWords } from './bleep';
import { ENDS_CLAUSE, ENDS_SENTENCE, untangled, UNSPACED, WEAK_ENDING } from './captions';
import type { Transcripts } from './commands/define';
import type { Cue } from './subtitles';
import { exactFps } from './time';
import { clipEnd, sequenceDuration, sourceSpan } from './timeline';
import { audibleClips, timelineWords, type Range } from './transcripts';
import type { Clip, Project, Sequence } from './types';

/** Letters in a line. There are two lines at the most. */
const LINE = 42;
/** Seconds that a subtitle stays, at the least and at the most. */
const [SHORTEST, LONGEST] = [1, 6];
/** Letters a second that most people can follow. */
const PACE = 17;
/** Seconds from the last word to the end of its subtitle, between two subtitles so that the change is seen, and the shortest time without any that does not flicker. */
const [HOLD, GAP, STILL] = [0.3, 0.08, 0.5];
/** Seconds. Words that begin this much before others are over are said at the same time. */
const AT_ONCE = 0.15;

interface Said {
  text: string;
  start: number;
  end: number;
  speaker?: string | undefined;
}

/** Words that begin something, so a line may end before them. Short words that belong to the next one must not end a line in any language. */
const OPENS = new Set(['and', 'but', 'or', 'so', 'because', 'that', 'which', 'who', 'when', 'where', 'while', 'if', 'than', 'as', 'with', 'for', 'from', 'to', 'in', 'on', 'at', 'by', 'of', 'about', 'into', 'until', 'after', 'before', 'without', 'like']);
const CLINGS = new Set([...WEAK_ENDING, 'as', 'by', 'from', 'than', 'if', 'so', 'because', 'his', 'her', 'their', 'its', 'we', 'you', 'he', 'she', 'they', 'it', 'this', 'these', 'very', 'no', 'not', 'who', 'which', 'when', 'where', 'was', 'were', 'are', 'be', 'have', 'has', 'had', 'can', 'will', 'would', 'into', 'about']);
const bare = (text: string): string => text.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');

/** Scripts without spaces, with the signs between their words. Those of East Asia are twice as wide as other letters. */
const TIGHT = new RegExp(`${UNSPACED.source}|[\u3000-\u303f\uff00-\uffef]`);
const WIDE = /[\u3000-\u30ff\u3400-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]/g;
const widthOf = (text: string): number => text.length + (text.match(WIDE)?.length ?? 0);
const written = (words: readonly Said[]): string => words.reduce((line, { text }) => {
  const next = text.trim();
  return line + (line && next && !(TIGHT.test(line.at(-1)!) && TIGHT.test(next[0]!)) ? ' ' : '') + next;
}, '');

/** What it costs to break between two words: nothing where a sentence is over, much where a phrase is torn apart. */
function tear(before: Said, after: Said): number {
  const silence = after.start - before.end;
  if (ENDS_SENTENCE.test(before.text) || before.speaker !== after.speaker) return 0;
  if (ENDS_CLAUSE.test(before.text) || silence > 0.6) return 0.6;
  const last = bare(before.text);
  return (silence > 0.25 ? 1 : OPENS.has(bare(after.text)) ? 1.4 : 3) + (CLINGS.has(last) ? 2.5 : last.length < 4 ? 0.8 : 0);
}

/** The words in one line or two, or null when they do not fit. Two people get a line each. */
function set(words: readonly Said[]): string | null {
  const turn = words.findIndex((w, i) => i > 0 && w.speaker !== words[i - 1]!.speaker);
  if (turn > 0) {
    const lines = [words.slice(0, turn), words.slice(turn)].map((part) => `- ${written(part)}`);
    return words.slice(turn).every((w) => w.speaker === words[turn]!.speaker) && lines.every((l) => widthOf(l) <= LINE) ? lines.join('\n') : null;
  }
  const whole = written(words);
  if (widthOf(whole) <= LINE || words.length === 1) return whole;
  let best: { lines: string[]; price: number } | null = null;
  for (let at = 1; at < words.length; at++) {
    const lines = [written(words.slice(0, at)), written(words.slice(at))];
    const [first, second] = lines.map(widthOf) as [number, number];
    if (first > LINE || second > LINE) continue;
    // Two lines of about one length are read at a glance, and the lower one may be the longer one.
    const price = tear(words[at - 1]!, words[at]!) + (Math.abs(first - second) / LINE) * 2 + (first > second ? 0.2 : 0);
    if (!best || price < best.price) best = { lines, price };
  }
  return best && best.lines.join('\n');
}

/** What speaks against these words as one subtitle that has `room` seconds until the next one. */
function priceOf(words: readonly Said[], text: string, room: number): number {
  const shown = Math.min(room - GAP, LONGEST);
  const hurried = Math.max(0, widthOf(text) / Math.max(shown, 0.1) - PACE);
  return words.reduce((sum, word, i) => {
    const before = words[i - 1];
    if (!before) return sum;
    const silence = word.start - before.end;
    return sum + (silence > 0.8 ? silence * 2 : 0) + (before.speaker !== word.speaker ? 1.5 : ENDS_SENTENCE.test(before.text) ? 0.4 : 0);
  }, 1 + (shown < SHORTEST ? 3 + (SHORTEST - shown) * 8 : 0) + hurried * 0.15);
}

/** When something else may be shown: where the next words begin, or once these are over when both are said at once. */
const roomUntil = (over: number, next: number): number => (over - next > AT_ONCE ? over : next);

/** Puts words together to subtitles so that as few phrases as possible are torn apart. */
function divide(words: readonly Said[], until: number): Said[][] {
  const [best, from] = [[0], [0]];
  for (let to = 1; to <= words.length; to++) {
    best[to] = Infinity;
    const next = words[to];
    const over = words[to - 1]!.end;
    for (let first = to - 1; first >= 0; first--) {
      const these = words.slice(first, to);
      const text = set(these);
      // More words would not fit either.
      if (text === null || (these.length > 1 && over - these[0]!.start > LONGEST)) break;
      const price = best[first]! + priceOf(these, text, roomUntil(over, next?.start ?? until) - these[0]!.start) + (next ? tear(words[to - 1]!, next) : 0);
      if (price < best[to]!) [best[to], from[to]] = [price, first];
    }
  }
  const out: Said[][] = [];
  for (let to = words.length; to > 0; to = from[to]!) out.unshift(words.slice(from[to]!, to));
  return out;
}

/** Whole lines out of spoken words. `until` is the second in which everything is over. */
export function subtitleLines(words: readonly Said[], until = Infinity): Cue[] {
  const pages = divide(words.filter((w) => w.text.trim()), until);
  let free = 0;
  const cues = pages.map((page, i): Cue => {
    const [text, speaker, over] = [set(page)!, page[0]!.speaker, page.at(-1)!.end];
    const next = pages[i + 1]?.[0]!.start;
    // One that comes too quickly after another waits for a moment.
    const start = Math.max(free, page[0]!.start);
    const wanted = Math.min(start + LONGEST, Math.max(over + HOLD, start + SHORTEST, start + widthOf(text) / PACE));
    const limit = next === undefined ? until : Math.max(roomUntil(over, next) - GAP, start + SHORTEST);
    const end = limit - wanted < STILL && limit - start <= LONGEST ? limit : Math.min(wanted, limit);
    free = end + GAP;
    return { start, end, text, ...(speaker && page.every((w) => w.speaker === speaker) ? { speaker } : {}) };
  });
  // When everything is over too soon for the last ones, they come earlier, and those before them make room.
  cues.reduceRight((limit, cue) => {
    cue.end = Math.min(cue.end, limit);
    cue.start = Math.max(0, Math.min(cue.start, cue.end - SHORTEST));
    return cue.start - GAP;
  }, until);
  return cues;
}

// ---------------------------------------------------------------------------------------------------------------------

/** Letters from which on captions are lines already. */
const LINES = 24;

/** Captions that came out of a file, or that somebody wrote as lines, stay divided as they are. Pages of a few words that follow a voice do not. */
function areLines(clips: readonly Clip[]): boolean {
  if (clips.some((c) => c.caption!.words.some((w) => w.ref))) return false;
  const lengths = clips.map((c) => widthOf(written(c.caption!.words))).sort((a, b) => a - b);
  return lengths[lengths.length >> 1]! >= LINES;
}

const captionsOn = (seq: Sequence): Clip[][] => seq.tracks.map((t) => t.clips.filter((c) => c.caption && c.enabled)).filter((clips) => clips.length);

/** Everything that is said on a timeline as subtitles, also when no captions lie on it. The words of its captions count more than what was heard, because somebody may have changed them. `within` is a part of it, whose first second is 0 then. */
export function subtitleCues(project: Pick<Project, 'assets' | 'fixes' | 'brand' | 'people' | 'voices' | 'bleep'>, seq: Sequence, transcripts: Transcripts, within?: Range): Cue[] {
  const rate = exactFps(seq.fps);
  const { start: from, end: to } = within ?? { start: 0, end: sequenceDuration(seq) / rate };
  const inside = <W extends Range>(all: readonly W[]): W[] => all.flatMap((w) => ((w.start + w.end) / 2 > from && (w.start + w.end) / 2 < to ? [{ ...w, start: Math.max(0, w.start - from), end: Math.min(to, w.end) - from }] : []));
  const tracks = captionsOn(seq);
  if (!tracks.length) {
    const heard = timelineWords(project, seq, transcripts);
    const hidden = new Set(coveredWords(heard, transcripts, project.bleep));
    return subtitleLines(untangled(inside(shownWords(heard.map((w, i) => ({ ...w, bleep: hidden.has(i) })), project.bleep))), to - from);
  }
  const wordsOf = ({ start, caption }: Clip): Said[] => shownWords(caption!.words, project.bleep).map((w) => ({ text: w.text, start: start / rate + w.start, end: start / rate + w.end, speaker: caption!.speaker }));
  return tracks.flatMap((clips) => {
    if (!areLines(clips)) return subtitleLines(inside(clips.flatMap(wordsOf)), to - from);
    return clips.flatMap((clip) => {
      const [line] = inside([{ start: clip.start / rate, end: clipEnd(clip) / rate }]);
      const text = line && set(wordsOf(clip));
      return text ? [{ ...line, text }] : line ? subtitleLines(inside(wordsOf(clip)), line.end) : [];
    });
  }).sort((a, b) => a.start - b.start);
}

/** Whether there is anything to write: captions, or words of somebody who can be heard. */
export const hasSubtitles = (project: Pick<Project, 'assets'>, seq: Sequence, transcripts: Transcripts): boolean =>
  captionsOn(seq).length > 0 || audibleClips(project, seq).some(({ clip, asset }) => {
    const [from, to] = [clip.sourceIn, clip.sourceIn + sourceSpan(clip, seq.fps)];
    return transcripts[asset.id]?.words.some((w) => (w.start + w.end) / 2 >= from && (w.start + w.end) / 2 < to);
  });
