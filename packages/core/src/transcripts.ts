/** Maps what was said in the source files onto the timeline, which is what makes text-based editing possible. */
import { isDraft } from 'immer';
import { isFiller } from './captions';
import type { Transcripts } from './commands/define';
import { whoSpeaks } from './speakers';
import { speaksIn } from './sounds';
import { exactFps } from './time';
import { clipEnd, goesOnWith, heardTracks, positionOfSourceTime, sourceSpan } from './timeline';
import type { Asset, Clip, Project, Sequence, Spelling, Track, Transcript, TranscriptWord } from './types';
import { countWords } from './unspaced';
import { firstAbove } from './util';

export interface TimelineWord extends TranscriptWord {
  /** `start` and `end` are timeline seconds here. */
  clipId: string;
  assetId: string;
  /** Position in the asset's transcript. */
  index: number;
}

export interface Range {
  start: number;
  end: number;
}

/** The words that are said in a part of a recording, in the seconds of that part. */
export const wordsOfPart = <W extends TranscriptWord>(words: readonly W[], from: number, duration: number): W[] =>
  words.flatMap((w) => (w.end > from && w.start < from + duration ? [{ ...w, start: Math.max(0, w.start - from), end: Math.min(duration, w.end - from) }] : []));

const EDGE = /^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu;
const bare = (text: string): string => text.normalize('NFKC').toLowerCase().replace(EDGE, '');

/** What stands before the first and behind the last letter or digit. */
const signsOf = (text: string): [string, string] => [/^[^\p{L}\p{N}]*/u.exec(text)![0], /[^\p{L}\p{N}]*$/u.exec(text)![0]];

/** What is to be written, without the signs around it that stood around the heard words as well. Those belong to the sentence. */
function withoutSigns(write: string, heard: string): string {
  const [[lead, tail], [was, end]] = [signsOf(write), signsOf(heard)];
  return write.slice(lead === was ? lead.length : 0, write.length - (tail === end ? tail.length : 0));
}

/** Writes misheard names the right way. A name heard as several words becomes one entry that lasts as long as all of them. Words that are `settled` stay. */
export function respell<W extends TranscriptWord>(words: W[], spellings: Spelling[], settled: (word: W) => boolean = () => false): W[] {
  const rules = spellings
    .map((s) => ({ heard: s.heard.split(/\s+/).map(bare).filter(Boolean), write: withoutSigns(s.write.trim(), s.heard.trim()) }))
    .filter((r) => r.heard.length && r.write)
    .sort((a, b) => b.heard.length - a.heard.length);
  if (!rules.length) return words;
  const out: W[] = [];
  for (let i = 0; i < words.length; ) {
    const rule = rules.find((r) => r.heard.every((part, k) => words[i + k] && bare(words[i + k]!.text) === part && !settled(words[i + k]!)));
    if (!rule) { out.push(words[i++]!); continue; }
    const first = words[i]!;
    const last = words[i + rule.heard.length - 1]!;
    // Punctuation belongs to the sentence, not the name. What that brings itself, such as the sign of a price, is not written twice.
    const [[lead], [, tail], [own, end]] = [signsOf(first.text.trim()), signsOf(last.text.trim()), signsOf(rule.write)];
    const { confidence: _, ...rest } = first;
    out.push({ ...(rest as W), text: `${lead.endsWith(own) ? lead.slice(0, lead.length - own.length) : lead}${rule.write}${tail.startsWith(end) ? tail.slice(end.length) : tail}`, end: last.end });
    i += rule.heard.length;
  }
  return out;
}

/** Whether a place needs a correction of its own to read like this. One that reads as it was heard does where a rule for all places would write it in another way. */
export const needsFix = (heard: string | undefined, text: string, spellings: Spelling[]): boolean => heard?.trim() !== text || respell([{ text, start: 0, end: 1 }], spellings)[0]!.text !== text;

const alike = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

