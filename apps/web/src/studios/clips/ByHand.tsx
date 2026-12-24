import type { Asset } from '@cutroom/core';
import { Flag, Pause, Play } from 'lucide-react';
import { useProject } from '../../state/project';
import { Button, IconButton } from '../../ui';
import { useCutOf } from './cuts';
import { mark } from './edits';
import { fromHere } from './moments';
import { Overview } from './Overview';
import { toggleStage, useStage } from './playback';
import { StageTime } from './SourcePlayer';
import css from './source.module.css';

/** Marks moments on the recording itself, where there are no words to mark them by: by dragging over it, or from the voice on while it plays. */
export function ByHand({ asset }: { asset: Asset }) {
  const playing = useStage((s) => s.playing);
  const recipe = useProject((p) => p.clip.recipe);
  const cut = useCutOf(asset);
  const markFrom = (seconds: number) => {
    const { start, end } = fromHere(seconds, recipe, asset.duration);
    mark(asset.id, start, end, '', []);
  };
  return (
    <div className={css.byHand}>
      <div className={css.controls}>
        <IconButton label={playing ? 'Pause' : 'Play the recording'} variant="secondary" icon={playing ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />} onClick={() => toggleStage(cut?.toPlay)} />
        <StageTime of={asset.duration} />
        <Button disabled={!asset.duration} icon={<Flag size={13} />} onClick={() => markFrom(useStage.getState().time)}>Mark from here</Button>
      </div>
      <Overview asset={asset} onMark={({ start, end }) => mark(asset.id, start, end, '', [])} />
      <p>Drag over the recording to mark a moment. Or play it, and press "Mark from here" where one begins. Both ends can be moved afterwards.</p>
    </div>
  );
}
