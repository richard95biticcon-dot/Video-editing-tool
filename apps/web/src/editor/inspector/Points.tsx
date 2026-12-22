import type { Asset } from '@cutroom/core';
import { X } from 'lucide-react';
import type { MouseEvent } from 'react';
import { parsePoints } from '../../ai/generate';
import { Thumb } from '../../kit';
import { Button } from '../../ui';
import css from './making.module.css';

const TALLEST = 300;

/** A picture to click on: what should stay, and with Alt or the right button what should go. */
export function Points({ asset, value, onChange }: { asset: Asset; value: string; onChange: (points: string) => void }) {
  const ratio = (asset.width || 1) / (asset.height || 1);
  const click = (event: MouseEvent<HTMLDivElement>) => {
    event.preventDefault();
    const box = event.currentTarget.getBoundingClientRect();
    const at = [(event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height].map((n) => n.toFixed(3)).join();
    onChange([value, `${event.altKey || event.type === 'contextmenu' ? '-' : ''}${at}`].filter(Boolean).join('; '));
  };
  return (
    <>
      <div className={css.points} style={{ aspectRatio: ratio, maxWidth: TALLEST * ratio }} onClick={click} onContextMenu={click}>
        <Thumb asset={asset} fit="contain" badge={false} scrub={false} />
        {parsePoints(value).map((p, i) => <i key={i} data-out={!p.keep || undefined} style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }} />)}
      </div>
      <p className={css.why}>{value ? 'Alt+click on what should go.' : 'Click on what should stay.'} {value && <Button size="sm" variant="ghost" icon={<X size={12} />} onClick={() => onChange('')}>Start again</Button>}</p>
    </>
  );
}