/** The rules when `heard` is written in another way from now on. Where a rule had written it like that, that rule is meant, and taking it back leaves none. */
export function withSpelling(rules: readonly Spelling[], heard: string, write: string): Spelling[] {
  const back = (r: Spelling): boolean => alike(r.write, heard) && !alike(r.write, r.heard) && alike(r.heard, write);
  const rest = rules.filter((r) => !back(r) && !alike(r.heard, heard)).map((r) => (alike(r.write, heard) ? { ...r, write } : r));
  return rules.some(back) ? rest : [...rest, { heard, write }];
}

/**
 * An asset's transcript with this project's corrections and the names of its speakers. `index` stays the position in the original. For a part of a
 * transcript, `first` is the position of its first word.
 */
export function correctedWords(project: Pick<Project, 'fixes' | 'brand' | 'people' | 'voices'>, assetId: string, words: TranscriptWord[], first = 0): (TranscriptWord & { index: number })[] {
  const out: (TranscriptWord & { index: number })[] = [];
  words.forEach((word, i) => {
    const index = first + i;
    const fix = project.fixes[`${assetId}:${index}`];
    const previous = out[out.length - 1];
    if (fix === '' && previous) { out[out.length - 1] = { ...previous, end: Math.max(previous.end, word.end) }; return; }
    if (fix) {
      const { confidence: _, ...rest } = word;
      out.push({ ...rest, text: fix, index });
    } else if (fix === undefined) out.push({ ...word, index });
  });
  const who = whoSpeaks(project, assetId);
  // What somebody wrote for this one place counts more than how a word is written everywhere.
  return respell(who ? out.map((word) => ({ ...word, speaker: who(word)?.name ?? word.speaker })) : out, project.brand.spellings, ({ index }) => !!project.fixes[`${assetId}:${index}`]);
}

/** A laugh that comes this soon after a line belongs to it, in seconds, and this much of a long one does. */
const [SOON, MUCH] = [1.5, 3];

/** Where a stretch that ends on a line really ends: after the laugh that line gets. */
export function withReaction(end: number, reactions: readonly Range[] = []): number {
  const laugh = reactions.find((r) => r.end > end && r.start < end + SOON);
  return laugh ? Math.min(laugh.end, Math.max(laugh.start, end) + MUCH) : end;
}

/** Further than this from the edge of a sentence, in seconds, a time is meant as it is. */
const SHIFT = 4;

/** Moves a rough start and end to where sentences begin and finish, with the laugh after the last one, so nothing opens or stops in the middle of a thought. */
export function snapToSentences(words: readonly TranscriptWord[], start: number, end: number, reactions: readonly Range[] = []): Range {
  const all = sentences([...words]);
  const near = (value: number, edges: number[]): number => {
    const best = edges.reduce((a, b) => (Math.abs(b - value) < Math.abs(a - value) ? b : a), Infinity);
    return Math.abs(best - value) <= SHIFT ? best : value;
  };
  const from = near(start, all.map((s) => s.start));
  const to = near(end, all.map((s) => withReaction(s.end, reactions)).filter((e) => e > from + 0.5));
  return to > from ? { start: from, end: to } : { start, end };
}

/** What is said from a second on to the end of that sentence. `read` gets the few words it takes, because a drag asks many times a second. */
export function lineOf(words: readonly TranscriptWord[], at: number, read: (some: TranscriptWord[], first: number) => TranscriptWord[] = (some) => some): string {
  const first = words.findIndex((w) => (w.start + w.end) / 2 >= at);
  // No sentence is longer than this.
  return first < 0 ? '' : sentences(read(words.slice(first, first + 60), first))[0]?.text ?? '';
}

/** The same for a recording, as corrected in the project. */
export const lineFrom = (project: Pick<Project, 'fixes' | 'brand' | 'people' | 'voices'>, { assetId, words }: Pick<Transcript, 'assetId' | 'words'>, at: number): string =>
  lineOf(words, at, (some, first) => correctedWords(project, assetId, some, first));

