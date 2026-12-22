/** Notes on the picture itself: where they point at, and pointing at something while one is written. */
import { remarksOf } from '@cutroom/core';
import { useMemo, useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { useProjectStore, useSequence } from '../state/project';
import { useTransport } from '../state/transport';
import css from './notes.module.css';
import { goToNote, pointAt, useNotes, type Draft } from './store';
import { isAt, writerOf } from './words';

const placeIn = ({ x, y }: { x: number; y: number }) => ({ left: `${(x + 0.5) * 100}%`, top: `${(y + 0.5) * 100}%` });

export function Pins() {
  const seq = useSequence((s) => s);
  const draft = useNotes((s) => s.draft);
  const focus = useProjectStore((s) => (s.focus?.type === 'marker' ? s.focus.id : null));
  const all = useNotes((s) => s.all);
  // What is no longer in the video cannot be pointed at.
  const pointing = useMemo(() => remarksOf(seq).filter((m) => m.feedback!.x !== undefined && !m.feedback!.gone && (all || !m.feedback!.done || m.id === focus)), [seq.markers, all, focus]);
  // Asked for every frame that is played, so it answers with something that stays the same while nothing changes.
  const here = useTransport((s) => pointing.filter((m) => isAt(m, s.frame, seq.fps)).map((m) => m.id).join());
  const shown = new Set(here.split(','));
  if (draft?.sequenceId === seq.id) return <Pointer draft={draft} />;
  return (
    <div className={css.pins}>
      {pointing.filter((m) => shown.has(m.id)).map((m) => {
        const { x, y, text, done } = m.feedback!;
        return <button key={m.id} type="button" className={css.pin} style={placeIn({ x: x!, y: y! })} data-on={m.id === focus || undefined} data-done={done || undefined} title={`${writerOf(m.feedback!)}: ${text}`} aria-label={`Note from ${writerOf(m.feedback!)}: ${text}`} onClick={() => goToNote(m)} />;
      })}
    </div>
  );
}

const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

function Pointer({ draft: { x, y } }: { draft: Draft }) {
  const layer = useRef<HTMLDivElement>(null);
  const put = (e: PointerEvent) => {
    const box = layer.current!.getBoundingClientRect();
    pointAt((e.clientX - box.left) / box.width - 0.5, (e.clientY - box.top) / box.height - 0.5);
  };
  const key = (e: KeyboardEvent) => {
    const step = ARROWS[e.key];
    if (!step) return;
    e.preventDefault();
    e.stopPropagation();
    const by = e.shiftKey ? 0.1 : 0.01;
    pointAt((x ?? 0) + step[0] * by, (y ?? 0) + step[1] * by);
  };
  return (
    <div
      ref={layer} className={css.pointer} tabIndex={0} role="group" aria-label="Point at something in the picture. The arrow keys move the point, with Shift in large steps" onKeyDown={key}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        put(e);
      }}
      onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && put(e)}
    >
      {x === undefined || y === undefined ? null : <i className={css.pin} style={placeIn({ x, y })} data-on />}
    </div>
  );
}
