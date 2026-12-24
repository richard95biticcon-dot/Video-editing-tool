/**
 * The cut on paper: from lines somebody marked in the scripts of the recordings to the stretches of footage that get used, and which other
 * footage goes over them.
 */
import { isFiller } from './captions';
import type { Transcripts } from './commands/define';
import { gistOf } from './gist';
import { GLIMPSE } from './glimpses';
import { essence, judgeTakes, restartsIn, TO_THE_CREW, type Take, type TakeWord } from './takes';
import { correctedWords, sentences, wordFinder, type Range } from './transcripts';
import type { Asset, PaperLine, Project, TranscriptWord } from './types';
import { readLines, type SaidLine } from './wording';

type Spoken = Pick<Project, 'fixes' | 'brand' | 'people' | 'voices'>;

/** A recording's script, line by line. */
export const linesIn = (project: Spoken, assetId: string, words: TranscriptWord[]): Take[] => sentences(correctedWords(project, assetId, words)).map((line) => ({ ...line, assetId }));

export interface Piece {
  assetId: string;
  /** Seconds in the file. */
  start: number;
  end: number;
  /** Ids of the lines it carries. */
  lines: string[];
}

export interface Trim {
  /** Pauses longer than this are cut, seconds. Null keeps every pause. */
  maxPause: number | null;
  /** Leaves out "um" and the first go of a phrase that was started twice. */
  stumbles: boolean;
}

/** Breath left before and after a cut. A word fades out more slowly than it begins. */
const BEFORE = 0.08;
const AFTER = 0.14;

/** What is used of each line, in order. Lines that follow each other in the recording stay in one piece, so that nothing is cut for nothing. */
export function piecesOf(project: Spoken, transcripts: Transcripts, lines: readonly PaperLine[], { maxPause, stumbles }: Trim): Piece[] {
  const scripts = new Map<string, { script: TakeWord[]; find: ReturnType<typeof wordFinder<TakeWord>> }>();
  const scriptOf = (assetId: string) => {
    const known = scripts.get(assetId);
    if (known) return known;
    const script: TakeWord[] = correctedWords(project, assetId, transcripts[assetId]?.words ?? []);
    const fresh = { script, find: wordFinder(script) };
    scripts.set(assetId, fresh);
    return fresh;
  };
  const out: (Piece & { last: number })[] = [];
  for (const line of lines) {
    if (line.out !== undefined) continue;
    const { script, find } = scriptOf(line.assetId);
    const words = find(line);
    if (!words.length) {
      out.push({ assetId: line.assetId, start: line.start, end: line.end, lines: [line.id], last: -2 });
      continue;
    }
    const base = script.indexOf(words[0]!);
    const restarts = stumbles ? restartsIn(words) : [];
    words.forEach((word, i) => {
      if (stumbles && (isFiller(word.text) || restarts.some((r) => i >= r.from && i <= r.to))) return;
      const at = base + i;
      const [before, after] = [script[at - 1], script[at + 1]];
      const previous = out[out.length - 1];
      const start = Math.max(before?.end ?? 0, word.start - BEFORE);
      const end = Math.max(word.end, Math.min(after?.start ?? Infinity, word.end + AFTER));
      if (previous?.assetId === line.assetId && previous.last === at - 1 && word.start - before!.end <= (maxPause ?? Infinity)) {
        Object.assign(previous, { end, last: at });
        if (!previous.lines.includes(line.id)) previous.lines.push(line.id);
      } else out.push({ assetId: line.assetId, start: Math.min(start, word.start), end, lines: [line.id], last: at });
    });
  }
  return out.map(({ last: _, ...piece }) => piece);
}

/** What is heard of each line. A piece without a cut in it can carry several lines. */
export function heardLines(pieces: readonly Piece[], lines: readonly PaperLine[]): { id: string; assetId: string; start: number; end: number }[] {
  const begins = new Map(lines.map((l) => [l.id, l.start]));
  return pieces.flatMap(({ assetId, start, end, lines: ids }) => ids.map((id, i) => ({ id, assetId, start: i ? begins.get(id)! : start, end: i < ids.length - 1 ? begins.get(ids[i + 1]!)! : end })));
}

