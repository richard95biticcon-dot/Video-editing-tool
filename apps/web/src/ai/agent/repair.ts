/** Tools that mend what is there instead of making it again: other words for the spoken ones, a mouth that says them, and a new shot for the seconds that went wrong. */
import { exactFps, findClip, flawIn, mendFor, positionOf, timelineWords, type ModelInfo, type TimelineWord } from '@cutroom/core';
import { z } from 'zod';
import { api, ApiFailure } from '../../lib/api';
import { plural } from '../../lib/format';
import { getProject, getSequence, useProjectStore } from '../../state/project';
import { fittingSettings } from '../fitting';
import { make, makeMany, modelsFor, pickModel, type MakeRequest } from '../generate';
import { canMend, mendRequest, mendSettings, pace, sharpnessOf, wordsOf } from '../mends';
import { mouthsUnder, type Mouth } from '../mouths';
import { layAnew, layMend, layMouth, mouthRequest, sayAnew, speaksAs, voiceFor, voiceRequest, withPictures, type VoiceChoice } from '../repair';
import { failure, REFUSED } from './making';
import { id, short, tool } from './tool';

const word = z.number().int().min(0);
const time = (seconds: number): string => seconds.toFixed(2);
const stretch = ({ clipId, at, duration }: Pick<Mouth, 'clipId' | 'at' | 'duration'>): string => `${clipId} from ${time(at)} to ${time(at + duration)} s`;

/** Words by the numbers get_transcript gives them, as they are on the open timeline now. */
function spanOf({ assetId, from, to, clipId = '' }: { assetId: string; from: number; to: number; clipId?: string | undefined }): { words: TimelineWord[]; from: number; to: number } {
  const words = timelineWords(getProject(), getSequence(), useProjectStore.getState().transcripts);
  const [first, last] = [from, to].map((n) => positionOf(words, { clipId, assetId, word: n })) as [number, number];
  if (first < 0 || last < first) throw new ApiFailure('not_found', 'Those words are not on the open timeline.', 'Read get_transcript with wordNumbers and without assetId, and use the numbers from there.', 404);
  return { words, from: first, to: last };
}

/** The voice that was asked for, else the one that spoke for this person before. */
async function choose(speaker: string | undefined, modelId: string | undefined, voiceId: string | undefined): Promise<VoiceChoice> {
  if (voiceId) {
    const voice = (await api.voices(undefined, getProject().id)).find((v) => v.id === voiceId);
    const found = voice && speaksAs(voice, modelId);
    if (!found) throw new ApiFailure('not_found', `The voice "${voiceId}" cannot be used${modelId ? ` with ${modelId}` : ''}.`, 'Take one from get_voices.', 404);
    return found;
  }
  const known = voiceFor(getProject(), speaker);
  if (known && (!modelId || known.modelId === modelId)) return known;
  const model = pickModel('voiceover', modelId);
  return { modelId: model.id, params: fittingSettings(model) };
}

/** The model that was asked for, else the favourite among those that can film this. */
export function filmer(fits: (model: ModelInfo) => boolean, modelId: string | undefined, instead: string): ModelInfo {
  const able = modelsFor('image-to-video').filter(fits);
  const model = modelId ? able.find((m) => m.id === modelId) : able[0];
  if (model) return pickModel('image-to-video', model.id);
  throw new ApiFailure('unsupported', `${modelId ?? 'Nothing here'} cannot film this. It takes no picture to end with, or not the shape of this footage.`, able.length ? `Use one of: ${able.map((m) => m.id).join(', ')}.` : instead, 404);
}

