/** Cuts out what a clip shows: by itself, which finds people and what stands in front, or whatever somebody clicks on. What went wrong is corrected with more clicks. */
import { exactFps, type ModelInfo } from '@cutroom/core';
import { useCallback, useMemo, useState } from 'react';
import { clickedOut, nextName, partFor } from '../../ai/cutOut';
import { takesClicks, useModels, type Made, type MakeRequest } from '../../ai/generate';
import { filmsOf, stretchOf } from '../../ai/newSound';
import { priceTag, useModel } from '../../kit';
import { clock } from '../../lib/format';
import { openCutOut } from '../../local/cutout';
import { useProject, useSequence } from '../../state/project';
import { Segmented, Toggle } from '../../ui';
import { MakeForm } from './MakeForm';
import css from './making.module.css';
import { swapEverywhere, swapIn, swapWhenMade, useStartedJob } from './remake';
import { aimAt, nameAfter } from './requests';
import { Group, Part } from './section';
import type { TaskProps } from './WithAi';

const WAYS = [{ value: 'auto', label: 'Automatic' }, { value: 'click', label: 'Click on it' }] as const;

export function CutOut({ task: { id, title, words, about, action, suffix, role }, capability, clip, asset }: TaskProps) {
  const seq = useSequence((s) => s);
  const assets = useProject((p) => p.assets);
  const fps = exactFps(seq.fps);
  const before = useMemo(() => clickedOut(asset, assets), [asset, assets]);
  const source = before?.source ?? asset;
  const models = useModels(capability).filter((m) => m.available);
  const both = !before && models.some(takesClicks) && !models.every(takesClicks);
  const [way, setWay] = useState<'auto' | 'click'>('auto');
  const click = both ? way === 'click' : models.some(takesClicks);
  const fits = useCallback((model: ModelInfo) => takesClicks(model) === click, [click]);
  const model = useModel(capability, null, fits);
  const [every, setEvery] = useState(false);
  const film = source.kind === 'video';
  const clips = useMemo(() => (film ? filmsOf(seq, asset.id) : []), [film, seq, asset.id]);
  const all = clips.length > 1 ? stretchOf(clips, fps) : null;
  // A correction is for everything that shows the cut-out, because a clip that is left behind would keep what was wrong.
  const wide = before || every ? all : null;
  const form = `${id} ${click ? 'click' : 'auto'}`;
  const job = useStartedJob(`${clip.id} ${form}`);

  const complete = (request: MakeRequest): MakeRequest => {
    const named = { ...request, name: before ? nextName(asset.name) : nameAfter(clip.name, suffix), ...(role ? { role } : {}) };
    if (!film) return aimAt(clip, source, fps, named);
    const free = !!models.find((m) => m.id === request.modelId)?.inBrowser;
    return aimAt(clip, source, fps, { ...named, params: { ...request.params, ...partFor(source, wide ?? stretchOf([clip], fps), String(request.params?.points ?? ''), free, before?.part) } });
  };
  const note = ({ modelId }: MakeRequest) => (modelId === 'local/person-matte' ? 'This one knows people only. To keep a product, a pet or anything else, click on it.' : null);
  const where = wide ? { ...wide, fps, on: seq.id } : { clipId: clip.id };
  const text = before ? 'Not quite right? Click on what is missing in a picture that is wrong. It is cut out again with all your clicks.' : about;
  return (
    <Group id={`ai.${id}`} title={before ? 'Correct the cut-out' : title} words={`${words} correct refine fix edge`} about={text} summary={job ? 'Being made' : model ? priceTag(model) : undefined}>
      <Part className={css.form}>
        <p className={css.about}>{text}</p>
        {both && <Segmented label="How to say what stays" value={way} options={WAYS} onChange={setWay} />}
        <MakeForm
          key={`${asset.id} ${form}`} id={form} target={clip.id} capability={capability} fits={fits} picture={source} shown={{ clips: wide ? [clip, ...clips.filter((c) => c.id !== clip.id)] : [clip], now: before ? asset : undefined }}
          points={before?.points} complete={complete} note={note} action={before ? 'Cut it out again' : action} onMade={(made: Made) => swapWhenMade(made, (result) => swapEverywhere(where, asset, result))}
        >
          {!before && all && <Toggle label={`All ${clips.length} clips of this recording`} about={`One cut-out from the first to the last of them, ${clock(all.to - all.from)} long.`} checked={every} onChange={setEvery} />}
        </MakeForm>
        {!film && (
          <div className={css.ideas}>
            <button type="button" title="Free, on this computer" onClick={() => void openCutOut(asset.id).then((made) => made && swapIn(clip.id, asset, made))}>Choose what stays by hand</button>
          </div>
        )}
      </Part>
    </Group>
  );
}
