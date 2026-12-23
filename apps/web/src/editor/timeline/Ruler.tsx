import { clockTime, exactFps, sequenceDuration, timecode, type Marker } from '@cutroom/core';
import { useEffect, useRef, type CSSProperties } from 'react';
import { FilmLine } from '../../films/Line';
import { shownKey } from '../../keys/store';
import { printCombo } from '../../lib/shortcuts';
import { writerOf } from '../../notes/words';
import { useProjectStore, useSequence } from '../../state/project';
import { RULER, rulerStep } from './geometry';
import { dragMarker, dragRange, scrub } from './gestures';
import { MarkerName } from './MarkerName';
import { nameMarker, useNaming } from './naming';
import css from './timeline.module.css';

/** Time marks, in and out points, and markers. Pressing anywhere on it moves the playhead. */
export function Ruler({ from, width, zoom, ppf }: { from: number; width: number; zoom: number; ppf: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const fps = useSequence((s) => s.fps);
  const markers = useSequence((s) => s.markers);
  const inPoint = useSequence((s) => s.inPoint);
  const outPoint = useSequence((s) => s.outPoint);
  const end = useSequence(sequenceDuration);
  const focus = useProjectStore((s) => (s.focus?.type === 'marker' ? s.focus.id : null));

  useEffect(() => {
    const element = canvas.current;
    const ctx = element?.getContext('2d');
    if (!element || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    element.width = width * dpr;
    element.height = RULER * dpr;
    ctx.scale(dpr, dpr);
    const { major, minor } = rulerStep(zoom, fps);
    const base = Math.round(exactFps(fps));
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.textBaseline = 'top';
    for (let f = Math.floor(from / ppf / minor) * minor; f * ppf < from + width; f += minor) {
      const x = Math.round(f * ppf - from) + 0.5;
      const big = f % major === 0;
      ctx.strokeStyle = big ? '#4a4d56' : '#2c2e34';
      ctx.beginPath();
      ctx.moveTo(x, RULER);
      ctx.lineTo(x, big ? RULER - 12 : RULER - 5);
      ctx.stroke();
      if (!big) continue;
      ctx.fillStyle = '#8b8e98';
      // Whole seconds read as a clock; anything finer needs the frame number too.
      ctx.fillText(major % base === 0 ? clockTime(f / base, 0) : timecode(f, fps).slice(f >= base * 3600 ? 0 : 3), x + 4, 3);
    }
  }, [from, width, zoom, ppf, fps]);

  return (
    <div className={css.ruler} data-ruler onPointerDown={scrub} style={{ height: RULER }}>
      <canvas ref={canvas} style={{ left: from, width, height: RULER }} aria-hidden />
      <FilmLine from={from} width={width} ppf={ppf} />
      {(inPoint !== null || outPoint !== null) && (
        <>
          <div className={css.range} style={{ left: (inPoint ?? 0) * ppf, width: ((outPoint ?? Math.max(end, inPoint ?? 0)) - (inPoint ?? 0)) * ppf }} />
          {inPoint !== null && <div className={css.rangeEdge} style={{ left: inPoint * ppf - 4 }} title="In point" onPointerDown={(e) => dragRange(e, 'in')} />}
          {outPoint !== null && <div className={css.rangeEdge} style={{ left: outPoint * ppf - 5 }} title="Out point" onPointerDown={(e) => dragRange(e, 'out')} />}
        </>
      )}
      {markers.filter((m) => (m.at + m.duration) * ppf > from - 200 && m.at * ppf < from + width).map((m) => <MarkerFlag key={m.id} marker={m} ppf={ppf} on={m.id === focus} />)}
    </div>
  );
}

function MarkerFlag({ marker, ppf, on }: { marker: Marker; ppf: number; on: boolean }) {
  const { id, name, feedback } = marker;
  const naming = useNaming((s) => s.markerId === id);
  const key = shownKey('edit.marker');
  const flag = (
    <div className={css.marker} data-marker={id} data-on={on} data-done={feedback?.done} style={{ left: marker.at * ppf, '--c': marker.color } as CSSProperties} title={feedback ? `${writerOf(feedback)}: ${feedback.text}` : `${name || 'Marker'}. Double-click to change it`} onPointerDown={(e) => dragMarker(e, id)} onDoubleClick={() => !feedback && nameMarker(id)}>
      {feedback && marker.duration > 0 && <i style={{ width: marker.duration * ppf }} />}
      {name ? <span>{name}</span> : on && !feedback && key && <span>{printCombo(key)} names it</span>}
    </div>
  );
  return naming ? <MarkerName marker={marker}>{flag}</MarkerName> : flag;
}
