import type { Asset, ClipCandidate, TranscriptWord } from '@cutroom/core';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { placeText } from '../../editor/panels/transcript/text';
import { dragPointer } from '../../lib/pointer';
import { endLive } from '../../state/project';
import { setEdge, trim } from './edits';
import { Film, Needle, useWidth } from './Film';
import { placesOf, snapTo, stepEdge, wholeLines, type Line } from './moments';
import { seekStage } from './playback';
import css from './strip.module.css';

const windowFor = ({ start, end }: ClipCandidate, duration: number) => {
  const room = Math.max(5, (end - start) * 0.3);
  return { from: Math.max(0, start - room), to: Math.min(duration, end + room) };
};

/** The moment on a strip of film and sound, with a bit of what lies around it. Both ends can be dragged; they snap to words and laughs. */
export function Strip({ asset, moment, words, lines }: { asset: Asset; moment: ClipCandidate; words: TranscriptWord[]; lines: Line[] }) {
  const { id, start, end, opening } = moment;
  const box = useRef<HTMLDivElement>(null);
  const width = useWidth(box);
  const [dragging, setDragging] = useState(false);
  const [view, setView] = useState(() => windowFor(moment, asset.duration));
  const places = useMemo(() => placesOf(words, lines), [words, lines]);

  // The view stands still during a drag, and moves on afterwards when an end has come close to its edge.
  useEffect(() => {
    if (dragging) return;
    const margin = (view.to - view.from) * 0.06;
    const tight = (start < view.from + margin && view.from > 0) || (end > view.to - margin && view.to < asset.duration) || end - start < (view.to - view.from) * 0.3;
    if (tight) setView(windowFor(moment, asset.duration));
  }, [dragging, start, end]);

  const perSecond = width / (view.to - view.from);
  const x = (seconds: number) => (seconds - view.from) * perSecond;
  const timeAt = (clientX: number) => view.from + (clientX - box.current!.getBoundingClientRect().left) / perSecond;
  const press = (edge: 'start' | 'end') => (down: PointerEvent<HTMLElement>) => {
    if (down.button !== 0) return;
    down.stopPropagation();
    const grab = timeAt(down.clientX) - moment[edge];
    const over = () => {
      endLive();
      setDragging(false);
    };
    dragPointer(down, {
      start: () => setDragging(true),
      move: ({ x: at, event }) => {
        const wanted = Math.min(view.to, Math.max(view.from, timeAt(at) - grab));
        const seconds = event.altKey ? wanted : snapTo(places, edge, wanted);
        trim(id, edge, seconds, lines);
        seekStage(edge === 'start' ? seconds : Math.max(0, seconds - 0.05));
      },
      end: over, cancel: over, threshold: 2,
    });
  };
  const step = (edge: 'start' | 'end') => (event: KeyboardEvent) => {
    const direction = { ArrowLeft: -1, ArrowRight: 1 }[event.key] as 1 | -1 | undefined;
    if (!direction) return;
    event.preventDefault();
    event.stopPropagation();
    // Without words to step to, a tenth of a second or a whole one.
    const next = places.length ? stepEdge(event.shiftKey ? wholeLines(lines) : places, edge, moment[edge], direction) : moment[edge] + direction * (event.shiftKey ? 1 : 0.1);
    setEdge(id, edge, next, lines);
  };
  const handle = (edge: 'start' | 'end') => (
    <button
      type="button"
      role="slider"
      className={css.handle}
      data-edge={edge}
      style={{ left: x(moment[edge]) }}
      aria-label={edge === 'start' ? 'Where it starts' : 'Where it ends'}
      aria-valuemin={0}
      aria-valuemax={Math.round(asset.duration)}
      aria-valuenow={Math.round(moment[edge])}
      aria-valuetext={placeText(moment[edge])}
      title={places.length ? 'Drag to trim. Hold Alt to ignore words. Arrow keys move by word, with Shift by sentence.' : 'Drag to trim. Arrow keys move by a tenth of a second, with Shift by a second.'}
      onPointerDown={press(edge)}
      onKeyDown={step(edge)}
    />
  );

  return (
    <div
      ref={box}
      className={css.strip}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        seekStage(timeAt(e.clientX));
        dragPointer(e, { move: ({ x: at }) => seekStage(Math.min(view.to, Math.max(view.from, timeAt(at)))) });
      }}
    >
      <Film asset={asset} from={view.from} to={view.to} width={width} film={38} wave={24} />
      {width > 0 && (
        <>
          <i className={css.dim} style={{ left: 0, width: Math.max(0, x(start)) }} />
          <i className={css.dim} style={{ left: x(end), right: 0 }} />
          <i className={css.frame} style={{ left: x(start), width: Math.max(0, x(end) - x(start)) }} />
          {opening && <i className={css.teaser} style={{ left: x(opening.start), width: Math.max(3, (opening.end - opening.start) * perSecond) }} title="Played first, as a teaser" />}
          <Needle from={view.from} to={view.to} width={width} />
          {handle('start')}
          {handle('end')}
        </>
      )}
    </div>
  );
}
