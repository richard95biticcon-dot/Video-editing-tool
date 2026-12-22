/** Asks the person to film something. Nobody else can press Record, so the call waits for them. */
import { z } from 'zod';
import { ApiFailure } from '../../lib/api';
import { plural } from '../../lib/format';
import { choose, isRecorderOpen, openRecorder, type Kept } from '../../record';
import { getSequence } from '../../state/project';
import { findCard } from '../../studios/ads/media/card';
import { filmLines, type Filmed } from '../../studios/ads/media/film';
import { id, tool } from './tool';

const NOTHING = 'The person closed the window without keeping a take.';

const onCard = ({ card, asset, speaks }: Filmed): string => `- ${card.name}: "${asset.name}" (${asset.id}), ${asset.duration.toFixed(1)}s, ${speaks ? 'says the line itself' : 'without speech'}`;
const inLibrary = ({ files }: Kept): string => `- ${Object.entries(files).map(([what, asset]) => `${what}: "${asset.name}" (${asset.id}), ${asset.duration.toFixed(1)}s, ${asset.hasAudio ? 'with' : 'without'} sound`).join('; recorded together with ')}`;

function cardsOf(ids: string[]) {
  const cards = ids.map((cardId) => findCard(cardId) ?? cardId);
  const missing = cards.find((card) => typeof card === 'string');
  if (missing) throw new ApiFailure('not_found', `There is no hook or beat "${missing as string}".`, 'get_studio lists their ids.', 404);
  return cards.filter((card) => typeof card !== 'string');
}

export const recordingTools = [
  tool({
    name: 'open_recorder',
    description:
      'Opens the recording window for the person: their camera, their screen, or both at once, with the microphone and a prompter that shows the words to say. They record, watch the take, keep it or do it again; you can neither turn on the camera nor press Record. The call waits until they close the window and lists what they kept. Use it when they want to film themselves or show something on their screen, and when an ad needs a real person or a real screen. For lines of an ad give the ids of hooks and beats as cardIds: each take they keep goes onto its hook or beat with its own sound. Anything else goes to the library, for you to put on the timeline with add_clip, or with add_recording when camera and screen were recorded together.',
    input: z.object({
      cardIds: z.array(id).min(1).max(40).optional().describe('Hooks and beats to film, in this order. Their spoken lines are on the prompter.'),
      words: z.string().max(20_000).optional().describe('What the person should say, for the prompter. Not together with cardIds.'),
      source: z.enum(['camera', 'screen', 'both']).optional().describe('Leave it out and they choose. "both" makes two files and does not work with cardIds.'),
    }),
    changes: true,
    title: ({ cardIds }) => (cardIds ? `Filming ${plural(cardIds.length, 'line')} with you` : 'Recording with you'),
    async run({ cardIds, words, source }, { how, signal, outside }) {
      if (isRecorderOpen()) throw new ApiFailure('invalid', 'The recording window is open already.', 'Wait until the person has closed it.', 409);
      const cards = cardIds && cardsOf(cardIds);
      if (source) choose({ source });
      const openedBy = outside?.client ?? 'The copilot';
      outside?.waitsFor('the recording window is open, and only they can press Record');
      const stopped = new Promise<never>((_, reject) => signal.addEventListener('abort', () => reject(signal.reason as Error), { once: true }));
      if (cards) {
        const filmed = await Promise.race([filmLines(cards, { how, openedBy }), stopped]);
        const next = filmed.some((f) => f.speaks) ? '\nCall transcribe for the takes with speech before you build the ads: the captions come from their words.' : '';
        return filmed.length ? `Filmed, and on their cards:\n${filmed.map(onCard).join('\n')}${next}` : NOTHING;
      }
      const { width, height } = getSequence();
      const kept = await Promise.race([openRecorder({ title: 'Record', both: true, shape: width / height, openedBy, ...(words ? { text: words } : {}) }), stopped]);
      return kept.length ? `Kept, and in the library:\n${kept.map(inLibrary).join('\n')}` : NOTHING;
    },
  }),
];
