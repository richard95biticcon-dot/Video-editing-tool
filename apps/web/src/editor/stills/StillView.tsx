/** A still over the preview, up to a line that can be dragged. Beyond the line is the picture as it is now. */
import type { Asset } from '@cutroom/core';
import { useState, type KeyboardEvent } from 'react';
import { mediaUrl } from '../../lib/api';
import { dragPointer } from '../../lib/pointer';
import { useProject } from '../../state/project';
import { useView } from '../../state/view';
import { useTrim } from '../trim/store';
import css from './stills.module.css';
import { setLine, stillIn, useStills } from './store';

/** What is drawn or picked then is about the picture itself. */
const ALONE: readonly string[] = ['pick', 'mark', 'draw', 'route'];
/** How far an arrow key moves the line. */
const STEP = 0.02;

export function StillView() {
  const shown = useStills((s) => s.open && s.on);
  const assetId = useStills((s) => s.assetId);
  const still = useProject((p) => (shown ? stillIn(p, assetId) : undefined));
  const alone = useView((s) => ALONE.includes(s.overlay));
  // The pictures of the cut take the same place.
  const cutting = useTrim((s) => (s.passing ?? s.open) !== null);
  return still && !alone && !cutting ? <Over key={still.id} still={still} /> : null;
}

function Over({ still }: { still: Asset }) {
  const { line, across } = useStills();
  const [lost, setLost] = useState(false);
  if (lost) return <p className={css.lost}>This still cannot be shown. Choose another one below.</p>;
  const rest = `${(1 - line) * 100}%`;
  return (
    <>
      <div className={css.still} style={{ clipPath: across ? `inset(0 0 ${rest} 0)` : `inset(0 ${rest} 0 0)` }}>
        <img src={mediaUrl(still, 'mezzanine') ?? mediaUrl(still, 'original') ?? ''} alt={`Still: ${still.name}`} draggable={false} onError={() => setLost(true)} />
      </div>
      <Line at={line} across={across} />
    </>
  );
}

function Line({ at, across }: { at: number; across: boolean }) {
  const walk = (event: KeyboardEvent) => {
    const to = { ArrowLeft: at - STEP, ArrowUp: at - STEP, ArrowRight: at + STEP, ArrowDown: at + STEP, Home: 0, End: 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    // Elsewhere the arrows step through the video.
    event.stopPropagation();
    setLine(to);
  };
  return (
    <div
      className={css.line} data-across={across || undefined} style={{ [across ? 'top' : 'left']: `${at * 100}%` }}
      role="slider" tabIndex={0} aria-label="Line between the still and the picture as it is now" aria-orientation={across ? 'vertical' : 'horizontal'} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(at * 100)}
      // The arrows go on stepping through the video after a drag.
      onMouseDown={(event) => event.preventDefault()}
      onPointerDown={(event) => {
        if (event.button) return;
        const { left, top, width, height } = event.currentTarget.closest('[data-stage]')!.getBoundingClientRect();
        dragPointer(event, { move: ({ x, y }) => setLine(across ? (y - top) / height : (x - left) / width), cancel: () => setLine(at) });
      }}
      onDoubleClick={() => setLine(0.5)}
      onKeyDown={walk}
    >
      {at > 0.12 && <span data-side="still">Still</span>}
      {at < 0.88 && <span data-side="now">Now</span>}
    </div>
  );
}
