/** Which captions stand where their words are said. Copies that were put somewhere else do not, and neither do those whose words were cut out. */
import type { Transcripts } from './commands/define';
import { exactFps } from './time';
import { clipEnd } from './timeline';
import { timelineWords } from './transcripts';
import type { Clip, Project, Sequence } from './types';

/** Seconds beside a caption in which its words may be said as well: people nudge captions, and cuts leave them a little off. */
const BESIDE = 0.35;

/** The recording a word of a caption comes from. */
export const fileOf = (ref: string): string => ref.slice(0, ref.lastIndexOf(':'));

/** Tells it for the captions of a timeline. Where the words of a file are not known, its captions are taken to be right. */
export function voicedCaptions(project: Pick<Project, 'assets' | 'fixes' | 'brand' | 'people' | 'voices'>, seq: Sequence, transcripts: Transcripts): (clip: Clip) => boolean {
  const said = new Map<string, number[]>();
  for (const { assetId, index, start } of timelineWords(project, seq, transcripts)) {
    const ref = `${assetId}:${index}`;
    said.set(ref, [...(said.get(ref) ?? []), start]);
  }
  const rate = exactFps(seq.fps);
  return (clip) => {
    const refs = clip.caption!.words.flatMap((w) => w.ref ?? []);
    const known = refs.filter((ref) => transcripts[fileOf(ref)]);
    const here = known.filter((ref) => said.get(ref)?.some((at) => at > clip.start / rate - BESIDE && at < clipEnd(clip) / rate + BESIDE));
    return refs.length > 0 && here.length * 2 >= known.length;
  };
}
