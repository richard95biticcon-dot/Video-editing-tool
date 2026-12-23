/** Maps what was said in the source files onto the timeline, which is what makes text-based editing possible. */
import { isFiller } from './captions';
import type { Transcripts } from './commands/define';
import { whoSpeaks } from './speakers';
import { exactFps } from './time';
import { clipEnd, heardTracks, positionOfSourceTime, sourceSpan } from './timeline';
import type { Asset, Clip, Project, Sequence, Spelling, Track, TranscriptWord } from './types';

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

/** Writes misheard names the right way. A name heard as several words becomes one entry that lasts as long as all of them. */
export function respell<W extends TranscriptWord>(words: W[], spellings: Spelling[]): W[] {
  const rules = spellings
    .map((s) => ({ heard: s.heard.split(/\s+/).map(bare).filter(Boolean), write: s.write.trim() }))
    .filter((r) => r.heard.length && r.write)
    .sort((a, b) => b.heard.length - a.heard.length);
  if (!rules.length) return words;
  const out: W[] = [];
  for (let i = 0; i < words.length; ) {
    const rule = rules.find((r) => r.heard.every((part, k) => words[i + k] && bare(words[i + k]!.text) === part));
    if (!rule) { out.push(words[i++]!); continue; }
    const first = words[i]!;
    const last = words[i + rule.heard.length - 1]!;
    // Punctuation belongs to the sentence, not the name.
    const lead = /^[^\p{L}\p{N}]*/u.exec(first.text.trim())![0];
    const tail = /[^\p{L}\p{N}]*$/u.exec(last.text.trim())![0];
    const { confidence: _, ...rest } = first;
    out.push({ ...(rest as W), text: `${lead}${rule.write}${tail}`, end: last.end });
    i += rule.heard.length;
  }
  return out;
}

/** An asset's transcript with this project's corrections and the names of its speakers. `index` stays the position in the original. */
export function correctedWords(project: Pick<Project, 'fixes' | 'brand' | 'people' | 'voices'>, assetId: string, words: TranscriptWord[]): (TranscriptWord & { index: number })[] {
  const out: (TranscriptWord & { index: number })[] = [];
  words.forEach((word, index) => {
    const fix = project.fixes[`${assetId}:${index}`];
    const previous = out[out.length - 1];
    if (fix === '' && previous) { out[out.length - 1] = { ...previous, end: Math.max(previous.end, word.end) }; return; }
    if (fix) {
      const { confidence: _, ...rest } = word;
      out.push({ ...rest, text: fix, index });
    } else if (fix === undefined) out.push({ ...word, index });
  });
  const who = whoSpeaks(project, assetId);
  return respell(who ? out.map((word) => ({ ...word, speaker: who(word)?.name ?? word.speaker })) : out, project.brand.spellings);
}

/** Moves a rough start and end to where sentences begin and finish, so nothing opens or stops in the middle of a thought. */
export function snapToSentences(words: TranscriptWord[], start: number, end: number, maxShift = 4): Range {
  const all = sentences(words);
  const near = (value: number, edges: number[]): number => {
    const best = edges.reduce((a, b) => (Math.abs(b - value) < Math.abs(a - value) ? b : a), Infinity);
    return Math.abs(best - value) <= maxShift ? best : value;
  };
  const from = near(start, all.map((s) => s.start));
  const to = near(end, all.map((s) => s.end).filter((e) => e > from + 0.5));
  return to > from ? { start: from, end: to } : { start, end };
}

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

/** Every spoken word on the sequence in timeline seconds, in the order it is heard. */
export function timelineWords(project: Pick<Project, 'assets' | 'fixes' | 'brand' | 'people' | 'voices'>, seq: Sequence, transcripts: Transcripts, trackIds?: string[]): TimelineWord[] {
  const rate = exactFps(seq.fps);
  const out: TimelineWord[] = [];
  const finders = new Map<string, (stretch: Range) => (TranscriptWord & { index: number })[]>();
  for (const { clip, asset } of audibleClips(project, seq, trackIds)) {
    const heard = transcripts[asset.id]?.words;
    if (!heard) continue;
    let find = finders.get(asset.id);
    if (!find) finders.set(asset.id, (find = wordFinder(correctedWords(project, asset.id, heard))));
    for (const word of find({ start: clip.sourceIn, end: clip.sourceIn + sourceSpan(clip, seq.fps) })) {
      out.push({
        ...word, clipId: clip.id, assetId: asset.id,
        start: positionOfSourceTime(clip, word.start, seq.fps) / rate,
        end: positionOfSourceTime(clip, word.end, seq.fps) / rate,
      });
    }
  }
  return out.sort((a, b) => a.start - b.start);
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

export function subtractRanges(from: Range[], remove: Range[]): Range[] {
  let left = mergeRanges(from);
  for (const r of remove) {
    left = left.flatMap((l) => (r.end <= l.start || r.start >= l.end ? [l] : [{ start: l.start, end: r.start }, { start: r.end, end: l.end }].filter((x) => x.end > x.start)));
  }
  return left;
}

/** Seconds of the source during which someone is speaking. Uses the transcript when there is one, else the measured silence. */
function speechInSource(asset: Asset, transcripts: Transcripts): Range[] | null {
  const words = transcripts[asset.id]?.words;
  if (words?.length) return mergeRanges(words.map((w) => ({ start: w.start, end: w.end })), 0.05);
  if (asset.silences) return subtractRanges([{ start: 0, end: asset.duration }], asset.silences.map(([start, end]) => ({ start, end })));
  return null;
}

/**
 * Pauses on the timeline longer than `minSeconds`, leaving `padding` of breath on both sides of the speech.
 * Clips in which nobody speaks are not pauses: they are b-roll or a deliberate beat.
 */
export function pauseRanges(project: Pick<Project, 'assets'>, seq: Sequence, transcripts: Transcripts, opts: { minSeconds: number; padding?: number; clipIds?: string[] }): Range[] {
  const { minSeconds, padding = 0.08, clipIds } = opts;
  const rate = exactFps(seq.fps);
  const speech: Range[] = [];
  const covered: Range[] = [];
  const speeches = new Map<string, Range[] | null>();
  for (const { clip, asset } of audibleClips(project, seq)) {
    if (!speeches.has(asset.id)) speeches.set(asset.id, speechInSource(asset, transcripts));
    const spoken = speeches.get(asset.id);
    if (!spoken) continue;
    const from = clip.sourceIn;
    const to = from + sourceSpan(clip, seq.fps);
    const heard = spoken.filter((s) => s.end > from && s.start < to).map((s) => ({ start: positionOfSourceTime(clip, s.start, seq.fps) / rate, end: positionOfSourceTime(clip, s.end, seq.fps) / rate }));
    if (!heard.length) continue;
    speech.push(...heard);
    if (!clipIds || clipIds.includes(clip.id)) covered.push({ start: clip.start / rate, end: clipEnd(clip) / rate });
  }
  return subtractRanges(covered, mergeRanges(speech))
    .filter((r) => r.end - r.start >= minSeconds)
    .map((r) => {
      // No breath is needed before the very first word or after the very last one on a cut edge at the sequence ends.
      const atStart = r.start <= 1e-6;
      return { start: atStart ? 0 : r.start + padding, end: r.end - padding };
    })
    .filter((r) => r.end - r.start > 1 / rate);
}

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
export const speakingSeconds = (text: string, speed = 1): number => (text.trim() ? Math.max(0.6, text.trim().split(/\s+/).length / 2.6 / speed) : 0);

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
