/** Changes to the captions of the open sequence as a whole. */
import { captionPreset, type CaptionStyle } from '@cutroom/core';
import { toast } from '../../../state/app';
import { getSequence, run, runEdits, useProjectStore, type Edit } from '../../../state/project';
import { captionTrack, emphasised, isSpoken, layAgain, wordsOn } from './lines';

/** Lays the captions out again. Spoken ones are made from the recording, others from their own words. */
export function again(style: CaptionStyle, preset?: string): Edit[] {
  const seq = getSequence();
  const track = captionTrack(seq)!;
  const assetIds = new Set(track.clips.flatMap((c) => c.caption?.words ?? []).flatMap((w) => (w.ref ? [w.ref.slice(0, w.ref.lastIndexOf(':'))] : [])));
  const { transcripts } = useProjectStore.getState();
  if (isSpoken(track.clips) && [...assetIds].every((id) => transcripts[id])) {
    // Only the tracks that were captioned before: music with singing on it was left out for a reason.
    const trackIds = seq.tracks.filter((t) => t.clips.some((c) => c.assetId && assetIds.has(c.assetId))).map((t) => t.id);
    const emphasize = emphasised(track.clips).slice(0, 60);
    return [{ name: 'add_captions', input: { maxWords: style.maxWords, trackIds, ...(preset ? { preset } : {}), ...(emphasize.length ? { emphasize } : {}) } }];
  }
  return [
    { name: 'set_caption_style', input: { ...(preset ? { preset } : {}), style: { maxWords: style.maxWords } } },
    { name: 'write_captions', input: { lines: layAgain(wordsOn(track, seq.fps), style) } },
  ];
}

/** Another look. Looks differ in how many words they show at once, so the captions are laid out again when they need it. */
export function restyle(preset: string): void {
  const track = captionTrack(getSequence());
  const style = captionPreset(preset);
  if (!track?.clips.length || track.captionStyle?.maxWords === style.maxWords) run('set_caption_style', { preset });
  else runEdits('Caption style', again(style, preset));
}

export function wordsPerCaption(maxWords: number): void {
  const track = captionTrack(getSequence());
  if (!track?.clips.length) return;
  const before = track.clips.length;
  if (runEdits('Words per caption', again({ ...(track.captionStyle ?? captionPreset('punch')), maxWords }))) {
    toast(`${captionTrack(getSequence())!.clips.length} captions instead of ${before}.`, { detail: 'Captions that were joined or split by hand were laid out again too.' });
  }
}
