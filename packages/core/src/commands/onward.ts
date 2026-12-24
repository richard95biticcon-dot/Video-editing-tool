/** A new shot after another one: between two, for as long as it is wanted, or so that a transition has moving pictures to blend from. */
import { z } from 'zod';
import { mainTrack, openedBy } from '../closed';
import { defaultClipAudio, makeClip } from '../defaults';
import { blendAfter, onwardFrom, stillOf, touching } from '../onward';
import { clipEnd, findClip, fitExtras, insertClip, trimTail, withPartners } from '../timeline';
import type { Clip, Track } from '../types';
import { clone } from '../util';
import { command, CommandError, invoke, type CommandContext } from './define';
import { editCommands } from './edit';
import { endMusic, storyEnd } from './ending';
import { filmLike, FOOTAGE, layAbove } from './repair';

const detachAudio = editCommands.find((c) => c.name === 'detach_audio') as Extract<(typeof editCommands)[number], { name: 'detach_audio' }>;

/** Moves everything from a clip on the main track on along, together with sound that belongs to it and is heard earlier. */
function pushFrom(ctx: CommandContext, main: Track, next: Clip, by: number): void {
  const tracks = openedBy(ctx.seq, [main], ctx.editableTracks());
  const ended = storyEnd(ctx.seq);
  const along = withPartners(ctx.seq, tracks.flatMap((t) => t.clips.filter((c) => c.start >= next.start).map((c) => c.id)), false);
  for (const track of tracks) {
    const first = track.clips.findIndex((c) => along.has(c.id));
    if (first >= 0) for (const clip of track.clips.slice(first)) clip.start += by;
  }
  endMusic(ctx, ended);
}

/** Cuts the last pictures of a clip off without losing what is heard under them. */
function giveUpEnd(ctx: CommandContext, clip: Clip, frames: number): void {
  if (clip.kind === 'video' && !clip.audio.muted && ctx.project.assets[clip.assetId ?? '']?.hasAudio) {
    const { audio } = findClip(ctx.seq, invoke(ctx, detachAudio, { clipId: clip.id }).clipId)!.clip;
    audio.fadeOut = Math.max(audio.fadeOut, frames);
    ctx.note(`The sound of "${clip.name}" is on a track of its own now, so that all of it is still heard.`);
  }
  trimTail(clip, -frames, ctx.fps);
}

/** What happens at the end of a clip happens at the end of the shot that goes on from it. */
function handEndOver(clip: Clip, shot: Clip, next: Clip | undefined, covers: boolean): void {
  const ending = covers && next ? next.transitionIn : clip.transitionOut;
  if (clip.motionOut) shot.motionOut = clone(clip.motionOut);
  if (ending) shot.transitionOut = clone(ending);
  delete clip.motionOut;
  delete clip.transitionOut;
  if (covers) delete next?.transitionIn;
}

export const onwardCommands = [
  command({
    name: 'lay_after', title: 'Go on with a new shot', group: 'edit',
    // The copilot has film_on, which makes the footage first.
    ai: false,
    description: 'Puts new footage where a clip ends. It goes on from the last picture of that clip and can arrive at the first one of the next.',
    input: z.object({
      clipId: z.string().describe('The clip it goes on from.'),
      way: z.enum(['room', 'cover', 'blend']).describe('room: what comes later moves along. cover: it lies over what is there. blend: it takes the place of the last pictures before a transition.'),
      seconds: z.number().min(0.03).max(600).optional().describe('How long it is seen. With blend the transition says so.'),
      arrives: z.boolean().default(false).describe('It ends with the first picture of the next clip.'),
      alike: z.boolean().default(false).describe('It looks like the clip: same place, crop, colours and effects. Otherwise it fills the frame as it is.'),
      sound: z.boolean().default(false).describe('Its own sound is heard.'),
      ...FOOTAGE,
    }),
    run(ctx, input) {
      const { way, arrives } = input;
      const { clip, track } = ctx.clip(input.clipId);
      const plan = onwardFrom(ctx.seq, clip.id, input);
      const next = touching(track, clip);
      if (!plan) {
        throw way === 'blend' ? new CommandError(`"${clip.name}" has no transition to a next clip that goes on after its end.`, 'Add one with set_transition first.')
          : new CommandError(next ? 'There is no room for a shot over this cut, because the clips beside it are only one frame long.' : `Nothing follows right after "${clip.name}" that a new shot could arrive at.`, 'Leave out "arrives".');
      }
      const cut = clipEnd(clip);
      const [start, wanted] = [ctx.frames(plan.at), Math.max(1, ctx.frames(plan.duration))];
      const shot = filmLike(ctx, input.alike ? stillOf(clip, plan.first - clip.start) : makeClip('video', { id: '', start, duration: wanted }), input, start, wanted);
      if (shot.duration < wanted - 3) ctx.note(`"${shot.name}" is shorter than that and ends after ${ctx.seconds(shot.duration).toFixed(1)} s.`);
      shot.audio = { ...defaultClipAudio(), muted: !input.sound };
      if (clip.beat && (!arrives || next?.beat === clip.beat)) shot.beat = clip.beat;
      // Nothing lies below it on the main track, so its place can be seen while it is empty.
      if (input.making && way !== 'cover') shot.fill = '#1c1830';

      if (!arrives) handEndOver(clip, shot, next, way === 'cover');
      else if (way === 'room' && next) {
        delete clip.motionOut;
        delete next.motionIn;
        delete next.transitionIn;
      }
      if (way === 'blend') giveUpEnd(ctx, clip, cut - start);
      const later = track.clips.find((c) => c.start >= cut);
      const lacks = way === 'room' && later ? clipEnd(shot) - later.start : 0;
      if (lacks > 0) {
        if (mainTrack(ctx.seq)?.id !== track.id) throw new CommandError(`Only the main track makes room, and "${clip.name}" is on "${track.name}".`, 'Use "cover", so that the new shot lies over what follows.');
        pushFrom(ctx, track, later!, lacks);
      }
      if (way === 'cover' && later && later.start < clipEnd(shot)) layAbove(ctx, track, shot);
      else insertClip(track, shot);
      fitExtras(shot);
      return ctx.describe(shot.id);
    },
  }),
];
