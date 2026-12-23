/** More of the scene around a picture that does not have the shape of its frame, painted by the AI. */
import { beyond, hasPlaces, type Asset, type Beyond, type Clip, type ModelInfo } from '@cutroom/core';
import { useCallback, useMemo } from 'react';
import { emptyAround, HELD, isAble, secondsOf, shapeFor, SUFFIX, takesAll, told, tooLong } from '../../ai/beyond';
import { useModels, type Made, type MakeRequest } from '../../ai/generate';
import { priceTag, Still, useModel, useStills } from '../../kit';
import { useSequence } from '../../state/project';
import { groundFor } from './clips';
import { MakeForm, type Words } from './MakeForm';
import css from './making.module.css';
import { swapIn, swapWhenMade } from './remake';
import { aimAt, nameAfter } from './requests';
import { Group, Part } from './section';
import own from './wider.module.css';
import type { TaskProps } from './WithAi';

const MORE = 'The same place goes on in the same light, with nobody and nothing new in it.';
const PLAIN = 'A calm, plain continuation of the background, out of focus, with room for words.';
const WORDS: Record<Beyond['sides'], Words> = {
  'above and below': {
    label: 'What belongs above and below', example: 'More of the counter below, a plain wall above.',
    ideas: [['More of the same', MORE], ['Inside', 'More of the floor below, more of the wall and the ceiling above, in the same light.'], ['Outside', 'Open sky above, more of the ground below, in the same light.'], ['Plain', PLAIN]],
  },
  'left and right': {
    label: 'What belongs on both sides', example: 'The kitchen goes on to both sides.',
    ideas: [['More of the same', MORE], ['Inside', 'The room goes on to both sides, with its walls and furniture, in the same light.'], ['Outside', 'The street goes on to both sides, in the same light.'], ['Plain', PLAIN]],
  },
};

export function Wider({ task: { id, title, words, about, action }, capability, clip, asset }: TaskProps) {
  const seq = useSequence((s) => s);
  const ground = groundFor(seq, clip);
  const gap = emptyAround(clip, asset, seq);
  const seconds = secondsOf(clip, asset, seq.fps);
  const fits = useCallback((model: ModelInfo) => isAble(model, 'wider') && takesAll(model, seconds), [seconds]);
  const fitting = useCallback((model: ModelInfo) => shapeFor('wider', model, clip, asset, seq), [clip.surface, asset, seq.width, seq.height]);
  const model = useModel(capability, null, fits);
  const long = tooLong(useModels(capability), 'wider', seconds);
  const still = asset.kind === 'image';
  const why = !gap ? `This ${still ? 'picture' : 'video'} has the shape of the frame, so nothing is missing at its edges.` : hasPlaces(clip) ? HELD : long;
  const complete = (request: MakeRequest) => aimAt(clip, asset, seq.fps, { ...told('wider', gap!.sides, request), name: nameAfter(clip.name, SUFFIX.wider), ...(asset.role ? { role: asset.role } : {}) });
  const note = ({ params }: MakeRequest) => {
    const [width = 0, height = 0] = String(params?.aspect).split(':').map(Number);
    return beyond({ width, height }, ground)?.sides === gap!.sides ? 'This model has no shape as long as that of your frame, so a little of what was there is cut off.' : null;
  };
  return (
    <Group id={`ai.${id}`} title={title} words={words} about={about} summary={why ? undefined : model ? priceTag(model) : undefined}>
      <Part className={css.form}>
        <p className={css.about}>{about}</p>
        {why ? <p className={css.why}>{why}</p> : (
          <>
            <Sketch clip={clip} asset={asset} shape={ground.width / ground.height} gap={gap!} />
            <MakeForm
              id={`${id} ${asset.kind} ${gap!.sides}`} target={clip.id} capability={capability} words={(m) => (m.needsPrompt ? WORDS[gap!.sides] : undefined)} start={{ prompt: MORE }} fits={fits} fitting={fitting} omit={['aspect']}
              complete={complete} note={note} action={action} onMade={(made: Made) => swapWhenMade(made, (result) => swapIn(clip.id, asset, result, true))}
            >
              {still && <p className={css.why}>The whole picture is drawn anew, so look closely at faces and labels afterwards.</p>}
            </MakeForm>
          </>
        )}
      </Part>
    </Group>
  );
}

/** The frame, with all of the picture in it. What is painted is violet. */
function Sketch({ clip, asset, shape, gap: { sides, share } }: { clip: Clip; asset: Asset; shape: number; gap: Beyond }) {
  const [first] = useStills(asset, useMemo(() => [clip.sourceIn], [clip.sourceIn]), 320);
  return (
    <figure className={own.sketch}>
      <div style={{ aspectRatio: shape }}><Still image={first} /></div>
      <figcaption>Painted {sides === 'above and below' ? sides : 'on both sides'}: {Math.round(share * 100)}% of the frame.{asset.kind === 'image' ? '' : ' The middle stays as it was filmed.'}</figcaption>
    </figure>
  );
}