const MUSICAL: ReadonlySet<string> = new Set(['music', 'sfx']);

/** Clips whose sound a viewer actually hears as speech: not muted, not music, not faded out of existence. */
export function audibleClips(project: Pick<Project, 'assets'>, seq: Sequence, trackIds?: string[]): { clip: Clip; track: Track; asset: Asset }[] {
  const tracks = trackIds ? seq.tracks.filter((t) => trackIds.includes(t.id)) : heardTracks(seq, project.assets).filter((t) => !t.role || !MUSICAL.has(t.role));
  return tracks.flatMap((track) => {
    return track.clips.flatMap((clip) => {
      const asset = clip.assetId ? project.assets[clip.assetId] : undefined;
      if (!asset?.hasAudio || !clip.enabled || clip.audio.muted || clip.audio.volume <= Math.max(-40, clip.audio.under ?? -40) || clip.speed === 0 || clip.reversed) return [];
      return [{ clip, track, asset }];
    });
  });
}

/**
 * Finds the words that belong to a stretch of a recording: those whose middle lies in it, so a cut through a word never shows it twice. They are
 * sorted into seconds first, because a long recording has thousands of words and a cut has hundreds of clips.
 */
export function wordFinder<W extends TranscriptWord>(words: readonly W[]): (stretch: Range) => W[] {
  const seconds = new Map<number, { word: W; middle: number; at: number }[]>();
  words.forEach((word, at) => {
    const middle = (word.start + word.end) / 2;
    const entry = { word, middle, at };
    const second = seconds.get(Math.floor(middle));
    if (second) second.push(entry);
    else seconds.set(Math.floor(middle), [entry]);
  });
  return ({ start, end }) => {
    const found: { word: W; at: number }[] = [];
    for (let second = Math.floor(start); second < end; second++) found.push(...(seconds.get(second) ?? []).filter(({ middle }) => middle >= start && middle < end));
    return found.sort((a, b) => a.at - b.at).map(({ word }) => word);
  };
}

type Read = (stretch: Range) => (TranscriptWord & { index: number })[];
/** Transcripts as corrected, ready to be looked into, and what they were corrected by. Sixty videos can be cut from an hour of talk. */
const prepared = new WeakMap<readonly TranscriptWord[], { by: readonly unknown[]; find: Read }>();

function readerOf(project: Pick<Project, 'fixes' | 'brand' | 'people' | 'voices'>, assetId: string, words: TranscriptWord[]): Read {
  const by = [assetId, project.fixes, project.brand.spellings, project.people, project.voices];
  const known = prepared.get(words);
  if (known && by.every((part, i) => part === known.by[i])) return known.find;
  const find = wordFinder(correctedWords(project, assetId, words));
  // In the middle of an edit they can still change without looking like others.
  if (by.every((part) => !isDraft(part) && Object.isFrozen(part))) prepared.set(words, { by, find });
  return find;
}

/** Reads what one clip after the other says, in timeline seconds. A transcript is prepared once, however many clips show parts of it. */
export function clipReader(project: Pick<Project, 'fixes' | 'brand' | 'people' | 'voices'>, fps: Sequence['fps'], transcripts: Transcripts): (clip: Clip) => TimelineWord[] {
  const rate = exactFps(fps);
  const finders = new Map<string, Read>();
  return (clip) => {
    const { assetId } = clip;
    const heard = assetId ? transcripts[assetId]?.words : undefined;
    if (!assetId || !heard) return [];
    let find = finders.get(assetId);
    if (!find) finders.set(assetId, (find = readerOf(project, assetId, heard)));
    return find({ start: clip.sourceIn, end: clip.sourceIn + sourceSpan(clip, fps) }).map((word) => ({
      ...word, clipId: clip.id, assetId,
      start: positionOfSourceTime(clip, word.start, fps) / rate,
      end: positionOfSourceTime(clip, word.end, fps) / rate,
    }));
  };
}

