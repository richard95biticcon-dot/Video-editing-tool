/** The way from where the free means end to what the AI can do with a clip. */
import type { Clip } from '@cutroom/core';
import { Sparkles } from 'lucide-react';
import { CHANGES, emptyAround, type Change } from '../../ai/beyond';
import { canMake } from '../../ai/generate';
import { select, useProject, useSequence } from '../../state/project';
import { setView } from '../../state/view';
import { Button } from '../../ui';
import css from './making.module.css';
import { openSection, Part } from './section';

/** Shows a recording or a picture, and so can be changed like this. */
export const canAsk = ({ kind, assetId }: Clip): boolean => !!assetId && (kind === 'video' || kind === 'image');
export const canChange = ({ kind }: Clip, change: Change): boolean => canMake(CHANGES[change][kind === 'image' ? 'image' : 'video']);

/** Brings somebody to where a clip is changed like this, or to where it says which key that takes. */
export function askChange(clip: Clip, change: Change): void {
  select([clip.id]);
  setView({ rightTab: 'inspector' });
  openSection('ai');
  openSection(canChange(clip, change) ? `ai.${change}` : 'ai', true);
}

function Door({ clip, change, words, about, children }: { clip: Clip; change: Change; words: string; about: string; children: string }) {
  return (
    <Part words={words} className={css.door}>
      <p className={css.why}>{about}</p>
      <Button size="sm" variant="aiSoft" icon={<Sparkles size={12} />} onClick={() => askChange(clip, change)}>{children}</Button>
    </Part>
  );
}

/** For a clip that leaves a part of its frame empty when all of it is shown. */
export function WiderDoor({ clips: [clip, ...more] }: { clips: Clip[] }) {
  const asset = useProject((p) => p.assets[clip?.assetId ?? '']);
  const gap = useSequence((seq) => !!clip && !!asset && canAsk(clip) && !!emptyAround(clip, asset, seq));
  return clip && gap && !more.length ? <Door clip={clip} change="wider" words="outpaint extend expand uncrop ai generative" about="Or more of the scene, painted around it.">Paint the rest…</Door> : null;
}

/** Where something can only be hidden or repaired. */
export function EraseDoor({ clips: [clip, ...more], about }: { clips: Clip[]; about: string }) {
  return clip && canAsk(clip) && !more.length ? <Door clip={clip} change="erase" words="remove object erase inpaint person logo clean plate ai generative" about={about}>Take it out…</Door> : null;
}
