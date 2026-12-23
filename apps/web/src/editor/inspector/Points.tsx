import { clicksIn, type Asset } from '@cutroom/core';
import { X } from 'lucide-react';
import { useMemo, type MouseEvent } from 'react';
import { Still, Thumb, useStills } from '../../kit';
import { Button } from '../../ui';
import css from './making.module.css';

/** All of it has to be seen at once, also in a small window. */
const TALLEST = 'min(300px, 30vh)';

interface PointsProps {
  asset: Asset;
  value: string;
  onChange: (points: string) => void;
  /** Second of a film whose picture is shown. There a click means what should go, and not what should stay. */
  at?: number | undefined;
}

/** A picture to click on: what is meant, and with Alt or the right button what is not. */
export function Points({ asset, value, onChange, at }: PointsProps) {
  const goes = at !== undefined;
  const ratio = (asset.width || 1) / (asset.height || 1);
  const click = (event: MouseEvent<HTMLDivElement>) => {
    event.preventDefault();
    const box = event.currentTarget.getBoundingClientRect();
    const place = [(event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height].map((n) => n.toFixed(3)).join();
    onChange([value, `${event.altKey || event.type === 'contextmenu' ? '-' : ''}${place}`].filter(Boolean).join('; '));
  };
  return (
    <>
      <div className={css.points} style={{ aspectRatio: ratio, maxWidth: `calc(${TALLEST} * ${ratio})` }} onClick={click} onContextMenu={click}>
        {goes ? <Moment asset={asset} at={at} /> : <Thumb asset={asset} fit="contain" badge={false} scrub={false} />}
        {clicksIn(value).map((p, i) => <i key={i} data-out={p.meant === goes || undefined} style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }} />)}
      </div>
      <p className={css.why}>
        {goes ? (value ? 'Alt+click on what should stay.' : 'Click on what should go. This is the first picture of the clip.') : value ? 'Alt+click on what should go.' : 'Click on what should stay.'}{' '}
        {value && <Button size="sm" variant="ghost" icon={<X size={12} />} onClick={() => onChange('')}>Start again</Button>}
      </p>
    </>
  );
}

function Moment({ asset, at }: { asset: Asset; at: number }) {
  const [still] = useStills(asset, useMemo(() => [at], [at]), 640);
  return <Still image={still} />;
}
