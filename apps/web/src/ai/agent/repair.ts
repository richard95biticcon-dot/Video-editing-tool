/** Tools that mend what is there instead of making it again: other words for the spoken ones, and a mouth that says them. */
import { findClip, positionOf, timelineWords, type TimelineWord } from '@cutroom/core';
import { z } from 'zod';
import { api, ApiFailure } from '../../lib/api';
import { getProject, getSequence, useProjectStore } from '../../state/project';
import { fittingSettings } from '../fitting';
import { make, makeMany, pickModel } from '../generate';
import { mouthsUnder, type Mouth } from '../mouths';
import { layAnew, layMouth, mouthRequest, sayAnew, speaksAs, voiceFor, voiceRequest, type VoiceChoice } from '../repair';
import { failure, REFUSED } from './making';
import { id, short, tool } from './tool';

const word = z.number().int().min(0);
const time = (seconds: number): string => seconds.toFixed(2);
const stretch = ({ clipId, at, duration }: Mouth): string => `${clipId} from ${time(at)} to ${time(at + duration)} s`;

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
    const voice = (await api.voices()).find((v) => v.id === voiceId);
    const found = voice && speaksAs(voice, modelId);
    if (!found) throw new ApiFailure('not_found', `The voice "${voiceId}" cannot be used${modelId ? ` with ${modelId}` : ''}.`, 'Take one from get_voices.', 404);
    return found;
  }
  const known = voiceFor(getProject(), speaker);
  if (known && (!modelId || known.modelId === modelId)) return known;
  const model = pickModel('voiceover', modelId);
  return { modelId: model.id, params: fittingSettings(model) };
}

export const repairTools = [
  tool({
    name: 'respeak',
    changes: true,
    description:
      'Says something else in place of words on the open timeline, without recording again: a wrong name, price or claim, a slip of the tongue. A voice speaks the new words, and they take the place of the old ones, as loud as those and with the sound of the same room. Words that take longer are spoken a little faster, then the timeline makes room; captions, transcript and everything behind them follow. Uses the voice that spoke for this person the last time. To sound like the person in the recording their own voice has to be copied, which only the person can do, under Generate, because its owner has to agree. The mouth in the picture still says the old words, and the answer says where.',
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
