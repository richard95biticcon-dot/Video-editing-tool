/** Repairs of footage that need no AI service: noise, flickering light, and slow motion that stutters. */
import { findClip } from '@cutroom/core';
import { z } from 'zod';
import { ApiFailure } from '../../lib/api';
import { plural } from '../../lib/format';
import { stutters, type Change } from '../../repairs/plan';
import { placesOf, repair } from '../../repairs/repair';
import { getProject, getSequence } from '../../state/project';
import { id, tool } from './tool';

/** Off takes back what was done, left out keeps it. */
const wished = <T extends string>(value: T | 'off' | undefined): T | null | undefined => (value === 'off' ? null : value) as T | null | undefined;

export const cleaningTools = [
  tool({
    name: 'repair_picture',
    changes: true,
    description:
      'Repairs footage, free and on this computer. noise: the grain of dark rooms; strong also takes fine detail. flicker: the pulse and the bands that lamps and screens leave. smooth: pictures worked out between the filmed ones, for clips that play so slowly that they stutter; follow for people and things, blend for water, smoke and crowds. What is left out stays as it is, off takes a repair back. Look at a frame first and repair only what can be seen. A minute of footage takes minutes, so this answers as soon as the work has begun: the clips go on showing what they show, take the better version by themselves when it is there, and everything else can be edited meanwhile. Cuts, colour and sound stay as they are. Give all clips of a recording at once, so that it looks the same after every cut. For more sharpness or size use remake_clip with upscale-video, for noise in the sound set_audio.',
    input: z.object({
      clipIds: z.array(id).min(1).max(500),
      noise: z.enum(['off', 'light', 'normal', 'strong']).optional(),
      flicker: z.enum(['off', 'on']).optional().describe('"on" takes the flicker out.'),
      smooth: z.enum(['off', 'follow', 'blend']).optional(),
    }),
    title: ({ clipIds, noise, flicker, smooth }) => {
      const does = [noise && noise !== 'off' && 'noise', flicker === 'on' && 'flicker', smooth && smooth !== 'off' && 'stutter'].filter(Boolean);
      return does.length ? `Taking ${does.join(' and ')} out of ${plural(clipIds.length, 'clip')}` : 'Taking a repair back';
    },
    run({ clipIds, noise, flicker, smooth }, { how }) {
      const seq = getSequence();
      const unknown = clipIds.find((c) => !findClip(seq, c));
      if (unknown) throw new ApiFailure('not_found', `There is no clip "${unknown}" on the open sequence.`, 'Read get_timeline for the clips that are there.', 404);
      const change = { ...(noise && { noise: wished(noise) }), ...(flicker && { light: flicker === 'on' ? true : null }), ...(smooth && { smooth: wished(smooth) }) } as Change;
      if (!Object.keys(change).length) throw new ApiFailure('invalid', 'Say what to repair: noise, flicker or smooth.', undefined, 422);
      const places = placesOf(clipIds.map((c) => findClip(seq, c)!.clip), getProject().assets);
      if (change.smooth && !places.some(({ clip, version }) => stutters(clip, version.file, seq.fps))) {
        throw new ApiFailure('invalid', 'None of these clips is slowed down so far that it stutters.', 'Slow them down first with set_speed, or leave smooth out.', 422);
      }
      const started = repair(clipIds, change, how);
      const open = started.filter((s) => !s.atOnce);
      return {
        text: open.length
          ? `Started for ${plural(open.reduce((n, s) => n + s.clips, 0), 'clip')}: ${Math.round(open.reduce((n, s) => n + s.seconds, 0))} s of footage. They show it by themselves once it is there, and the footage as it was stays with them as another take. Nothing has to be waited for.`
          : 'Done. The version was there already, and the clips show it now.',
        clipIds,
      };
    },
  }),
];