/** Seconds that may lie between the same word on two recordings of one talk: they are lined up to a tenth, and nobody writes down the times more exactly. */
const APART = 0.4;
/** Of what two recordings have at the same moments, so much is the same word when both heard the same people, and from so many words on it can be told. */
const [SHARED, TELLING] = [0.5, 3];

/**
 * Two recordings of one talk that are both heard, such as a camera and a recorder, or two microphones in one room, say every word twice. It is taken from
 * the one that caught the most, and from the other what only that one has. Two people who talk at once say different words, and keep all of them.
 */
function saidOnce(words: TimelineWord[], beside: ReadonlySet<string>): TimelineWord[] {
  const files = new Map<string, TimelineWord[]>();
  for (const word of words) {
    const said = files.get(word.assetId);
    if (said) said.push(word);
    else files.set(word.assetId, [word]);
  }
  if (files.size < 2) return words;
  // A recorder is nearer to whoever speaks than a camera, so it wins where both caught about as much.
  const worth = (said: TimelineWord[]): number => said.length * (beside.has(said[0]!.clipId) ? 1.2 : 1);
  const [first, ...others] = [...files.values()].sort((a, b) => worth(b) - worth(a));
  return others.reduce((kept, said) => {
    const starts = kept.map((w) => w.start);
    const near = said.map(({ start }) => kept.slice(firstAbove(starts, start - APART), firstAbove(starts, start + APART)));
    const met = near.filter((n) => n.length).length;
    const same = said.filter((word, i) => near[i]!.length && near[i]!.some((n) => bare(n.text) === bare(word.text))).length;
    return [...kept, ...(met >= TELLING && same >= met * SHARED ? said.filter((_, i) => !near[i]!.length) : said)].sort((a, b) => a.start - b.start);
  }, first!);
}

/** Every spoken word on the sequence in timeline seconds, in the order it is heard. */
export function timelineWords(project: Pick<Project, 'assets' | 'fixes' | 'brand' | 'people' | 'voices'>, seq: Sequence, transcripts: Transcripts, trackIds?: string[]): TimelineWord[] {
  const read = clipReader(project, seq.fps, transcripts);
  const heard = audibleClips(project, seq, trackIds);
  const words = heard.flatMap(({ clip }) => read(clip)).sort((a, b) => a.start - b.start);
  return saidOnce(words, new Set(heard.flatMap(({ clip, track }) => (track.kind === 'audio' ? clip.id : []))));
}

export function mergeRanges(ranges: Range[], gap = 0): Range[] {
  const out: Range[] = [];
  for (const r of [...ranges].sort((a, b) => a.start - b.start)) {
    const last = out[out.length - 1];
    if (last && r.start <= last.end + gap) last.end = Math.max(last.end, r.end);
    else if (r.end > r.start) out.push({ ...r });
  }
  return out;
}

/** What is left of these stretches without the others. In order they are gone through once: an hour of talk has thousands of words. */
export function subtractRanges(from: Range[], remove: Range[]): Range[] {
  const [left, holes]: Range[][] = [[], mergeRanges(remove)];
  let first = 0;
  for (const { start, end } of mergeRanges(from)) {
    while (first < holes!.length && holes![first]!.end <= start) first++;
    let at = start;
    for (let i = first; i < holes!.length && holes![i]!.start < end; i++) {
      const hole = holes![i]!;
      if (hole.start > at) left!.push({ start: at, end: hole.start });
      at = Math.max(at, hole.end);
    }
    if (at < end) left!.push({ start: at, end });
  }
  return left!;
}

/** Seconds of the source during which someone is speaking. Uses the transcript when there is one, else the measured silence. */
export function speechInSource(asset: Asset, transcripts: Transcripts): Range[] | null {
  const words = transcripts[asset.id]?.words;
  if (words?.length) return mergeRanges(words.map((w) => ({ start: w.start, end: w.end })), 0.05);
  if (speaksIn(asset) === false) return [];
  if (asset.silences) return subtractRanges([{ start: 0, end: asset.duration }], asset.silences.map(([start, end]) => ({ start, end })));
  return null;
}

