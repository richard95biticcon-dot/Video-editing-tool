/** A tool that films what comes after a clip: up to the next one, for as long as it is wanted, or only the pictures that a transition lacks. */
import { exactFps, findClip, mainTrack, touching, type Wish } from '@cutroom/core';
import { z } from 'zod';
import { ApiFailure } from '../../lib/api';
import { getProject, getSequence } from '../../state/project';
import { make, type MakeRequest } from '../generate';
import { pace } from '../mends';
import { canFilm, layNext, nextFrom, nextRequest, nextSettings, withEnds } from '../onward';
import { REFUSED } from './making';
import { filmer } from './repair';
import { id, tool } from './tool';

const time = (seconds: number): string => seconds.toFixed(2);

export const onwardTools = [
  tool({
    name: 'film_on',
    changes: true,
    description:
      'Films a new shot that goes on from the last picture of a clip. ends "next": it arrives at the first picture of the clip right behind it, so that one shot leads into the other; a transition there gives way to it. ends "open": it goes on for as long as you say, for footage that is too short. ends "transition": it films only the few pictures that a transition to the next clip lacks because the file has no more, which is why the picture stands still while it blends; no time changes, and you wait for the result. Footage that exists is better and free, so lengthen the clip with trim_clip first: it says when the file has no more. Look at both pictures before you write what happens between them. With "next" and "open" the shot takes its place by itself when it is ready, so go on working.',
    input: z.object({
      clipId: id.describe('The clip it goes on from.'),
      ends: z.enum(['next', 'open', 'transition']),
      prompt: z.string().trim().min(1).max(2000).describe('What happens in it, as one movement of the camera or of what is seen. Say what stays as it is.'),
      seconds: z.number().min(0.2).max(60).default(2).describe('How long it is seen. With "transition" that is known already.'),
      place: z.enum(['room', 'cover']).default('room').describe('room: everything behind it moves back. cover: it lies over the end of the clip and the start of the next, and nothing moves. Above the main track always cover.'),
      modelId: z.string().optional().describe('An image-to-video model from get_models. For ends "next" one that takes an endImage.'),
    }),
    title: ({ ends }) => ({ next: 'Filming a shot between two clips', open: 'Filming on from a clip', transition: 'Filming what a transition lacks' })[ends],
    async run({ clipId, ends, prompt, seconds, place, modelId }, { signal, approve, how }) {
      const project = getProject();
      const seq = getSequence();
      const found = findClip(seq, clipId);
      if (!found || !['video', 'image', 'sequence'].includes(found.clip.kind)) throw new ApiFailure('not_found', `"${clipId}" is not a video, a picture or a nested sequence on the open timeline.`, 'Take ids from get_timeline.', 404);
      const { clip, track, index } = found;
      const blends = ends === 'transition';
      if (ends === 'next' && !touching(track, clip)) throw new ApiFailure('invalid', `Nothing follows right after "${clip.name}" that a new shot could arrive at.`, 'Use ends "open", or bring the next clip up to it with move_clips first.', 422);
      const wish: Wish = blends ? { way: 'blend' } : { way: mainTrack(seq)?.id === track.id ? place : 'cover', seconds, arrives: ends === 'next' };
      const next = nextFrom(project, seq, clipId, wish);
      if (!next) {
        throw blends ? new ApiFailure('invalid', `No transition to a next clip goes on after "${clip.name}" has ended.`, 'Set one with set_transition first.', 422)
          : new ApiFailure('invalid', 'There is no place for it over this cut, because the clips beside it are too short.', 'Use place "room".', 422);
      }
      const model = filmer((m) => canFilm(m, next), modelId, 'Use another transition or other footage.');
      const request: MakeRequest = { modelId: model.id, prompt, params: nextSettings(model, next, seq), ...nextRequest(next, project.assets) };
      const made = await make(request, { signal, approve, prepare: withEnds(next, signal), ...(blends ? { quiet: true } : {}) });
      if (!made) return REFUSED;
      const footage = blends ? await made.done : made.asset;
      const behind = () => findClip(getSequence(), track.clips[index + 1]?.id ?? '')?.clip.start ?? 0;
      const was = behind();
      const laid = layNext(next, { jobId: made.jobId, asset: footage }, request, how);
      if (!laid) return `The new shot is ${footage?.status === 'ready' ? `in the library as ${footage.id}` : `being made (job ${made.jobId}) and comes into the library`}. It has no place on the timeline, because its clip is gone or the cut has changed.`;
      const { output, notes } = laid;
      const by = (behind() - was) / exactFps(seq.fps);
      return {
        text: [
          blends ? `${output.clipId} goes on from ${clipId} now, so the transition has moving pictures.` : `${output.clipId} follows ${clipId} from ${time(output.start)} to ${time(output.end)} s and shows the new shot as soon as it is ready (job ${made.jobId}).`,
          by > 0 && `Everything behind it moved by ${time(by)} s, so times you read before are no longer right.`,
          pace(request, next.plan), ...notes,
        ].filter(Boolean).join(' '),
        clipIds: [output.clipId], at: output.start,
      };
    },
  }),
];
