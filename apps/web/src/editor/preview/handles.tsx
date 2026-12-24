import { boxContains, croppedBox, findClip, insideQuad, quadOf, refScale, type Aim, type Box, type Clip } from '@cutroom/core';
import type { DrawnLayer } from '@cutroom/engine';
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { cornersAt } from '../../ai/surfaces';
import { dragPointer } from '../../lib/pointer';
import { beginGesture, cancelGesture, finishGesture, getProject, getSequence, select, updateGestureMany, useProjectStore } from '../../state/project';
import { currentFrame, getPlayer, useTransport } from '../../state/transport';
import { useView } from '../../state/view';
import { writeOnGraphic } from '../inspector/Graphic';
import { propertyEdits, setProperty, valueNow } from '../properties';
import { arrange, splitWith } from '../splitScreen';
import { around, edgeOf, pulled, roomAround, showsAt } from './grip';
import { MaskBox, maskDrag } from './MaskBox';
import { OutlinePoints } from './Outline';
import { onPiece, sceneIn } from './pieces';
import { PlaceBox } from './PlaceBox';
import { RoutePoints } from './Route';
import css from './preview.module.css';
import { SafeZones } from './SafeZones';
import { SurfaceCorners, dragCorners } from './Surface';
import { closer, draggedTo, seamOf, seatsOf, shareAt, tileOf, type Tile } from './tiles';
import { into, scaled, turn, type Place } from './trace';

type Down = ReactPointerEvent<HTMLElement>;

const CORNERS = { nw: [-1, -1], ne: [1, -1], sw: [-1, 1], se: [1, 1] } as const;
const SIDES = { w: [-1, 0], e: [1, 0], n: [0, -1], s: [0, 1] } as const;
/** Milliseconds in which a second click can still follow, which opens words for typing. */
const TWICE = 280;
/** Pixels from which on a small picture jumps to its place in a corner of the frame. */
const SEAT = 14;
/** A picture that fills more of the frame than this is the shot itself, and what the apps cover of it does not matter. */
const SHOT = 0.6;

/** The box before cropping, worked back from what was drawn. */
function uncropped(box: Box, crop: Clip['crop']): Box {
  const width = box.width / Math.max(0.02, 1 - crop.left - crop.right);
  const height = box.height / Math.max(0.02, 1 - crop.top - crop.bottom);
  const d = turn(((crop.right - crop.left) / 2) * width, ((crop.bottom - crop.top) / 2) * height, box.rotation);
  return { cx: box.cx + d.x, cy: box.cy + d.y, width, height, rotation: box.rotation };
}

/** The corner that stays where it is while a small picture in it gets larger. */
const SEATED = { 'top-left': 'nw', 'top-right': 'ne', 'bottom-left': 'sw', 'bottom-right': 'se' } as const;

const placed = (box: Box): CSSProperties => ({ left: box.cx - Math.abs(box.width) / 2, top: box.cy - Math.abs(box.height) / 2, width: Math.abs(box.width), height: Math.abs(box.height), transform: `rotate(${box.rotation}deg)` });

interface Thing {
  clip: Clip;
  /** In CSS pixels. */
  box: Box;
}

interface Stage {
  /** Size of the picture on screen, in CSS pixels. */
  width: number;
  height: number;
  /** CSS pixels per canvas pixel. */
  k: number;
}