/** Whether a file was listened to, and nobody says a word in it, however loud it is. */
export const isWordless = (asset: Pick<Asset, 'id'>, transcripts: Transcripts): boolean => transcripts[asset.id]?.words.length === 0;

/** The parts of these stretches of a file that a clip plays, in timeline seconds. */
function onTimeline(clip: Clip, stretches: readonly Range[], fps: number): Range[] {
  const [from, to, rate] = [clip.sourceIn, clip.sourceIn + sourceSpan(clip, fps), exactFps(fps)];
  return stretches.filter((s) => s.end > from && s.start < to).map((s) => ({ start: positionOfSourceTime(clip, s.start, fps) / rate, end: positionOfSourceTime(clip, s.end, fps) / rate }));
}

/**
 * What is heard of every clip in which somebody speaks, in timeline seconds: the speech, and what is loud besides it, such as a laugh. A quiet
 * piece of sound that was only cut off from the talk, together with the picture, is a part of it.
 */
export function clipsHeard(project: Pick<Project, 'assets'>, seq: Sequence, transcripts: Transcripts): { clip: Clip; speech: Range[]; loud: Range[] }[] {
  const speeches = new Map<string, Range[] | null>();
  const talks: { clip: Clip; speech: Range[]; loud: Range[] }[][] = [];
  for (const { clip, track, asset } of audibleClips(project, seq)) {
    if (!speeches.has(asset.id)) speeches.set(asset.id, speechInSource(asset, transcripts));
    const heard = { clip, speech: onTimeline(clip, speeches.get(asset.id) ?? [], seq.fps), loud: onTimeline(clip, transcripts[asset.id]?.reactions ?? [], seq.fps) };
    const before = talks.at(-1);
    // The sound of a recorder goes on wherever another camera comes.
    if (before && track.kind === 'audio' && goesOnWith(before.at(-1)!.clip, clip, seq.fps)) before.push(heard);
    else talks.push([heard]);
  }
  return talks.filter((talk) => talk.some(({ speech }) => speech.length)).flat();
}

/** Less than this of a laugh is only the rest of one that was cut. */
const REST = 0.2;

/** What is heard on the timeline besides the words, such as a laugh, in its seconds. */
export function timelineReactions(project: Pick<Project, 'assets'>, seq: Sequence, transcripts: Transcripts, clipIds?: readonly string[]): (Range & { assetId: string })[] {
  return audibleClips(project, seq).filter(({ clip }) => !clipIds || clipIds.includes(clip.id))
    .flatMap(({ clip, asset }) => onTimeline(clip, transcripts[asset.id]?.reactions ?? [], seq.fps).filter((r) => r.end - r.start > REST).map((r) => ({ ...r, assetId: asset.id })))
    .sort((a, b) => a.start - b.start);
}

/** Seconds that stay before and after a laugh, which needs a moment to come and to go. */
const BREATH = 0.5;

/** A pause on the timeline, less the breath that stays when it is shortened. */
export interface SpokenPause extends Range {
  /** Somebody said so. Nothing shortens it by itself. */
  meant: boolean;
}

/** Adds a second to those that lie in pauses that are meant. In order, each one once. */
export const withPause = (seconds: readonly number[], at: number): number[] => [...new Set([...seconds, Math.round(at * 100) / 100])].sort((a, b) => a - b);

export interface PauseOptions {
  minSeconds: number;
  padding?: number;
  clipIds?: string[];
  /** A laugh and the like count as a pause too. */
  reactions?: boolean;
}

/**
 * Pauses on the timeline longer than `minSeconds`, leaving `padding` of breath on both sides of the speech. A gap in which a laugh or the like is
 * heard is none, except for what is left of it beyond a breath. Clips in which nobody speaks are not pauses: they are b-roll or a deliberate beat.
 */
