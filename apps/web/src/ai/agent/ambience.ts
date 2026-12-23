/** A tool that lays the sound of a place under shots: one that is made from words, or one of the library. */
import { clipEnd, exactFps, findClip, type Clip, type ModelInfo } from '@cutroom/core';
import { z } from 'zod';
import { ApiFailure } from '../../lib/api';
import { getSequence, run as edit } from '../../state/project';
import { giveVersion } from '../../takes/clip';
import { backgroundRequest, backgroundSettings, layPlace, layUnder, makesBackground, ownBackground, PLACES, type PlaceName } from '../ambience';
import { make, modelsFor, pickModel, type MakeRequest } from '../generate';
import { REFUSED } from './making';
import { id, short, tool, type Answer } from './tool';

const FREE = 'Or lay one there that costs nothing: with place, or a sound of the library with assetId.';

/** The model that was asked for, else the favourite among those that make any sound there are words for. */
function maker(modelId: string | undefined): ModelInfo {
  const able = modelsFor('sound-effect').filter(makesBackground);
  const model = modelId ? able.find((m) => m.id === modelId) : able[0];
  if (model?.available) return pickModel('sound-effect', model.id);
  if (model) throw new ApiFailure('no_key', `${model.name} needs a key.`, `The person can add one in the settings. ${FREE}`, 401);
  throw new ApiFailure('unsupported', `${modelId ?? 'Nothing here'} cannot make a sound from words.`, [able.length && `Use one of: ${able.map((m) => m.id).join(', ')}.`, FREE].filter(Boolean).join(' '), 404);
}

/** Where a background lies now, and what else there is to say. */
function lies(clipId: string, ...more: (string | false)[]): Answer {
  const seq = getSequence();
  const { clip } = findClip(seq, clipId)!;
  const [from, to] = [clip.start, clipEnd(clip)].map((frame) => frame / exactFps(seq.fps)) as [number, number];
  return { text: [`"${clip.name}" (${clip.id}) lies under the shots from ${from.toFixed(2)} to ${to.toFixed(2)} s at ${clip.audio.volume} dB, and begins again whenever it is over.`, ...more].filter(Boolean).join(' '), clipIds: [clip.id], at: from };
}

export const ambienceTools = [
  tool({
    name: 'background_sound',
    changes: true,
    description:
      'Lays the quiet sound of a place under shots, from the beginning of the first to the end of the last one. Free with place (a quiet room, rain, wind, the sea) and with a file of the library; with prompt a model makes any other: a street, a forest, a café. It begins again whenever it is over, so one short sound is enough for a long scene. Look at the shots first and describe what one would hear standing there. When the person should choose, give them three that differ in what is heard, and wait. A sound that lies under exactly these shots already stays with the new one as another take. Any other that goes round there makes way for as long as these shots are. Not for music, and not for a sound that happens once.',
    input: z.object({
      clipIds: z.array(id).min(1).max(100).describe('The shots.'),
      place: z.enum(Object.keys(PLACES) as [PlaceName, ...PlaceName[]]).optional().describe('One that is made on this computer, free.'),
      assetId: id.optional().describe('Or a sound of the library.'),
      prompt: z.string().trim().min(1).max(1000).optional().describe('Or what makes the sound, how near it is, indoors or outdoors, how dense. Say that it is even from beginning to end. No music and no words that can be understood.'),
      name: z.string().trim().min(1).max(60).optional().describe('With prompt: two or three words for the library, such as "Street in the morning".'),
      modelId: z.string().optional().describe('With prompt: a sound-effect model from get_models that takes one.'),
      volume: z.number().min(-60).max(12).optional().describe('dB. Left out, it stays far below a voice.'),
    }),
    title: ({ place, name, prompt }) => `Background sound${place || name || prompt ? `: ${place ? PLACES[place] : short(name ?? prompt!, 36)}` : ''}`,
    async run({ clipIds, place, prompt, assetId, name, volume, modelId }, { signal, approve, how }) {
      if ([place, prompt, assetId].filter(Boolean).length !== 1) throw new ApiFailure('invalid', 'It needs one of place, assetId and prompt.', undefined, 422);
      const seq = getSequence();
      const shots = clipIds.map((clipId): Clip => {
        const found = findClip(seq, clipId);
        if (!found) throw new ApiFailure('not_found', `There is no clip "${clipId}" on the open timeline.`, 'Take ids from get_timeline.', 404);
        return found.clip;
      });
      const level = volume === undefined ? {} : { volume };
      const own = ownBackground(seq, shots);
      const stays = own !== null && 'The one from before stays with it as another take.';
      if (!prompt) {
        const laid = place ? await layPlace(clipIds, place, { ...how, ...level }) : layUnder(clipIds, { assetId: assetId!, ...level }, how);
        return laid ? lies(laid, stays) : 'Its shots are gone in the meantime, so it lies nowhere.';
      }
      const model = maker(modelId);
      const request: MakeRequest = { modelId: model.id, prompt, params: backgroundSettings(model, shots, seq.fps), ...backgroundRequest(prompt, name) };
      const made = await make(request, { signal, approve });
      if (!made) return REFUSED;
      if (own) {
        const sound = await made.done;
        const now = giveVersion(own.id, own.assetId!, sound.id, how);
        if (now === 'shown' && volume !== undefined) edit('set_audio', { clipIds: [own.id], volume }, how);
        return now ? lies(own.id, now === 'shown' ? stays : `${sound.id} is another take of it. Somebody chose a different one in the meantime, so it is not heard yet, see keep_take.`)
          : `The sound is in the library as ${sound.id}. The one it was made for is not on the timeline any more.`;
      }
      const laid = layUnder(clipIds, { making: { jobId: made.jobId, name: request.name! }, ...level }, how);
      return laid ? lies(laid, `It is heard as soon as it is ready (job ${made.jobId}).`, volume === undefined && 'Its level is set then, far below a voice.')
        : `The sound comes into the library (job ${made.jobId}). It has no place on the timeline, because its shots are gone.`;
    },
  }),
];
