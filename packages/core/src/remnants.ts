/**
 * What is left of a shot beside a cut can be too short to be seen. Where somebody is heard before they are seen, the shot before them goes on for a
 * moment after its own line, and when that line is cut out, this moment is all that is left: a face that flashes up while somebody else is speaking
 * already. When a single word is left of a line, the same camera jumps a few frames after it came. The shot beside such a remnant takes its place,
 * and everything that is heard stays as it is.
 */
import { recordingOf } from './alternates';
import type { Transcripts } from './commands/define';
import { GLIMPSE } from './glimpses';
import { Lips } from './lips';
import { exactFps } from './time';
import { clipEnd, indexAt, removeClip, trimHead, trimTail } from './timeline';
import type { Clip, Project, Sequence, Track } from './types';

/** Seconds. Somebody who says nothing and stays longer than this can be looked at, as one who listens. */
const MOMENT = 0.8;

/** Makes a clip longer by a piece that is off the track already, and lets it end as that one did. */
function goOn(clip: Clip, piece: Clip, fps: number): void {
  trimTail(clip, piece.duration, fps);
  clip.audio.fadeOut = Math.min(piece.audio.fadeOut, clip.duration - clip.audio.fadeIn);
  for (const key of ['motionOut', 'transitionOut'] as const) if (piece[key]) Object.assign(clip, { [key]: piece[key] });
}

/**
 * Closes what is left beside `seams`, the frames at which time was cut out, on these tracks. `lasted` is how long their clips were before: a shot
 * that nothing was cut off is as short as somebody wanted it.
 */
export function closeRemnants(project: Pick<Project, 'assets'>, seq: Sequence, tracks: readonly Track[], seams: readonly number[], lasted: ReadonlyMap<string, number>, transcripts: Transcripts): void {
  const { fps } = seq;
  const rate = exactFps(fps);
  let known: Lips | undefined;
  const lips = (): Lips => (known ??= new Lips(project, seq, transcripts));
  const same = (a: Clip, b: Clip): boolean => recordingOf(project.assets, a) === recordingOf(project.assets, b);
  /** Whether a shot only flashes up, or jumps on to more of the same camera right after it came. */
  const isRemnant = (shot: Clip, behind: Clip | undefined): boolean => {
    if (shot.duration >= MOMENT * rate || lasted.get(shot.id) === shot.duration || !shot.linkId || !lips().isAlone(shot)) return false;
    return !lips().speaks(shot, shot.start, clipEnd(shot)) || (shot.duration < GLIMPSE * rate && !!behind && same(shot, behind));
  };

  for (const track of tracks) for (const seam of seams) {
    const index = seam > 0 ? indexAt(track, seam - 1) : -1;
    const [first, last, then] = [track.clips[index - 1], track.clips[index], track.clips[indexAt(track, seam)]];
    if (first && last && clipEnd(last) === seam && clipEnd(first) === last.start && isRemnant(last, then) && lips().isAlone(first) && !same(first, last) && lips().canBeSeen(first, last.start, seam)) {
      removeClip(track, last.id);
      trimTail(first, last.duration, fps);
    }
    const at = indexAt(track, seam);
    const [before, shot, after] = [track.clips[at - 1], track.clips[at], track.clips[at + 1]];
    if (!shot || shot.start !== seam || !isRemnant(shot, before)) continue;
    const end = clipEnd(shot);
    const next = after?.start === end ? after : undefined;
    // The voice still comes first when the shot before goes on.
    const goesOn = before && clipEnd(before) === seam && lips().isAlone(before) && !(next && same(before, next)) && !lips().speaks(shot, seam, end) && lips().canBeSeen(before, seam, end);
    const sounds = goesOn ? (same(before, shot) ? lips().goingOn(before, shot, end) : []) : null;
    if (!sounds && !(next && lips().isAlone(next) && !same(next, shot) && lips().canBeSeen(next, seam, end))) continue;
    removeClip(track, shot.id);
    if (sounds) goOn(before!, shot, fps);
    else trimHead(next!, seam - end, fps);
    for (const { sound, rest } of sounds ?? []) {
      removeClip(rest.track, rest.clip.id);
      goOn(sound, rest.clip, fps);
    }
  }
}