export const NO_ROOM = 'No room for it';
export const ASIDE = 'A greeting or an advert';

/** The list with only as many lines in use as there is time for. The others stay on it with the reason. `said`: the lines as they were said, in the same order. */
export function fitted(project: Spoken & Pick<Project, 'kind'>, transcripts: Transcripts, lines: readonly PaperLine[], said: readonly SaidLine[], seconds: number, trim: Trim): PaperLine[] {
  const takes = new Map<string, number>();
  for (const { id, start, end } of heardLines(piecesOf(project, transcripts, lines, trim), lines)) takes.set(id, (takes.get(id) ?? 0) + end - start);
  const choices = lines.flatMap((line, i) => (line.out === undefined ? [{ ...said[i]!, id: line.id, assetId: line.assetId, takes: takes.get(line.id) ?? 0 }] : []));
  const keep = gistOf(choices, seconds, project.kind);
  const marks = readLines(choices);
  const out = new Map(choices.flatMap(({ id }, i) => (keep[i] ? [] : [[id, marks[i]!.chores ? ASIDE : NO_ROOM]])));
  return lines.map((line) => (out.has(line.id) ? { ...line, out: out.get(line.id)! } : line));
}

/** A line as it lies on the new timeline, in seconds. */
export interface Placed {
  start: number;
  end: number;
  words: Pick<TranscriptWord, 'text'>[];
  /** Media somebody chose for it. */
  over?: string;
}

export interface Cutaway {
  assetId: string;
  at: number;
  seconds: number;
}

/** The first seconds belong to the face that says them, and so does the last word. */
const OPENING = 2.5;
const ENDING = 1.5;
/** Seconds of the speaker between two cutaways, so that it stays clear who is talking. */
const BETWEEN = 3;
const LONGEST = 4;
const SHORTEST = 1.4;

/** Words that say nothing about what a file shows. */
const EMPTY = new Set(['the', 'and', 'for', 'with', 'from', 'this', 'that', 'are', 'our', 'you', 'your', 'has', 'have', 'its', 'into', 'over', 'clip', 'video', 'footage', 'broll', 'roll', 'shot', 'take', 'final', 'edit', 'export', 'copy', 'new', 'img', 'mov', 'dsc', 'vid', 'cam', 'camera', 'someone', 'somebody', 'person', 'show', 'showing', 'not']);
const telling = (words: Pick<TranscriptWord, 'text'>[]): Set<string> => new Set(essence(words).filter((w) => w.length > 2 && !EMPTY.has(w) && !/^\d+$/.test(w)).map((w) => w.replace(/s$/, '')));
const wordsAbout = (asset: Asset): Set<string> => telling([asset.name.replace(/\.[^.]+$/, ''), ...asset.tags, asset.description ?? ''].join(' ').split(/[\s_\-./]+/).map((text) => ({ text })));

/**
 * Where other footage goes: over the lines it was chosen for, then wherever there is no picture at all (`dark`: a voice that was recorded without
 * one), over lines that mention what it shows, and what is left over the longest stretches of one and the same picture.
 */
