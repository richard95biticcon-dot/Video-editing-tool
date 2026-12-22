/** Captions as lines of text with times, and the way back. Seconds on the timeline throughout. */
import { exactFps, pageWords, wordsText, type CaptionStyle, type CaptionWord, type Clip, type Sequence, type Track } from '@cutroom/core';

export const captionTrack = (seq: Sequence): Track | undefined => {
  const tracks = seq.tracks.filter((t) => t.role === 'captions');
  return tracks.find((t) => t.clips.length) ?? tracks[0];
};

/** All words of a track with their place on the timeline. */
export function wordsOn(track: Track, rate: number): CaptionWord[] {
  const fps = exactFps(rate);
  return track.clips.flatMap((clip) => (clip.caption?.words ?? []).map((w) => ({ ...w, start: w.start + clip.start / fps, end: w.end + clip.start / fps })));
}

/** Made from what is heard, so they can be made again. Translations and typed captions cannot. */
export function isSpoken(clips: Clip[]): boolean {
  const words = clips.flatMap((c) => c.caption?.words ?? []);
  return words.length > 0 && words.filter((w) => w.ref).length >= words.length / 2;
}

export interface TextLine {
  text: string;
  start: number;
  end: number;
}

/** The same words on other pages: for captions that cannot be made from the recording again. */
export function layAgain(words: CaptionWord[], style: Pick<CaptionStyle, 'maxWords' | 'maxLines' | 'width' | 'size' | 'uppercase'>): TextLine[] {
  const maxChars = Math.max(8, Math.round((style.width * 1080) / (style.size * (style.uppercase ? 0.68 : 0.56))) * style.maxLines);
  return pageWords(words, { maxWords: style.maxWords, maxChars }).map(({ words: page, start, end }) => ({ text: wordsText(page), start, end }));
}

/** Words picked out in the accent colour, once each, for picking them out again. */
export const emphasised = (clips: Clip[]): string[] => [...new Set(clips.flatMap((c) => c.caption?.words ?? []).filter((w) => w.emphasis).map((w) => w.text))];
