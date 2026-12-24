/** Where a video ends, and the music that ends with it. */
import { RINGS_OUT, stopMusic } from '../musicFit';
import { clipEnd, handles, trimTail } from '../timeline';
import type { Sequence, Track } from '../types';
import type { CommandContext } from './define';

/** Where the story ends, without the music under it. */
export const storyEnd = ({ tracks }: Pick<Sequence, 'tracks'>): number => Math.max(0, ...tracks.filter((t) => t.role !== 'music').flatMap((t) => t.clips.map(clipEnd)));

/** What is said when a file does not reach the end. */
export const MUSIC_OVER = 'The music ends before the video now, because its file is over.';

/** Lets the music of a track end at a frame, or as near to it as the file reaches. */
export function endMusicAt(ctx: CommandContext, track: Track, end: number): void {
  const last = track.clips.at(-1);
  const more = last ? end - clipEnd(last) : 0;
  if (more < 0) stopMusic(ctx.project, track, end, ctx.fps, ctx.clipId);
  else if (last && more) {
    trimTail(last, Math.min(more, handles(last, ctx.project.assets[last.assetId ?? ''], ctx.fps).tail), ctx.fps);
    if (end - clipEnd(last) > RINGS_OUT * ctx.fps) ctx.note(`${MUSIC_OVER} fit_music plays a part of it again, on the beat.`, true);
  }
}

/** Music that ended with the story before that got longer or shorter still does. */
export function endMusic(ctx: CommandContext, before: number): void {
  const end = storyEnd(ctx.seq);
  for (const track of ctx.seq.tracks) if (track.role === 'music' && track.clips.length && ctx.canEdit(track) && clipEnd(track.clips.at(-1)!) >= before - 2) endMusicAt(ctx, track, end);
}
