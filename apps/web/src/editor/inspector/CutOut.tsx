/** Cuts out what a clip shows: by itself, which finds people and what stands in front, or whatever somebody clicks on. What went wrong is corrected with more clicks. */
import { exactFps, type Asset, type ModelInfo } from '@cutroom/core';
import { useCallback, useMemo, useState } from 'react';
import { create } from 'zustand';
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
import { lineAround, swapEverywhere, swapIn, swapWhenMade, useStartedJob } from './remake';
import { aimAt, nameAfter } from './requests';
import { Group, Part } from './section';
import type { TaskProps } from './WithAi';

const WAYS = [{ value: 'auto', label: 'Automatic' }, { value: 'click', label: 'Click on it' }] as const;

/** What becomes of it. The menu of a clip leads here with either of them. */
const GOALS = [
  { value: 'alone', label: 'Cut out', title: 'What you want stays, and the rest becomes see-through' }, { value: 'line', label: 'Line around it', title: 'All of the picture stays, with a line around what you want, as on a sticker' },
] as const;
type Goal = (typeof GOALS)[number]['value'];
const useGoal = create<{ goal: Goal }>(() => ({ goal: 'alone' }));
export const aimFor = (goal: Goal): void => useGoal.setState({ goal });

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
  const { goal } = useGoal();
  const line = !before && goal === 'line';
  // A correction is for everything that shows the cut-out, because a clip that is left behind would keep what was wrong.
  const wide = before || (every && !line) ? all : null;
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
  const text = before ? 'Not quite right? Click on what is missing in a picture that is wrong. It is cut out again with all your clicks.'
    : line ? 'All of the picture stays, and a line goes around a person or a thing in it, as on a sticker.' : about;
  const put = (result: Asset) => (line ? lineAround(clip.id, result) : swapEverywhere(where, asset, result));
  return (
    <Group id={`ai.${id}`} title={before ? 'Correct the cut-out' : title} words={`${words} correct refine fix edge outline stroke contour sticker line around`} about={text} summary={job ? 'Being made' : model ? priceTag(model) : undefined}>
      <Part className={css.form}>
        {!before && <Segmented label="What becomes of it" value={goal} options={GOALS} onChange={aimFor} />}
        <p className={css.about}>{text}</p>
        {both && <Segmented label="How to say what stays" value={way} options={WAYS} onChange={setWay} />}
        <MakeForm
          key={`${asset.id} ${form}`} id={form} target={clip.id} capability={capability} fits={fits} picture={source} shown={{ clips: wide ? [clip, ...clips.filter((c) => c.id !== clip.id)] : [clip], now: before ? asset : undefined }}
          points={before?.points} complete={complete} note={note} action={before ? 'Cut it out again' : line ? 'Put a line around it' : action} onMade={(made: Made) => swapWhenMade(made, put)}
        >
          {!before && !line && all && <Toggle label={`All ${clips.length} clips of this recording`} about={`One cut-out from the first to the last of them, ${clock(all.to - all.from)} long.`} checked={every} onChange={setEvery} />}
        </MakeForm>
        {!film && (
          <div className={css.ideas}>
            <button type="button" title="Free, on this computer" onClick={() => void openCutOut(asset.id).then((made) => made && (line ? lineAround(clip.id, made) : swapIn(clip.id, asset, made)))}>Choose what stays by hand</button>
          </div>
        )}
      </Part>
    </Group>
  );
}