export function cutaways(lines: readonly Placed[], media: readonly Asset[], total: number, dark: readonly Range[] = []): Cutaway[] {
  const out: Cutaway[] = [];
  // A little less than all of a video, because a clip that asks for a frame too many ends a frame too early.
  const longest = (asset: Asset, wanted: number): number => (asset.kind === 'image' ? wanted : Math.min(wanted, Math.max(0.2, asset.duration - 0.1)));
  const free = (at: number, end: number, space: number): boolean => out.every((c) => c.at + c.seconds + space <= at || c.at >= end + space);
  const add = (asset: Asset, at: number, wanted: number): void => { out.push({ assetId: asset.id, at, seconds: longest(asset, wanted) }); };
  const byId = new Map(media.map((a) => [a.id, a]));

  lines.forEach((line, i) => {
    const asset = line.over ? byId.get(line.over) : undefined;
    // Up to the next line, so that the speaker does not flash up in the breath between two.
    const next = i + 1 < lines.length ? lines[i + 1]!.start : total;
    if (asset) add(asset, line.start, (next - line.end < 0.6 ? Math.max(next, line.end) : line.end) - line.start);
  });
  const about = new Map(media.map((a) => [a.id, wordsAbout(a)]));
  const mentions = (line: Placed, asset: Asset): number => [...telling(line.words)].filter((w) => about.get(asset.id)!.has(w)).length;
  const rest = media.filter((a) => !lines.some((l) => l.over === a.id));
  const shown = new Set<string>();
  // Taking turns, and the same file again when there are not enough: anything is better than black.
  const queue = rest.length ? [...rest] : [...media];
  for (const { start, end } of dark) {
    for (let at = start; queue.length && at < end - 0.02; ) {
      const taken = out.find((c) => c.at <= at + 0.02 && c.at + c.seconds > at + 0.02);
      if (taken) { at = taken.at + taken.seconds; continue; }
      const room = Math.min(end, ...out.filter((c) => c.at > at).map((c) => c.at)) - at;
      const line = lines.findLast((l) => l.start <= at + 0.02);
      const asset = queue.find((a) => line && !shown.has(a.id) && mentions(line, a)) ?? queue[0]!;
      queue.push(...queue.splice(queue.indexOf(asset), 1));
      shown.add(asset.id);
      const most = longest(asset, room < LONGEST + SHORTEST ? room : LONGEST);
      // What is left must be long enough to be looked at.
      const seconds = room > most && room - most < SHORTEST ? Math.min(most, Math.max(SHORTEST, room - SHORTEST)) : most;
      add(asset, at, seconds);
      at += seconds;
    }
  }

  /** The room for a cutaway that begins with this line. */
  const roomAt = (line: Placed): number => Math.min(LONGEST, total - ENDING - line.start);
  const fits = (line: Placed, asset: Asset): boolean => {
    const seconds = longest(asset, roomAt(line));
    return line.start >= OPENING && seconds >= SHORTEST && free(line.start, line.start + seconds, BETWEEN);
  };
  const left: Asset[] = [];
  for (const asset of rest.filter((a) => !shown.has(a.id))) {
    const scored = lines.map((line) => ({ line, score: mentions(line, asset) })).filter(({ line, score }) => score > 0 && fits(line, asset));
    const best = scored.sort((a, b) => b.score - a.score)[0]?.line;
    if (best) add(asset, best.start, Math.min(roomAt(best), Math.max(2, best.end - best.start)));
    else left.push(asset);
  }
  for (const asset of left) {
    // The line nearest the middle of the longest stretch without a change of picture.
    const covered = [...out].sort((a, b) => a.at - b.at);
    const edges = [0, ...covered.flatMap((c) => [c.at, c.at + c.seconds]), total];
    const stretches = Array.from({ length: edges.length / 2 }, (_, i) => ({ start: edges[i * 2]!, end: edges[i * 2 + 1]! })).sort((a, b) => b.end - b.start - (a.end - a.start));
    const line = stretches.filter((s) => s.end - s.start >= BETWEEN * 2 + 1).flatMap((s) => lines.filter((l) => l.start >= s.start && l.start < s.end && fits(l, asset)).sort((a, b) => Math.abs(a.start - (s.start + s.end) / 2) - Math.abs(b.start - (s.start + s.end) / 2)))[0];
    if (line) add(asset, line.start, Math.min(roomAt(line), Math.max(2.5, Math.min(LONGEST, line.end - line.start))));
  }
  return out.sort((a, b) => a.at - b.at);
}

/**
 * Puts both ends of what lies over the talk on the cut beside them. A line begins with its first word, which is heard a breath after the cut, and in
 * that breath the speaker would only flash up. `cuts`: the seconds with which another picture begins.
 */