/** Outlines, handles and guides over the picture. Everything it changes goes through the same commands as the inspector. */
export function Handles({ width, height, k, onEditText }: Stage & { onEditText: (clipId: string) => void }) {
  const layers = useTransport((s) => s.layers);
  const playing = useTransport((s) => s.playing);
  const selection = useProjectStore((s) => s.selection);
  const overlay = useView((s) => s.overlay);
  // The boxes of the layers stay the same while a mask moves over one of them.
  useProjectStore((s) => (overlay === 'mask' ? s.project : null));
  useTransport((s) => (overlay === 'mask' ? s.frame : 0));
  const root = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [lines, setLines] = useState<{ x: number | null; y: number | null }>({ x: null, y: null });
  /** While something goes to another place, what the apps cover can be seen. */
  const [moving, setMoving] = useState(false);
  const beneath = useRef(0);
  useEffect(() => () => clearTimeout(beneath.current), []);

  const at = (e: { clientX: number; clientY: number }): Place => {
    const box = root.current!.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };
  /** What was cut out to stand in front of a title goes along by itself, so a click on it means the words or the picture. */
  const means = ({ kind, clipId }: DrawnLayer) => kind !== 'adjustment' && (selection.includes(clipId) || !findClip(getSequence(), clipId)?.clip.front);
  const cornersOf = (clipId: string) => {
    const found = findClip(getSequence(), clipId);
    return found && cornersAt(found, currentFrame());
  };
  const covers = ({ clipId, box }: DrawnLayer, p: Place): boolean => {
    const corners = cornersOf(clipId);
    if (corners) return insideQuad(quadOf(corners, { width, height }), p.x, p.y);
    const scene = sceneIn(getProject(), getSequence(), clipId);
    return boxContains(scaled(box, k), p.x, p.y) && (!scene || onPiece(getProject(), getSequence(), clipId, scene, currentFrame(), into(scaled(box, k), p)));
  };
  /** Whether something is seen here of a cut-out, or only its empty edge is here. */
  const isSeen = ({ clipId, box }: DrawnLayer, p: Place): boolean => {
    const clip = findClip(getSequence(), clipId)?.clip;
    const asset = getProject().assets[clip?.assetId ?? ''];
    const part = asset?.hasAlpha && asset.tones?.subject;
    return !clip || !part || showsAt(uncropped(scaled(box, k), clip.crop), part, clip.transform, p);
  };
  /** Whether this is inside the frame one sees around it. Around small words that is larger than they are. */
  const isFramed = ({ box, kind }: DrawnLayer, p: Place): boolean => kind !== 'adjustment' && boxContains(roomAround(scaled(box, k), kind === 'text'), p.x, p.y);
  /** From the top, and what can be seen here before what only has its frame here. */
  const under = (p: Place): DrawnLayer[] => {
    const hits = [...(getPlayer()?.onScreen() ?? layers)].reverse().filter((l) => means(l) && covers(l, p));
    return [...hits.filter((l) => isSeen(l, p)), ...hits.filter((l) => !isSeen(l, p))];
  };
  const fills = ({ box }: DrawnLayer): number => Math.abs(box.width * box.height * k * k) / (width * height);

  const live = (e: Down, move: (p: Place, event: PointerEvent) => void, click?: () => void) => {
    const settle = () => {
      setLines({ x: null, y: null });
      setMoving(false);
    };
    dragPointer(e, {
      start: () => {
        setMoving(true);
        beginGesture();
      },
      move: ({ event }) => move(at(event), event),
      end: () => {
        settle();
        finishGesture();
      },
      cancel: () => {
        settle();
        cancelGesture();
      },
      ...(click ? { click } : {}),
    });
  };

  /** Sticks the middle or an edge of a box to the middle or an edge of the frame. */
  const stick = (centre: number, half: number, size: number, off: boolean): { shift: number; line: number | null } => {
    if (off || !useView.getState().snapping) return { shift: 0, line: null };
    let best = 7;
    let out: { shift: number; line: number | null } = { shift: 0, line: null };
    for (const line of [size / 2, 0, size]) {
      for (const edge of line === size / 2 ? [centre] : [centre - half, centre + half]) {
        if (Math.abs(line - edge) < best) {
          best = Math.abs(line - edge);
          out = { shift: line - edge, line };
        }
      }
    }
    return out;
  };

  const move = (e: Down, things: Thing[], click?: () => void) => {
    const start = at(e);
    const from = things.map(({ clip }) => ({ id: clip.id, x: Number(valueNow(clip, 'transform.x')), y: Number(valueNow(clip, 'transform.y')) }));
    // The upright rectangle around them is what lines up with the frame.
    const box = around(things.map((t) => t.box));
    const half = { x: box.width / 2, y: box.height / 2 };
    const seats = things.length > 1 ? [] : seatsOf(getProject(), getSequence(), things[0]!.clip).map((seat) => ({ x: (seat.x + 0.5) * width - box.cx, y: (seat.y + 0.5) * height - box.cy }));
    live(e, (p, event) => {
      let dx = p.x - start.x;
      let dy = p.y - start.y;
      if (event.shiftKey) {
        if (Math.abs(dx) > Math.abs(dy)) dy = 0;
        else dx = 0;
      }
      const seat = event.altKey ? undefined : seats.find((s) => Math.hypot(s.x - dx, s.y - dy) < SEAT);
      if (seat) [dx, dy] = [seat.x, seat.y];
      const sx = stick(box.cx + dx, half.x, width, event.altKey || !!seat);
      const sy = stick(box.cy + dy, half.y, height, event.altKey || !!seat);
      setLines({ x: sx.line, y: sy.line });
      updateGestureMany(from.flatMap(({ id, x, y }) => [...propertyEdits([id], 'transform.x', x + pulled(dx, sx) / width), ...propertyEdits([id], 'transform.y', y + pulled(dy, sy) / height)]));
    }, click);
  };

  /** Everything that is selected goes along when one of them is pulled, but a card that fills the frame stays behind what lies on it. */
  const together = (ids: readonly string[]): Thing[] => {
    const seq = getSequence();
    const all = (getPlayer()?.onScreen() ?? layers).flatMap((layer) => {
      const found = ids.includes(layer.clipId) && layer.kind !== 'adjustment' && layer.kind !== 'caption' ? findClip(seq, layer.clipId) : undefined;
      const tile = found && tileOf(getProject(), seq, found.clip);
      return !found || found.track.locked || found.clip.surface || (tile && !tile.small) ? [] : [{ clip: found.clip, box: scaled(layer.box, k), fills: fills(layer) > SHOT }];
    });
    return all.some((one) => !one.fills) ? all.filter((one) => !one.fills) : all;
  };

  const pivotOf = (clip: Clip, box: Box, [x, y] = [clip.transform.anchorX, clip.transform.anchorY]): Place => {
    const full = uncropped(box, clip.crop);
    const d = turn((x - 0.5) * full.width, (y - 0.5) * full.height, full.rotation);
    return { x: full.cx + d.x, y: full.cy + d.y };
  };

  /** A handle stands beside the edge it moves, and the edge keeps that distance from the pointer. */
  const holding = (e: Down, edge: Place): ((p: Place) => Place) => {
    const start = at(e);
    return (p) => ({ x: p.x - start.x + edge.x, y: p.y - start.y + edge.y });
  };

  const scale = (e: Down, clip: Clip, box: Box, corner: keyof typeof CORNERS) => {
    e.stopPropagation();
    const pivot = pivotOf(clip, box);
    const edge = edgeOf(box, CORNERS[corner]);
    const held = holding(e, edge);
    const away = (p: Place) => Math.hypot(p.x - pivot.x, p.y - pivot.y);
    const from = Math.max(4, away(edge));
    const s0 = Number(valueNow(clip, 'transform.scale'));
    live(e, (p) => updateGestureMany(propertyEdits([clip.id], 'transform.scale', Math.min(20, Math.max(0.01, (s0 * away(held(p))) / from)))));
  };

  /** How wide the lines of a text are, as a fraction of the frame. Mostly narrower than they may get, and the edges of a label are not part of them. */
  const linesOf = (clip: Clip, box: Box): number => {
    const seq = getSequence();
    const pad = clip.text!.style.box.mode === 'none' ? 0 : (2 * clip.text!.style.box.padX * refScale(seq)) / seq.width;
    // A hair more, so that no word jumps to the next line while nothing has moved yet.
    return Math.max(0.05, Math.abs(box.width) / width / (Number(valueNow(clip, 'transform.scale')) * Number(valueNow(clip, 'transform.scaleX'))) - pad + 0.004);
  };

  /** Side handles stretch one way; on titles and graphics they set where lines wrap instead. */
  const side = (e: Down, clip: Clip, box: Box, which: keyof typeof SIDES) => {
    e.stopPropagation();
    const axis = which === 'w' || which === 'e' ? 'x' : 'y';
    // Words that hang on a point of theirs get wider away from it.
    const pivot = pivotOf(clip, box, clip.text?.pin);
    const edge = edgeOf(box, SIDES[which]);
    const held = holding(e, edge);
    const away = (p: Place) => Math.abs(turn(p.x - pivot.x, p.y - pivot.y, -box.rotation)[axis]);
    const from = Math.max(4, away(edge));
    const along = (p: Place) => away(held(p));
    const wrap = clip.text ? linesOf(clip, box) : clip.card?.width;
    if (wrap !== undefined) {
      live(e, (p) => updateGestureMany([setProperty([clip.id], `${clip.kind}.width`, Math.min(1, Math.max(0.05, (wrap * along(p)) / from)))]));
      return;
    }
    const shape = clip.kind === 'shape';
    const path = shape ? (axis === 'x' ? 'shape.width' : 'shape.height') : axis === 'x' ? 'transform.scaleX' : 'transform.scaleY';
    const s0 = Number(valueNow(clip, path));
    live(e, (p) => updateGestureMany(propertyEdits([clip.id], path, Math.min(shape ? 3 : 10, Math.max(shape ? 0.002 : 0.02, (s0 * along(p)) / from)))));
  };

  const rotate = (e: Down, clip: Clip, box: Box) => {
    e.stopPropagation();
    const pivot = pivotOf(clip, box);
    const angle = (p: Place) => (Math.atan2(p.y - pivot.y, p.x - pivot.x) * 180) / Math.PI;
    const from = angle(at(e));
    const r0 = Number(valueNow(clip, 'transform.rotation'));
    live(e, (p, event) => {
      let to = r0 + ((((angle(p) - from) % 360) + 540) % 360) - 180;
      const step = event.shiftKey ? 15 : 90;
      if (event.shiftKey || Math.abs(to - Math.round(to / step) * step) < 3) to = Math.round(to / step) * step;
      updateGestureMany(propertyEdits([clip.id], 'transform.rotation', Math.round(to * 10) / 10));
    });
  };

  const crop = (e: Down, clip: Clip, full: Box, edge: 'left' | 'right' | 'top' | 'bottom') => {
    e.stopPropagation();
    const start = at(e);
    const c0 = Number(valueNow(clip, `crop.${edge}`));
    const opposite = Number(valueNow(clip, `crop.${{ left: 'right', right: 'left', top: 'bottom', bottom: 'top' }[edge]}`));
    const sign = edge === 'left' || edge === 'top' ? 1 : -1;
    live(e, (p) => {
      const d = turn(p.x - start.x, p.y - start.y, -full.rotation);
      const by = edge === 'left' || edge === 'right' ? d.x / full.width : d.y / full.height;
      updateGestureMany(propertyEdits([clip.id], `crop.${edge}`, Math.min(0.97 - opposite, Math.max(0, c0 + by * sign))));
    });
  };

  const show = (clipId: string, aim: Aim) => updateGestureMany([{ name: 'split_screen', input: { clipIds: [clipId], focus: [{ clipId, ...aim }] } }]);
  /** Of a shot that shares the frame the picture moves inside its part. */
  const pan = (e: Down, tile: Tile, click?: () => void) => {
    const start = at(e);
    live(e, (p) => show(tile.clip.id, draggedTo(tile, { x: (p.x - start.x) / width, y: (p.y - start.y) / height })), click);
  };
  /** Its corners bring the picture closer. Those of a small one make it larger. */
  const grow = (e: Down, tile: Tile, box: Box, corner: keyof typeof CORNERS) => {
    e.stopPropagation();
    const stays = tile.look.corner && CORNERS[SEATED[tile.look.corner]];
    const pivot = tile.small && stays ? edgeOf(box, stays) : { x: box.cx, y: box.cy };
    const edge = edgeOf(box, CORNERS[corner]);
    const held = holding(e, edge);
    const away = (p: Place) => Math.hypot(p.x - pivot.x, p.y - pivot.y);
    const from = Math.max(4, away(edge));
    const { clip, look, small } = tile;
    live(e, (p) => {
      const factor = away(held(p)) / from;
      if (small) updateGestureMany([{ name: 'split_screen', input: { clipIds: [clip.id], share: Math.min(0.85, Math.max(0.15, look.share * factor)) } }]);
      else show(clip.id, closer(tile, factor));
    });
  };

  const mask = (clip: Clip, box: Box) => (e: Down, part: Parameters<typeof maskDrag>[2]) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    live(e, maskDrag(clip, box, part, at(e)));
  };

  const press = (e: Down) => {
    if (e.button !== 0) return;
    clearTimeout(beneath.current);
    const p = at(e);
    const hits = under(p);
    const behind = !hits.length || fills(hits[0]!) > SHOT;
    // What is already selected keeps the drag, so a clip can be moved while something sits on top of it. Its empty edge gives way to what is seen there,
    // and the room between its letters and its frame only counts where nothing but the shot is behind it.
    const held = hits.find((l) => selection.includes(l.clipId)) ?? (behind ? chosen.find((l) => isFramed(l, p)) : undefined);
    const current = held && (behind || isSeen(held, p)) ? held : undefined;
    const target = current ?? hits[0];
    if (!target) {
      select([]);
      return;
    }
    if (!current) select([target.clipId], e.shiftKey ? 'add' : 'replace');
    const found = findClip(getSequence(), target.clipId);
    if (!found || found.track.locked) return;
    // A hand that slips beside what is selected must not move the shot or the card behind it.
    if (!current && chosen.length && fills(target) > SHOT) return;
    // Another click reaches the layer underneath, unless it is the first half of a double-click.
    const click = () => {
      if (!current) return;
      // One of several that are selected: the click means it alone.
      if (chosen.length > 1) return select([current.clipId]);
      if (hits.length < 2) return;
      const next = hits[(hits.indexOf(current) + 1) % hits.length]!.clipId;
      beneath.current = window.setTimeout(() => select([next]), TWICE);
    };
    const corners = cornersOf(found.clip.id);
    // Choosing it must not already push it off what it lies on.
    if (corners) return current && dragCorners(e, found.clip.id, corners, null, { width, height }, { click });
    if (overlay !== 'transform') return;
    const all = together(useProjectStore.getState().selection);
    if (all.length > 1) return move(e, all, click);
    const tile = tileOf(getProject(), getSequence(), found.clip);
    if (tile && !tile.small) pan(e, tile, click);
    else move(e, [{ clip: found.clip, box: scaled(target.box, k) }], click);
  };

  const chosen = layers.filter((l) => selection.includes(l.clipId));
  if (playing) return <div ref={root} className={css.handles} onPointerDown={press} />;
  const seq = getSequence();
  const hovered = hover && !selection.includes(hover) ? layers.find((l) => l.clipId === hover) : null;
  return (
    <div
      ref={root}
      className={css.handles}
      onPointerDown={press}
      onPointerMove={(e) => {
        const id = under(at(e))[0]?.clipId ?? null;
        if (id !== hover) setHover(id);
      }}
      onPointerLeave={() => setHover(null)}
      onDoubleClick={(e) => {
        clearTimeout(beneath.current);
        const words = under(at(e)).find((l) => l.kind === 'text' || l.kind === 'caption' || l.kind === 'card' || sceneIn(getProject(), getSequence(), l.clipId));
        if (!words) return;
        select([words.clipId]);
        if (words.kind === 'text' || words.kind === 'caption') onEditText(words.clipId);
        else writeOnGraphic();
      }}
    >
      {moving && chosen.every((l) => fills(l) < SHOT) && !splitWith(chosen.map((l) => l.clipId)) && <SafeZones />}
      {hovered && <div className={css.outline} data-hover style={placed(scaled(hovered.box, k))} />}
      {chosen.map((layer) => {
        const found = findClip(seq, layer.clipId);
        if (!found) return null;
        const { clip, track } = found;
        if (overlay === 'place' && chosen.length === 1 && !track.locked && !clip.surface) return <PlaceBox key={clip.id} clipId={clip.id} k={width / seq.width} at={at} />;
        if (layer.kind === 'adjustment') return null;
        if (clip.surface) return <SurfaceCorners key={clip.id} clip={clip} track={track} width={width} height={height} fixed={chosen.length > 1 || track.locked} />;
        const box = scaled(layer.box, k);
        const full = uncropped(box, clip.crop);
        if (chosen.length > 1 || track.locked) return <div key={clip.id} className={css.outline} style={placed(box)} />;
        if (overlay === 'crop' && clip.kind !== 'text' && clip.kind !== 'caption') {
          const kept = croppedBox(full, { left: Number(valueNow(clip, 'crop.left')), right: Number(valueNow(clip, 'crop.right')), top: Number(valueNow(clip, 'crop.top')), bottom: Number(valueNow(clip, 'crop.bottom')) });
          return (
            <div key={clip.id}>
              <div className={css.outline} data-faint style={placed(full)} />
              <div className={css.outline} data-crop style={placed(kept)}>
                {(['left', 'right', 'top', 'bottom'] as const).map((edge) => <i key={edge} className={css.bar} data-edge={edge} onPointerDown={(e) => crop(e, clip, full, edge)} />)}
              </div>
            </div>
          );
        }
        if (overlay === 'mask' && clip.mask.shape !== 'none') {
          if (clip.mask.shape === 'path') return <OutlinePoints key={clip.id} clip={clip} box={box} width={width} height={height} onMove={(e) => mask(clip, box)(e, 'move')} />;
          return (
            <div key={clip.id} className={css.outline} data-faint style={placed(box)}>
              <MaskBox clip={clip} box={box} onDrag={mask(clip, box)} />
            </div>
          );
        }
        const tile = tileOf(getProject(), seq, clip);
        if (tile && (!tile.small || tile.look.corner)) {
          const stays = tile.small ? SEATED[tile.look.corner!] : null;
          return (
            <div key={clip.id} className={css.outline} style={placed(box)}>
              {(['nw', 'ne', 'sw', 'se'] as const).filter((c) => c !== stays).map((corner) => <i key={corner} className={css.corner} data-corner={corner} title={tile.small ? 'Drag to change its size' : 'Drag to bring the picture closer'} onPointerDown={(e) => grow(e, tile, box, corner)} />)}
            </div>
          );
        }
        const fixed = clip.kind === 'caption' || clip.kind === 'solid';
        const wraps = clip.kind === 'text' || clip.kind === 'card';
        const hangs = clip.text?.pin?.[0] ?? 0.5;
        if (clip.shape?.route) return <RoutePoints key={clip.id} clip={clip} box={box} width={width} height={height} />;
        return (
          <div key={clip.id} className={css.outline} style={placed(fixed ? box : roomAround(box, !!clip.text))}>
            {!fixed && (
              <>
                {(['nw', 'ne', 'sw', 'se'] as const).map((corner) => <i key={corner} className={css.corner} data-corner={corner} onPointerDown={(e) => scale(e, clip, box, corner)} />)}
                {(['w', 'e', 'n', 's'] as const).filter((c) => !wraps || (c === 'w' && hangs > 0) || (c === 'e' && hangs < 1)).map((c) => <i key={c} className={css.side} data-side={c} onPointerDown={(e) => side(e, clip, box, c)} />)}
                <i className={css.spin} onPointerDown={(e) => rotate(e, clip, box)} title="Turn. Hold Shift for steps of 15°" />
              </>
            )}
          </div>
        );
      })}
      {overlay === 'transform' && <SeamGrip clipIds={chosen.map((l) => l.clipId)} width={width} height={height} at={at} live={live} />}
      {lines.x !== null && <div className={css.snapLine} style={{ left: lines.x, top: 0, bottom: 0, width: 1 }} />}
      {lines.y !== null && <div className={css.snapLine} style={{ top: lines.y, left: 0, right: 0, height: 1 }} />}
    </div>
  );
}

type Live = (e: Down, move: (p: Place, event: PointerEvent) => void) => void;

/** The line between the first shot in a frame and the others. Dragging it gives one of them more room. */
function SeamGrip({ clipIds, width, height, at, live }: { clipIds: string[]; width: number; height: number; at: (e: Down) => Place; live: Live }) {
  const split = splitWith(clipIds);
  const seam = split && seamOf(getProject(), getSequence(), split);
  if (!split || !seam) return null;
  const { look, parts } = split;
  const [first] = parts;
  const drag = (e: Down) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const start = at(e);
    live(e, (p) => updateGestureMany([{ name: 'split_screen', input: { clipIds: [first!.clip.id], share: shareAt(look!, seam, seam.upright ? (p.x - start.x) / width : (p.y - start.y) / height) } }]));
  };
  const even = () => arrange([first!.clip.id], { share: look!.layout === 'grid' ? 0.5 : 1 / parts.length });
  return <i className={css.seam} data-upright={seam.upright || undefined} style={{ [seam.upright ? 'left' : 'top']: `${seam.at * 100}%` }} title="Drag to give one of them more room. Double-click for equal parts" onPointerDown={drag} onDoubleClick={(e) => { e.stopPropagation(); even(); }} />;
}
