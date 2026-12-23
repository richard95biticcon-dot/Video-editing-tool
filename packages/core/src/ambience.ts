/** Sound that only fills the quiet under shots, such as rain or a street: which one lies there, and how loud it should be. */
import { talks } from './sounds';
import { clipEnd, heardTracks } from './timeline';
import type { Asset, Clip, Project, Sequence } from './types';

type Span = Pick<Clip, 'start' | 'duration'>;

/** LUFS a background is brought to: 18 dB below where voices are put, and a little louder where nobody speaks. */
const [UNDER_VOICE, ALONE] = [-34, -28];
/** dB for one that nobody could measure yet. */
export const UNMEASURED = -14;

/** The sounds that go round under a stretch of time, or under a part of it. */
export const backgroundsIn = ({ tracks }: Pick<Sequence, 'tracks'>, span: Span): Clip[] =>
  tracks.flatMap((t) => (t.kind === 'audio' && t.role !== 'music' ? t.clips : [])).filter((c) => c.loop !== undefined && c.start < clipEnd(span) && clipEnd(c) > span.start);

/** dB that keep a sound in the background for as long as it lasts. */
export function backgroundLevel({ assets }: Pick<Project, 'assets'>, seq: Sequence, { loudness }: Pick<Asset, 'loudness'>, span: Span): number {
  if (loudness === undefined) return UNMEASURED;
  const spoken = heardTracks(seq, assets).some((track) => track.clips.some((c) => {
    const file = assets[c.assetId ?? ''];
    return c.enabled && !c.audio.muted && file?.hasAudio && c.start < clipEnd(span) && clipEnd(c) > span.start && talks(track, file);
  }));
  return Math.min(6, Math.max(-40, Math.round((spoken ? UNDER_VOICE : ALONE) - loudness)));
}
