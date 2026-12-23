import { SOFT_EDGE, findClip, makeLayer, pictureOnCanvas, spotFromCanvas, spotOnCanvas, type Box, type Spot } from '@cutroom/core';
import type { CSSProperties, KeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';
import { dragPointer } from '../../lib/pointer';
import { beginGesture, cancelGesture, endLive, finishGesture, liveEdit, updateGestureMany, useProject, useSequence, type Edit } from '../../state/project';
import { useTransport } from '../../state/transport';
import { setView } from '../../state/view';
import { propertyEdits } from '../properties';
import { usePlaced } from './place';
import css from './preview.module.css';
import { turn, type Place } from './trace';

type Down = ReactPointerEvent<HTMLElement>;
const CORNERS = [['nw', -1, -1], ['ne', 1, -1], ['sw', -1, 1], ['se', 1, 1]] as const;
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
/** Pixels of the sequence. */
const SMALLEST = 8;

/** The box of an effect on the picture. Its corners work around its middle, and a dashed line shows how far the soft edge goes. `k` is CSS pixels per pixel of the sequence. */
export function PlaceBox({ clipId, k, at }: { clipId: string; k: number; at: (e: { clientX: number; clientY: number }) => Place }) {
  const effectId = usePlaced((s) => s.effectId);
  const frame = useTransport((s) => s.frame);
  // The box of the layer stays the same while this one moves over it, so nobody else says when to draw it again.
  const seq = useSequence((s) => s);
  const { clip, track } = findClip(seq, clipId) ?? {};
  const natural = useProject((p) => p.assets[clip?.assetId ?? ''] ?? p.sequences[clip?.sequenceId ?? ''] ?? null);
  if (!clip || !track) return null;
  const layer = makeLayer(clip, track, frame, seq.fps);
  const effect = layer.clip.effects.find((e) => e.id === effectId);
  if (!effect) return null;
  const spot = effect.params as unknown as Spot;
  if (!(spot.width > 0 && spot.height > 0)) return <p className={css.hint}>It is out of sight here. Go to a moment where it can be seen to change its place</p>;

  const map = pictureOnCanvas(layer, natural, seq);
  const box = spotOnCanvas(map, spot);
  const edits = (next: Box, keys: readonly (keyof Spot)[]): Edit[] => {
    const to = spotFromCanvas(map, next);
    return keys.flatMap((key) => propertyEdits([clip.id], `effects.${effectId}.${key}`, to[key]));
  };
  const drag = (e: Down, keys: readonly (keyof Spot)[], change: (to: Place, from: Place, event: PointerEvent) => Partial<Box>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const from = at(e);
    dragPointer(e, { start: beginGesture, move: ({ event }) => updateGestureMany(edits({ ...box, ...change(at(event), from, event) }, keys)), end: finishGesture, cancel: cancelGesture });
  };
  const move = (e: Down) => drag(e, ['x', 'y'], (to, from) => ({ cx: box.cx + (to.x - from.x) / k, cy: box.cy + (to.y - from.y) / k }));
  const size = (e: Down, sx: number, sy: number) => drag(e, ['width', 'height'], (to, from, event) => {
    const by = turn((to.x - from.x) / k, (to.y - from.y) / k, -box.rotation);
    const [width, height] = [Math.max(SMALLEST, box.width + 2 * sx * by.x), Math.max(SMALLEST, box.height + 2 * sy * by.y)];
    const grown = Math.max(width / box.width, height / box.height);
    return event.shiftKey ? { width: box.width * grown, height: box.height * grown } : { width, height };
  });
  const spin = (e: Down) => {
    const angle = (p: Place) => (Math.atan2(p.y - box.cy * k, p.x - box.cx * k) * 180) / Math.PI;
    drag(e, ['turn'], (to, from, event) => {
      const by = ((((angle(to) - angle(from)) % 360) + 540) % 360) - 180;
      return { rotation: box.rotation + (event.shiftKey ? Math.round(by / 15) * 15 : by) };
    });
  };
  const key = (e: KeyboardEvent) => {
    const step = ARROWS[e.key];
    if (!step && e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    if (!step) return setView({ overlay: 'transform' });
    const by = Math.min(seq.width, seq.height) * 0.01;
    liveEdit(`place ${effectId} ${e.shiftKey ? 'size' : 'middle'}`, e.shiftKey
      ? edits({ ...box, width: Math.max(SMALLEST, box.width + step[0] * by), height: Math.max(SMALLEST, box.height + step[1] * by) }, ['width', 'height'])
      : edits({ ...box, cx: box.cx + step[0] * by, cy: box.cy + step[1] * by }, ['x', 'y']));
  };

  const style: CSSProperties = { left: (box.cx - box.width / 2) * k, top: (box.cy - box.height / 2) * k, width: box.width * k, height: box.height * k, transform: `rotate(${box.rotation}deg)` };
  const soft = Number(effect.params.softness) * (SOFT_EDGE[effect.type] ?? 0) * Math.min(box.width, box.height) * k;
  return (
    <div
      className={css.placeBox} data-shape={effect.params.shape === 'box' ? 'rect' : 'ellipse'} style={style} tabIndex={0} role="group"
      aria-label="Where the effect works. Arrow keys move it, with Shift they change its size" onPointerDown={move} onKeyDown={key} onBlur={endLive}
    >
      {soft > 2 && <span style={{ inset: -soft, borderRadius: effect.params.shape === 'box' ? soft : undefined }} />}
      {CORNERS.map(([name, sx, sy]) => <i key={name} className={css.corner} data-corner={name} title="Hold Shift to keep its shape" onPointerDown={(e) => size(e, sx, sy)} />)}
      <i className={css.spin} title="Turn. Hold Shift for steps of 15°" onPointerDown={spin} />
    </div>
  );
}
