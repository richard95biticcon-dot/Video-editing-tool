/** The corners of what a clip lies on. A round glass beside the one that is moved shows the footage there, larger and without the clip. */
import type { Clip, Track } from '@cutroom/core';
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { cornerEdits, cornersAt, type Corners } from '../../ai/surfaces';
import { dragPointer } from '../../lib/pointer';
import { showError } from '../../state/app';
import { beginGesture, cancelGesture, endLive, finishGesture, getSequence, liveEdit, updateGestureMany } from '../../state/project';
import { currentFrame, getPlayer, useTransport } from '../../state/transport';
import { useCorrections } from './mark';
import css from './preview.module.css';

interface Room {
  width: number;
  height: number;
}

const NAMES = ['Top left', 'Top right', 'Bottom right', 'Bottom left'];
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const GLASS = 132;
const CLOSER = 4;

const moved = (corners: Corners, which: number | null, x: number, y: number): Corners => corners.map((p, i) => (which === null || which === i ? { x: p.x + x, y: p.y + y } : p)) as unknown as Corners;

/** Moves one corner, or all of them. Shift makes it slow, for the last pixel. */
export function dragCorners(e: ReactPointerEvent<HTMLElement>, clipId: string, corners: Corners, which: number | null, { width, height }: Room, more: { end?: () => void; click?: () => void } = {}): void {
  const frame = currentFrame();
  const { onwards } = useCorrections.getState();
  let [x, y, last] = [0, 0, { x: e.clientX, y: e.clientY }];
  dragPointer(e, {
    start: beginGesture,
    move: ({ event }) => {
      const pace = event.shiftKey ? 0.2 : 1;
      [x, y] = [x + (event.clientX - last.x) * pace, y + (event.clientY - last.y) * pace];
      last = { x: event.clientX, y: event.clientY };
      updateGestureMany(cornerEdits(clipId, moved(corners, which, x / width, y / height), frame, onwards));
    },
    end: () => {
      finishGesture();
      more.end?.();
    },
    cancel: () => {
      cancelGesture();
      more.end?.();
    },
    click: () => {
      more.end?.();
      more.click?.();
    },
    threshold: which === null ? 3 : 0,
  });
}

/** The frame without this clip, for as long as it is wanted. */
function useStill(clipId: string, frame: number, wanted: boolean): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    let made = '';
    void getPlayer()?.stills([frame], { width: Math.min(1920, getSequence().width), type: 'image/webp', without: new Set([clipId]) }).then(([blob]) => {
      if (live && blob) setUrl((made = URL.createObjectURL(blob)));
    }).catch(showError);
    return () => {
      live = false;
      setUrl(null);
      URL.revokeObjectURL(made);
    };
  }, [clipId, frame, wanted]);
  return url;
}

export function SurfaceCorners({ clip, track, width, height, fixed = false }: Room & { clip: Clip; track: Track; fixed?: boolean }) {
  const frame = useTransport((s) => s.frame);
  const [held, hold] = useState<number | null>(null);
  const [near, setNear] = useState(false);
  const still = useStill(clip.id, frame, near || held !== null);
  const leaving = useRef(0);
  const corners = cornersAt({ clip, track }, frame);
  if (!corners) return null;
  const places = corners.map(({ x, y }) => ({ x: (x + 0.5) * width, y: (y + 0.5) * height }));

  // The frame for the glass is drawn as soon as the pointer comes near, and kept on the way from one corner to the next.
  const come = (closer: boolean) => {
    window.clearTimeout(leaving.current);
    if (closer) setNear(true);
    else leaving.current = window.setTimeout(() => setNear(false), 3000);
  };
  const nudge = (e: KeyboardEvent, i: number) => {
    const step = ARROWS[e.key];
    if (!step) return;
    e.preventDefault();
    e.stopPropagation();
    hold(i);
    const seq = getSequence();
    const by = e.shiftKey ? 10 : 1;
    liveEdit(`corner ${clip.id} ${i}`, cornerEdits(clip.id, moved(corners, i, (step[0] * by) / seq.width, (step[1] * by) / seq.height), frame, useCorrections.getState().onwards));
  };

  return (
    <>
      <svg className={css.quad} width={width} height={height}><polygon points={places.map(({ x, y }) => `${x},${y}`).join(' ')} /></svg>
      {!fixed && places.map(({ x, y }, i) => (
        <i
          key={NAMES[i]} role="button" tabIndex={0} aria-label={`${NAMES[i]} corner. Arrow keys move it by a pixel`} className={css.point} data-held={held === i} style={{ left: x, top: y }} title="Hold Shift to go slowly"
          onPointerEnter={() => come(true)} onPointerLeave={() => come(false)}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.stopPropagation();
            hold(i);
            dragCorners(e, clip.id, corners, i, { width, height }, { end: () => hold(null) });
          }}
          onKeyDown={(e) => nudge(e, i)}
          onBlur={() => {
            endLive();
            hold(null);
          }}
        />
      ))}
      {held !== null && still && <Glass url={still} at={places[held]!} towards={[places[(held + 1) % 4]!, places[(held + 3) % 4]!]} middle={{ x: (places[0]!.x + places[2]!.x) / 2, y: (places[0]!.y + places[2]!.y) / 2 }} width={width} height={height} />}
    </>
  );
}

type Place = { x: number; y: number };

function Glass({ url, at, towards, middle, width, height }: Room & { url: string; at: Place; towards: [Place, Place]; middle: Place }) {
  // Outside of the thing, unless that would be outside of the picture.
  const beside = (from: number, centre: number, size: number) => {
    const away = GLASS / 2 + 18;
    const out = from + (from < centre ? -away : away);
    return out < GLASS / 2 || out > size - GLASS / 2 ? from - (from < centre ? -away : away) : out;
  };
  const half = GLASS / 2;
  const style: CSSProperties = {
    left: beside(at.x, middle.x, width), top: beside(at.y, middle.y, height), width: GLASS, height: GLASS, margin: -half,
    backgroundImage: `url(${url})`, backgroundSize: `${width * CLOSER}px ${height * CLOSER}px`, backgroundPosition: `${half - at.x * CLOSER}px ${half - at.y * CLOSER}px`,
  };
  return (
    <div className={css.glass} style={style}>
      <svg viewBox={`${-half} ${-half} ${GLASS} ${GLASS}`}>
        {towards.map((to, i) => {
          const far = GLASS / (Math.hypot(to.x - at.x, to.y - at.y) || 1);
          return <line key={i} x1={0} y1={0} x2={(to.x - at.x) * far} y2={(to.y - at.y) * far} />;
        })}
        <circle r={5} />
      </svg>
    </div>
  );
}
