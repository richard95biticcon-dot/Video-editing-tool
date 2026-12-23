import type { Asset, Range } from '@cutroom/core';
import { Film as FilmIcon } from 'lucide-react';
import { useRef, useState, type PointerEvent } from 'react';
import { placeText } from '../../editor/panels/transcript/text';
import { dragPointer } from '../../lib/pointer';
import { useProject } from '../../state/project';
import { Empty } from '../../ui';
import { Film, Needle, useWidth } from './Film';
import { seekStage, useStage } from './playback';
import css from './source.module.css';

/** The whole recording at a glance, with the moments that are in it. A click goes there. Dragging looks through it, or with `onMark` marks a stretch of it. */
export function Overview({ asset, onMark }: { asset: Asset; onMark?: (stretch: Range) => void }) {
  const candidates = useProject((p) => p.clip.candidates);
  const time = useStage((s) => Math.round(s.time));
  const box = useRef<HTMLDivElement>(null);
  const width = useWidth(box);
  const [marked, setMarked] = useState<Range | null>(null);
  if (!asset.duration) return <div ref={box} className={css.overview} style={{ height: 78 }}><Empty icon={<FilmIcon size={18} />} title="The file is still being read." /></div>;
  const timeAt = (clientX: number) => Math.min(1, Math.max(0, (clientX - box.current!.getBoundingClientRect().left) / width)) * asset.duration;
  const place = ({ start, end }: Range) => ({ left: `${(start / asset.duration) * 100}%`, width: `${((end - start) / asset.duration) * 100}%` });
  const press = (down: PointerEvent<HTMLElement>) => {
    if (down.button !== 0) return;
    const from = timeAt(down.clientX);
    seekStage(from);
    const stretch = (x: number): Range => ({ start: Math.min(from, timeAt(x)), end: Math.max(from, timeAt(x)) });
    dragPointer(down, {
      move: ({ x }) => {
        seekStage(timeAt(x));
        if (onMark) setMarked(stretch(x));
      },
      end: ({ x }) => {
        setMarked(null);
        const made = stretch(x);
        if (made.end - made.start >= 1) onMark?.(made);
      },
      cancel: () => setMarked(null),
    });
  };
  return (
    <div
      ref={box}
      className={css.overview}
      role="slider"
      tabIndex={0}
      aria-label="Place in the recording"
      aria-valuemin={0}
      aria-valuemax={Math.round(asset.duration)}
      aria-valuenow={time}
      data-mark={!!onMark || undefined}
      onPointerDown={press}
      onKeyDown={(e) => {
        const by = { ArrowLeft: -5, ArrowRight: 5 }[e.key];
        if (!by) return;
        e.preventDefault();
        seekStage(Math.min(asset.duration, useStage.getState().time + by));
      }}
    >
      <Film asset={asset} from={0} to={asset.duration} width={width} film={48} wave={30} />
      {candidates.filter((c) => c.assetId === asset.id && c.status !== 'rejected').map((c) => <b key={c.id} style={place(c)} title={`${placeText(c.start)} to ${placeText(c.end)}`} />)}
      {width > 0 && <Needle from={0} to={asset.duration} width={width} />}
      {marked && <i className={css.marked} style={place(marked)} data-late={marked.end > asset.duration / 2 || undefined}><small>{placeText(marked.start)} to {placeText(marked.end)}, {Math.round(marked.end - marked.start)} s</small></i>}
    </div>
  );
}
