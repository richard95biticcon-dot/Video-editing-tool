/** Maps what was said in the source files onto the timeline, which is what makes text-based editing possible. */
import { isFiller } from './captions';
import type { Transcripts } from './commands/define';
import { exactFps } from './time';
import { clipEnd, positionOfSourceTime, sourceSpan } from './timeline';
import type { Asset, Clip, Project, Sequence, Track, TranscriptWord } from './types';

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

const MUSICAL: ReadonlySet<string> = new Set(['music', 'sfx']);

/** Clips whose sound a viewer actually hears as speech: not muted, not music, not faded out of existence. */
export function audibleClips(project: Pick<Project, 'assets'>, seq: Sequence, trackIds?: string[]): { clip: Clip; track: Track; asset: Asset }[] {
  const solo = seq.tracks.some((t) => t.solo && t.kind === 'audio');
  return seq.tracks.flatMap((track) => {
    if (trackIds ? !trackIds.includes(track.id) : track.muted || (track.role && MUSICAL.has(track.role)) || (solo && track.kind === 'audio' && !track.solo)) return [];
    return track.clips.flatMap((clip) => {
      const asset = clip.assetId ? project.assets[clip.assetId] : undefined;
      if (!asset?.hasAudio || !clip.enabled || clip.audio.muted || clip.audio.volume <= -40 || clip.speed === 0 || clip.reversed) return [];
      return [{ clip, track, asset }];
    });
  });
}

/** Every spoken word on the sequence in timeline seconds, in the order it is heard. */
export function timelineWords(project: Pick<Project, 'assets'>, seq: Sequence, transcripts: Transcripts, trackIds?: string[]): TimelineWord[] {
  const rate = exactFps(seq.fps);
  const out: TimelineWord[] = [];
  for (const { clip, asset } of audibleClips(project, seq, trackIds)) {
    const words = transcripts[asset.id]?.words;
    if (!words) continue;
    const from = clip.sourceIn;
    const to = from + sourceSpan(clip, seq.fps);
    words.forEach((word, index) => {
      // A word belongs to the clip that contains its middle, so a cut through a word never shows it twice.
      const middle = (word.start + word.end) / 2;
      if (middle < from || middle >= to) return;
      out.push({
        ...word, index, clipId: clip.id, assetId: asset.id,
        start: positionOfSourceTime(clip, word.start, seq.fps) / rate,
        end: positionOfSourceTime(clip, word.end, seq.fps) / rate,
      });
    });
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
  for (const { clip, asset } of audibleClips(project, seq)) {
    const spoken = speechInSource(asset, transcripts);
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
