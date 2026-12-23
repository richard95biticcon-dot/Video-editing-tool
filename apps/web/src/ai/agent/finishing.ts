/** Tools for the finish of a video: words behind the person, and its cover. */
import { COVERS, coverScene, exactFps, type CoverOffer } from '@cutroom/core';
import { contactSheet } from '@cutroom/engine';
import { z } from 'zod';
import { findCovers, knownCovers } from '../../editor/cover/find';
import { coverPicture } from '../../editor/cover/picture';
import { keepCover } from '../../editor/cover/save';
import { ApiFailure, mediaUrl } from '../../lib/api';
import { getProject, getSequence } from '../../state/project';
import { clicksBelow, putBehind, withModel } from '../behind';
import { grid } from './looking';
import { clicks, failure, REFUSED } from './making';
import { id, tool } from './tool';

const params = z.record(z.string(), z.union([z.string(), z.number(), z.boolean()]));

const asLine = ({ frame, good, weak, room }: CoverOffer, fps: number): string =>
  `${(frame / fps).toFixed(2)} s. ${good.length ? `Good: ${good.join(', ').toLowerCase()}.` : ''}${weak.length ? ` Weak: ${weak.join(', ').toLowerCase()}.` : ''} Words fit at x ${room.x}, y ${room.y}, width ${room.width}.`;

export const finishingTools = [
  tool({
    name: 'put_text_behind',
    changes: true,
    description:
      'Puts a title behind the person or the product in the picture below it: that is cut out for exactly the time of the title and laid in front of the words, in the same place with the same colour, and follows both from then on. Free with local/person-matte, which knows people only; for a product, a pet or anything else look at a frame and give clicks on it, which is free as well but slower; the person is asked first when a model costs money. For big words behind a speaker or a product. Place the title so that the body covers part of the letters and they can still be read, never the whole of a word. Also use it when a title that stood behind somebody is said to be in front for some of its time. set_text_behind with behind=false brings the words to the front again.',
    input: z.object({
      clipId: id.describe('The title, over the clip it should go into.'),
      modelId: z.string().optional().describe('From get_models for remove-video-background, or remove-background when a still picture lies below. Left out: the first choice here.'),
      params: params.optional().describe('Settings of that model.'),
      clicks: clicks.optional().describe('On what should stand in front of the words. In every clip below the title at least one, at a moment at which all of it can be seen.'),
    }),
    title: () => 'Putting the words behind the picture',
    async run({ clipId, modelId, params, clicks }, { signal, approve, how }) {
      const done = await putBehind(clipId, { ...withModel(modelId, params), ...(clicks ? { clicked: clicksBelow(clipId, clicks) } : {}) }, { signal, approve, run: how });
      if (!done) return REFUSED;
      const { output: { inFront, missing }, made, failed } = done;
      return {
        text: [
          made.length ? `Cut out: ${made.map((a) => `${a.id} "${a.name}"`).join(', ')}.` : 'Everything was cut out already, so nothing had to be made.',
          `In front of the words now: ${inFront.map((c) => `${c.clipId} from ${c.start} to ${c.end} s`).join(', ')}.`,
          ...failed.map(({ name, reason }) => `"${name}" could not be made. ${failure(reason)}`),
          missing.length ? `The words are still in front from ${missing.map((m) => `${m.start} to ${m.end} s`).join(' and from ')}.` : 'Look at a frame in the middle of it: the words should still be readable.',
        ].join('\n'),
        clipIds: [clipId, ...inFront.map((c) => c.clipId)], at: inFront[0]!.start,
      };
    },
  }),
  tool({
    name: 'find_covers',
    description:
      'Looks through the open sequence for frames that would work as its cover, also called thumbnail: sharp, with an open face or the product large, away from cuts and fades, with a calm place for words. Shows you up to six different ones without the texts of the video, says what speaks for and against each, and names the place where words fit. Free, changes nothing, takes some seconds. Then choose with your own eyes: the frame that makes somebody stop and that fits what the video promises. Give its time and the x, y and width of the place to set_cover, with three to six words that say more than the picture does, and check the result with look_at_cover.',
    input: z.object({ page: z.number().int().min(1).max(3).default(1).describe('2 and 3 show others, when none of the first will do.') }),
    title: () => 'Looking for a cover',
    async run({ page }, { signal }) {
      const seq = getSequence();
      const { offers: all, blind } = knownCovers(seq) ?? (await findCovers({ signal, progress: () => {} }));
      const offers = all.slice((page - 1) * COVERS, page * COVERS);
      if (!offers.length) return `There are only ${all.length} moments that work, and you have seen them.`;
      const fps = exactFps(seq.fps);
      const { frame: _first, ...scene } = coverScene(getProject(), seq.id, { at: 0 });
      const picture = await contactSheet({ ...scene, mediaUrl, frames: offers.map((o) => o.frame), ...grid(offers.length, seq.width / seq.height), signal });
      return {
        text: [
          `${offers.length} moments of "${seq.name}"${all.length > page * COVERS ? `, and ${all.length - page * COVERS} more after these` : ''}. The best first; in the picture left to right, top to bottom.`,
          ...offers.map((offer, i) => `${i + 1}. ${asLine(offer, fps)}`),
          blind ? `Nobody could look for faces, so see for yourself whether eyes are open. ${blind}` : '',
        ].filter(Boolean).join('\n'),
        pictures: [picture], at: offers[0]!.frame / fps,
      };
    },
  }),
  tool({
    name: 'look_at_cover',
    changes: true,
    description:
      'Shows you the cover of the open sequence as the export will write it, words included. Use it after set_cover: the words must be readable when the picture is as small as a stamp, and must not cover the face or the product. With keep=true the picture is also put into the media library as a JPG, when the person wants the cover as a file or wants to use it elsewhere.',
    input: z.object({ keep: z.boolean().default(false).describe('Also saves it as a picture in the media library.') }),
    title: ({ keep }) => (keep ? 'Saving the cover as a picture' : 'Looking at the cover'),
    async run({ keep }, { signal }) {
      const { id: sequenceId, name, cover, fps, width, height } = getSequence();
      if (!cover) throw new ApiFailure('invalid', `"${name}" has no cover yet.`, 'Call find_covers, then set_cover.', 422);
      if (cover.gone) throw new ApiFailure('invalid', 'The moment this cover showed was cut out of the video.', 'Call find_covers and give set_cover another moment. The words are kept.', 422);
      const kept = keep ? await keepCover(cover) : null;
      return {
        text: `The cover of "${name}", ${width}x${height}.${kept ? ` Saved in the media library as ${kept.id} "${kept.name}".` : ''} The export writes it beside the video.`,
        pictures: [await coverPicture(getProject(), sequenceId, cover, { signal })], at: cover.at / exactFps(fps),
      };
    },
  }),
];
