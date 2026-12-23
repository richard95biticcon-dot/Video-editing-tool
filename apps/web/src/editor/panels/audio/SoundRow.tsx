import type { Asset } from '@cutroom/core';
import { Play, Plus, Sparkles, Square } from 'lucide-react';
import type { ReactNode } from 'react';
import { endDrag, startDrag } from '../../../lib/drag';
import { clock } from '../../../lib/format';
import { audition, useAudition } from '../../../state/audition';
import { IconButton } from '../../../ui';
import { addToTimeline } from '../../actions';
import css from './audio.module.css';

/** A sound of the library: listen to it, add it at the playhead, or drag it to where it belongs. */
export function SoundRow({ asset, children }: { asset: Asset; children?: ReactNode }) {
  const playing = useAudition((s) => s.id === asset.id);
  const ready = asset.duration > 0 && asset.status !== 'error' && asset.status !== 'offline';
  return (
    <li className={css.sound} draggable={ready} onDragStart={(e) => startDrag(e, { type: 'assets', ids: [asset.id] }, asset.name)} onDragEnd={endDrag}>
      <IconButton size="sm" label={playing ? 'Stop' : `Listen to ${asset.name}`} icon={playing ? <Square size={11} fill="currentColor" /> : <Play size={12} fill="currentColor" />} on={playing} disabled={!ready} onClick={() => audition(asset)} />
      <span title={asset.name}>{asset.name}</span>
      {asset.ai && asset.ai.provider !== 'local' && <Sparkles className={css.ai} size={11} aria-label="Made by AI" />}
      <small>{ready ? clock(asset.duration) : asset.status === 'error' ? 'Damaged' : asset.status === 'offline' ? 'Missing' : 'Coming'}</small>
      {children}
      <IconButton size="sm" label="Add at the playhead" icon={<Plus size={14} />} disabled={!ready} onClick={() => addToTimeline([asset.id])} />
    </li>
  );
}
