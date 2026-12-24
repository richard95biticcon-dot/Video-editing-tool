/** Where a video ends, the music that ends with it, and the voice that has to end before. */
import { busOf } from '../buses';
import { RINGS_OUT, stopMusic } from '../musicFit';
import { talks } from '../sounds';
import { clipEnd, handles, trimTail } from '../timeline';
import type { Clip, Project, Sequence, Track } from '../types';
import type { CommandContext } from './define';

/** Music, or a sound that goes round such as rain: it only lies under a video, for as long as that is. */
const isUnder = ({ kind, role }: Track, { loop }: Clip): boolean => role === 'music' || (kind === 'audio' && loop !== undefined);

/** Where the story ends, without the music and the backgrounds under it. */
export const storyEnd = ({ tracks }: Pick<Sequence, 'tracks'>): number => Math.max(0, ...tracks.flatMap((t) => t.clips.filter((c) => !isUnder(t, c)).map(clipEnd)));

/** The clip with which the music or the background on a track is over. */
export const lastUnder = (track: Track): Clip | undefined => track.clips.slice(-1).find((c) => isUnder(track, c));

/** Tells the voices that are heard from everything else. For one that is switched off, or on a silent track, nothing has to wait. */
export const heardVoices = ({ assets }: Pick<Project, 'assets'>, seq: Sequence) => (track: Track, { enabled, audio, assetId = '' }: Clip): boolean =>
  track.kind === 'audio' && enabled && !audio.muted && (track.role === 'voice' || talks(track, assets[assetId])) && !track.muted && !busOf(seq, track, assets).muted;

/** Where the last voice is over. */
export function voiceEnd(project: Pick<Project, 'assets'>, seq: Sequence): number {
  const heard = heardVoices(project, seq);
  return Math.max(0, ...seq.tracks.flatMap((t) => t.clips.filter((c) => heard(t, c)).map(clipEnd)));
}

/** What is said when a file does not reach the end. */
export const MUSIC_OVER = 'The music ends before the video now, because its file is over.';

/** Lets the music or the background on a track end at a frame, or as near to it as the file reaches. */
export function endMusicAt(ctx: CommandContext, track: Track, end: number): void {
  const last = track.clips.at(-1);
  const more = last ? end - clipEnd(last) : 0;
  if (more < 0) stopMusic(ctx.project, track, end, ctx.fps, ctx.clipId);
  else if (last && more) {
    trimTail(last, Math.min(more, handles(last, ctx.project.assets[last.assetId ?? ''], ctx.fps).tail), ctx.fps);
    if (end - clipEnd(last) > RINGS_OUT * ctx.fps) ctx.note(`${MUSIC_OVER} fit_music plays a part of it again, on the beat.`, true);
  }
}

/** Music and backgrounds that ended with the story before that got longer or shorter still do, and so do those that went on after it, but for later than `until`. */
export function endMusic(ctx: CommandContext, before: number, until = Infinity): void {
  const end = storyEnd(ctx.seq);
  for (const track of ctx.seq.tracks) {
    const last = lastUnder(track);
    if (last && clipEnd(last) >= before - 2 && clipEnd(last) <= until + 2 && ctx.canEdit(track)) endMusicAt(ctx, track, end);
  }
}
