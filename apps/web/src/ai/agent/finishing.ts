/** Tools for the finish of a video: words behind the person. */
import { z } from 'zod';
import { putBehind, withModel } from '../behind';
import { failure, REFUSED } from './making';
import { id, tool } from './tool';

const params = z.record(z.string(), z.union([z.string(), z.number(), z.boolean()]));

export const finishingTools = [
  tool({
    name: 'put_text_behind',
    changes: true,
    description:
      'Puts a title behind the person or the product in the picture below it: that is cut out for exactly the time of the title and laid in front of the words, in the same place with the same colour, and follows both from then on. Free with local/person-matte, which knows people only; the person is asked first when a model costs money. For big words behind a speaker or a product. Place the title so that the body covers part of the letters and they can still be read, never the whole of a word. Also use it when a title that stood behind somebody is said to be in front for some of its time. set_text_behind with behind=false brings the words to the front again.',
    input: z.object({
      clipId: id.describe('The title, over the clip it should go into.'),
      modelId: z.string().optional().describe('From get_models for remove-video-background, or remove-background when a still picture lies below. Left out: the first choice here.'),
      params: params.optional().describe('Settings of that model.'),
    }),
    title: () => 'Putting the words behind the picture',
    async run({ clipId, modelId, params }, { signal, approve, how }) {
      const done = await putBehind(clipId, withModel(modelId, params), { signal, approve, run: how });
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
];