export function pausesOn(project: Pick<Project, 'assets' | 'pauses'>, seq: Sequence, transcripts: Transcripts, { minSeconds, padding = 0.08, clipIds, reactions = false }: PauseOptions): SpokenPause[] {
  const rate = exactFps(seq.fps);
  const heard = clipsHeard(project, seq, transcripts);
  const speech = heard.flatMap((h) => h.speech);
  const loud = reactions ? [] : heard.flatMap((h) => h.loud.map((r) => ({ start: r.start - BREATH, end: r.end + BREATH })));
  const covered = heard.flatMap(({ clip }) => (!clipIds || clipIds.includes(clip.id) ? [{ start: clip.start / rate, end: clipEnd(clip) / rate }] : []));
  const seconds = heard.flatMap(({ clip }) => onTimeline(clip, (project.pauses?.[clip.assetId ?? ''] ?? []).map((at) => ({ start: at, end: at })), seq.fps).map((r) => r.start));
  // From word to word, because the second that was kept can lie in a laugh.
  const kept = seconds.length ? subtractRanges(covered, mergeRanges(speech)).filter((gap) => seconds.some((at) => at > gap.start && at < gap.end)) : [];
  return subtractRanges(covered, mergeRanges([...speech, ...loud]))
    .filter((r) => r.end - r.start >= minSeconds)
    .map((r) => {
      // No breath is needed before the very first word or after the very last one on a cut edge at the sequence ends.
      const atStart = r.start <= 1e-6;
      return { start: atStart ? 0 : r.start + padding, end: r.end - padding, meant: kept.some((gap) => gap.start < r.end && gap.end > r.start) };
    })
    .filter((r) => r.end - r.start > 1 / rate);
}

/** Those that can be shortened: all but the ones that are meant. */
export const pauseRanges = (...of: Parameters<typeof pausesOn>): Range[] => pausesOn(...of).flatMap(({ meant, ...range }) => (meant ? [] : [range]));

/** Time taken up by "um", "uh" and friends, stretched into the pause around them so the cut is clean. */
export function fillerRanges(words: TimelineWord[]): Range[] {
  return mergeRanges(
    words.flatMap((word, i) => {
      if (!isFiller(word.text)) return [];
      const before = words[i - 1];
      const after = words[i + 1];
      const start = before && before.clipId === word.clipId ? Math.max(before.end + 0.02, word.start - 0.12) : word.start;
      const end = after && after.clipId === word.clipId ? Math.min(after.start - 0.03, word.end + 0.12) : word.end;
      return end > start ? [{ start, end }] : [];
    }),
  );
}

/** How long it takes to say this. Voices in ads run at 2.2 to 2.8 words a second. */
export const speakingSeconds = (text: string, speed = 1): number => (text.trim() ? Math.max(0.6, countWords(text) / 2.6 / speed) : 0);

export interface Sentence<W extends TranscriptWord = TranscriptWord> {
  text: string;
  start: number;
  end: number;
  words: W[];
  speaker?: string;
}

/** Splits words into sentences at punctuation, long pauses and speaker changes. Works on source or timeline words. */
export function sentences<W extends TranscriptWord>(words: W[], opts: { pause?: number; maxWords?: number } = {}): Sentence<W>[] {
  const { pause = 0.9, maxWords = 45 } = opts;
  const out: Sentence<W>[] = [];
  let current: W[] = [];
  const flush = () => {
    if (!current.length) return;
    out.push({
      text: current.map((w) => w.text.trim()).join(' '), start: current[0]!.start, end: current[current.length - 1]!.end, words: current,
      ...(current[0]!.speaker ? { speaker: current[0]!.speaker } : {}),
    });
    current = [];
  };
  for (const word of words) {
    const previous = current[current.length - 1];
    if (previous && (/[.!?…]["”’)]*$/.test(previous.text) || word.start - previous.end > pause || (word.speaker ?? '') !== (previous.speaker ?? '') || current.length >= maxWords)) flush();
    current.push(word);
  }
  flush();
  return out;
}