export const repairTools = [
  tool({
    name: 'respeak',
    changes: true,
    description:
      'Says something else in place of words on the open timeline, without recording again: a wrong name, price or claim, a slip of the tongue, or the same words in another voice. A voice speaks the new words, and they take the place of the old ones, as loud as those and with the sound of the same room. Words that take longer are spoken a little faster, then the timeline makes room; captions, transcript and everything behind them follow. Uses the voice that spoke for this person the last time. To sound like the person in the recording their own voice has to be copied, which only the person can do, under Generate, because its owner has to agree. The mouth in the picture still says the old words, and the answer says where.',
    input: z.object({
      assetId: id.describe('The recording the old words are in.'),
      from: word.describe('First word that is replaced, by its number from get_transcript.'),
      to: word.describe('Last one, inclusive.'),
      text: z.string().trim().min(1).max(2000).describe('Only what is said in their place. The rest of the sentence is added where it has to be spoken as well.'),
      wholeSentence: z.boolean().optional().describe('Speak the whole sentence again. Left out: when a few words alone would sound cut in.'),
      voiceId: z.string().optional().describe('From get_voices.'),
      modelId: z.string().optional().describe('A voiceover model from get_models.'),
      clipId: id.optional().describe('Only when the same words are on the timeline more than once.'),
    }),
    title: ({ text }) => `Saying "${short(text, 36)}" instead`,
    async run({ text, wholeSentence, voiceId, modelId, ...given }, { signal, approve, how }) {
      const { words, ...span } = spanOf(given);
      const said = findClip(getSequence(), words[span.from]!.clipId)?.clip;
      if (said?.line) throw new ApiFailure('invalid', 'These words are a line of a translation.', `Use correct_translation for ${said.id} and give all of the line. It says "${said.line.text}" now.`, 422);
      const anew = sayAnew(words, span, text, wholeSentence);
      const made = await make(voiceRequest(anew, await choose(anew.speaker, modelId, voiceId)), { signal, approve, quiet: true });
      if (!made) return REFUSED;
      const done = await layAnew(anew, await made.done, { run: how, signal });
      const { clipId, start, end, speed, by, pictureIds } = done!.output;
      const mouths = mouthsUnder(getProject(), clipId, pictureIds);
      return {
        text: [
          `${anew.speaker ?? 'A voice'} says "${anew.text}" from ${time(start)} to ${time(end)} s now, on ${clipId}${speed > 1 ? `, ${speed} times as fast as it was spoken` : ''}.`,
          ...done!.notes,
          by !== 0 && `Everything behind it moved by ${time(by)} s, so times you read before are no longer right.`,
          !done!.measured && 'It could not be measured how loud it is next to the old words, so ask the person to listen.',
          mouths.length > 0 && `The mouth still says the old words in ${mouths.map(stretch).join(' and ')}. Offer b-roll over it, or match_mouth for ${clipId}.`,
        ].filter(Boolean).join(' '),
        clipIds: [clipId], at: start,
      };
    },
  }),

  tool({
    name: 'remake_stretch',
    changes: true,
    description:
      'Films only the bad seconds of a clip again and leaves the rest as it is: a hand or face that melts in an AI shot, a flash, a slip of the camera. The last good picture before the stretch and the first good one behind it go to a model that films from the one to the other, and the new shot lies exactly over the stretch, without sound, on the track above. Find the ends with look first: every bad picture has to be inside, or the fault is carried on into the new shot. It takes its place by itself when it is ready, so go on working. For all of a clip use remake_clip.',
    input: z.object({
      clipId: id,
      from: z.number().min(0).describe('Where it goes wrong, timeline seconds.'),
      to: z.number().min(0).describe('Where it is good again.'),
      prompt: z.string().trim().max(2000).optional().describe('What happens in these seconds. Left out: the words the clip was made from.'),
      modelId: z.string().optional().describe('An image-to-video model from get_models that takes an endImage.'),
    }),
    title: ({ from, to }) => `Making ${plural(Number((to - from).toFixed(1)), 'second')} of a clip again`,
    async run({ clipId, from, to, prompt, modelId }, { signal, approve, how }) {
      const seq = getSequence();
      const { assets } = getProject();
      const clip = findClip(seq, clipId)?.clip;
      const footage = assets[clip?.assetId ?? ''];
      if (!clip || footage?.kind !== 'video') throw new ApiFailure('not_found', `"${clipId}" is not a clip with footage on the open timeline.`, 'Take ids from get_timeline.', 404);
      const [start, end] = [from, to].map((seconds) => Math.round(seconds * exactFps(seq.fps))) as [number, number];
      const mend = mendFor(seq, clipId, start, end);
      if (!mend) throw new ApiFailure('invalid', 'No good picture is left to go on from.', `The clip runs from ${time(clip.start / exactFps(seq.fps))} to ${time((clip.start + clip.duration) / exactFps(seq.fps))} s and must not stand still. Leave a part of it at one end at least, or use remake_clip for all of it.`, 422);
      const model = filmer((m) => canMend(m, footage), modelId, 'Lay b-roll over the stretch, or cut it out.');
      const request: MakeRequest = { modelId: model.id, prompt: prompt ?? wordsOf(footage, assets), params: mendSettings(model, footage, mend, sharpnessOf(footage, seq)), ...mendRequest(footage, mend) };
      const made = await make(request, { signal, approve, prepare: withPictures(footage, mend) });
      if (!made) return REFUSED;
      const laid = layMend(flawIn(clip, start, end, seq.fps), made, request, how);
      if (!laid) return `It is being made (job ${made.jobId}), but its clip is gone, so it only comes into the library.`;
      const { output, notes } = laid;
      return {
        text: [`${output.clipId} lies over ${stretch({ clipId, ...mend })} and shows the new shot as soon as it is ready (job ${made.jobId}). Until then the old picture is seen.`, pace(request, mend), ...notes].filter(Boolean).join(' '),
        clipIds: [output.clipId], at: mend.at,
      };
    },
  }),

  tool({
    name: 'match_mouth',
    changes: true,
    description:
      'Makes the mouth of whoever is seen say what a voice clip says, and lays that footage over the original, which stays underneath. For words that were spoken anew with respeak or in another language, where a face is large enough for it to show. It is paid by the second; b-roll over the words costs less and often looks better. Parts behind b-roll are left alone.',
    input: z.object({
      voiceClipId: id.describe('The clip with the new voice.'),
      clipIds: z.array(id).min(1).max(20).optional().describe('The pictures of whoever speaks. Left out: what is linked to the voice, else the main track under it.'),
      modelId: z.string().optional().describe('A lipsync model from get_models.'),
    }),
    title: () => 'Matching the mouth to the voice',
    async run({ voiceClipId, clipIds, modelId }, { signal, approve, how }) {
      if (!findClip(getSequence(), voiceClipId)?.clip.assetId) throw new ApiFailure('not_found', `There is no voice clip "${voiceClipId}" on the open timeline.`, 'Take ids from get_timeline.', 404);
      const mouths = mouthsUnder(getProject(), voiceClipId, clipIds);
      if (!mouths.length) return 'Nobody can be seen while this voice is heard, so there is no mouth to match.';
      const started = await makeMany('Match the mouth', mouths.map((m) => ({ ...mouthRequest(m), ...(modelId ? { modelId } : {}) })), { signal, approve, quiet: true });
      if (!started) return REFUSED;
      const laid: string[] = [];
      const lines = await Promise.all(started.map(async (one, i) => {
        const mouth = mouths[i]!;
        try {
          if (one.status === 'rejected') throw one.reason;
          const footage = await one.value.done;
          const done = layMouth(mouth, footage, how);
          if (!done) return `${footage.id} is in the library, but the clips it was made for are gone.`;
          laid.push(done.output.clipId);
          return [`${done.output.clipId} lies over ${stretch(mouth)}.`, ...done.notes].join(' ');
        } catch (error) {
          return `${stretch(mouth)}: not done. ${failure(error)}`;
        }
      }));
      return { text: lines.join('\n'), clipIds: laid, at: mouths[0]!.at };
    },
  }),
];
