/** One thing goes out of a clip, and the place shows what is behind it. Named in a word, or clicked on in the first picture. */
import { beyond, offLength, type ModelInfo } from '@cutroom/core';
import { useCallback, useState } from 'react';
import { isAble, secondsOf, shapeFor, SUFFIX, takesAll, told, tooLong } from '../../ai/beyond';
import { needsClick, useModels, type Made, type MakeRequest } from '../../ai/generate';
import { priceTag, useModel } from '../../kit';
import { useSequence } from '../../state/project';
import { Segmented } from '../../ui';
import { MakeForm, type Words } from './MakeForm';
import css from './making.module.css';
import { swapIn, swapWhenMade } from './remake';
import { aimAt, nameAfter } from './requests';
import { Group, openSection, Part } from './section';
import type { TaskProps } from './WithAi';

const WORDS: Record<'image' | 'video', Words> = {
  video: { label: 'What should go', example: 'In a word or two: cup, cable, logo', ideas: ['Cable', 'Microphone', 'Logo', 'Sign'].map((name) => [name, name.toLowerCase()] as const) },
  image: { label: 'What should go', example: 'The cup on the left' },
};
const WAYS = [{ value: 'words', label: 'Name it' }, { value: 'click', label: 'Click on it' }] as const;

export function TakeOut({ task: { id, title, words, about, action }, capability, clip, asset }: TaskProps) {
  const seq = useSequence((s) => s);
  const [way, setWay] = useState<'words' | 'click'>('words');
  const seconds = secondsOf(clip, asset, seq.fps);
  const models = useModels(capability).filter((m) => m.available && isAble(m, 'erase'));
  const showable = models.some((m) => needsClick(m) && takesAll(m, seconds));
  const click = showable && way === 'click';
  const fits = useCallback((model: ModelInfo) => isAble(model, 'erase') && takesAll(model, seconds) && needsClick(model) === click, [seconds, click]);
  const fitting = useCallback((model: ModelInfo) => shapeFor('erase', model, clip, asset, seq), [asset]);
  const model = useModel(capability, null, fits);
  const long = tooLong(models, 'erase', seconds);
  /** One that would leave the rest alone, if the clip were not too long for it. */
  const careful = models.find((m) => offLength(m, seconds) === 'long');
  const complete = (request: MakeRequest) => aimAt(clip, asset, seq.fps, { ...told('erase', 'above and below', request), name: nameAfter(clip.name, SUFFIX.erase), ...(asset.role ? { role: asset.role } : {}) });
  const note = ({ params }: MakeRequest) => {
    const [width = 0, height = 0] = String(params?.aspect).split(':').map(Number);
    return height && beyond({ width, height }, asset) ? 'This model has no shape like that of your picture, so its edges will change too.' : null;
  };
  const cover = () => {
    openSection('seeing');
    openSection('seeing.follow', true);
  };
  return (
    <Group id={`ai.${id}`} title={title} words={words} about={about} summary={model ? priceTag(model) : undefined}>
      <Part className={css.form}>
        <p className={css.about}>{about}</p>
        {long ? <p className={css.why}>{long}</p> : (
          <>
            {showable && <Segmented label="How to say what should go" value={way} options={WAYS} onChange={setWay} />}
            <MakeForm
              key={`${asset.id} ${clip.sourceIn}`} id={`${id} ${asset.kind}`} target={clip.id} capability={capability} words={(m) => (m.needsPrompt ? WORDS[asset.kind === 'image' ? 'image' : 'video'] : undefined)} fits={fits} fitting={fitting} omit={['aspect']}
              picture={asset} goesAt={clip.sourceIn} complete={complete} note={note} action={action} onMade={(made: Made) => swapWhenMade(made, (result) => swapIn(clip.id, asset, result))}
            >
              {careful && <p className={css.why}>“{careful.name}” leaves the rest as it was filmed, but takes at most {Math.ceil(careful.limits!.length![1])} seconds. Split the clip to use it. Here the whole picture is drawn anew, so look closely at faces and labels afterwards.</p>}
              {asset.kind === 'image' && <p className={css.why}>The whole picture is drawn anew, so look closely at faces and labels afterwards.</p>}
            </MakeForm>
          </>
        )}
        <p className={css.why}>Free: hide it with a blur or a colour that goes along with it.</p>
        <div className={css.ideas}><button type="button" onClick={cover}>Follow it and hide it</button></div>
      </Part>
    </Group>
  );
}