export function onCuts(over: readonly Cutaway[], cuts: readonly number[], media: readonly Asset[]): Cutaway[] {
  const onCut = (at: number): number => {
    const cut = cuts.reduce((best, c) => (Math.abs(c - at) < Math.abs(best - at) ? c : best), Infinity);
    return Math.abs(cut - at) < GLIMPSE ? cut : at;
  };
  const longest = new Map(media.map((a) => [a.id, a.kind === 'image' ? Infinity : a.duration - 0.1]));
  const out: Cutaway[] = [];
  over.forEach((one, i) => {
    const [last, was] = [out[i - 1], over[i - 1]];
    // Two that follow each other stay together, also when the first one is too short to reach the cut.
    const at = last && was && one.at - was.at - was.seconds < 0.02 ? last.at + last.seconds : onCut(one.at);
    const end = Math.min(onCut(one.at + one.seconds), at + Math.max(one.seconds, longest.get(one.assetId) ?? 0));
    out.push(end - at < GLIMPSE ? one : { ...one, at, seconds: end - at });
  });
  return out;
}

/** Where in a file to begin: past the moment in which somebody presses the button and lowers the camera. */
export const goodStart = (asset: Asset, seconds: number): number => (asset.kind === 'image' ? 0 : Math.max(0, Math.min(asset.duration - seconds, asset.duration * 0.15)));

/** A silence up to this long goes together with the words next to it. A longer one is something happening on screen. */
const BREATH = 2;
/** Left in front of the next word, so that its first sound is whole. */
const LEAD = 0.06;

/** The time that goes with words cut out of the timeline. `clips` says where each clip lies, so that no silent remains of an emptied one stay behind. */
export function cutOf(words: readonly { clipId?: string; start: number; end: number }[], { from, to }: { from: number; to: number }, clips: ReadonlyMap<string, Range>): Range {
  const first = words[from]!;
  const last = words[to]!;
  const before = words[from - 1];
  const after = words[to + 1];
  const said = words.slice(from, to + 1).reduce((end, w) => Math.max(end, w.end), 0);
  const head = before?.clipId === first.clipId ? Math.max(before!.end, first.start - LEAD) : Math.max(clips.get(first.clipId!)?.start ?? first.start, before?.end ?? 0);
  const tail = after && after.clipId === last.clipId ? after.start - LEAD : Math.min(clips.get(last.clipId!)?.end ?? said, after?.start ?? Infinity);
  return {
    start: head < first.start && first.start - head <= BREATH ? head : first.start,
    end: tail > said && tail - said <= BREATH ? tail : said,
  };
}

export const STUMBLE = 'Said twice in a row';

/** Lines on the timeline that were said again, only begun or doubled: positions of their first and last word, with the reason. */
export function repeatsIn<W extends Take['words'][number] & { assetId: string }>(words: readonly W[]): { from: number; to: number; why: string }[] {
  let at = 0;
  const takes = sentences([...words]).map((line): Take & { from: number } => {
    const from = at;
    at += line.words.length;
    return { ...line, assetId: line.words[0]!.assetId, from };
  });
  const judged = judgeTakes(takes);
  // A filler alone is not a repeat; there is another edit for those.
  const goes = judged.map((line) => line.out !== undefined && line.instead !== undefined);
  // "Sorry, once more" goes with the take it is about. Anywhere else it may be part of a conversation.
  const crew = (i: number, beside: number) => { if (judged[i]!.out === TO_THE_CREW && goes[beside]) goes[i] = true; };
  judged.forEach((_, i) => crew(i, i - 1));
  judged.forEach((_, i) => crew(judged.length - 1 - i, judged.length - i));
  return judged.flatMap((line, i) => {
    const { from } = takes[i]!;
    if (goes[i]) return [{ from, to: from + line.words.length - 1, why: line.out! }];
    return line.out === undefined ? restartsIn(line.words).map((r) => ({ from: from + r.from, to: from + r.to, why: STUMBLE })) : [];
  });
}
