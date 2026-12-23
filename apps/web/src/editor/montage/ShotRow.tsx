/** The shots of a montage in the order in which they are seen. */
import type { Project } from '@cutroom/core';
import { Plus, X } from 'lucide-react';
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { pickAssets, Thumb, useDrop } from '../../kit';
import { cx } from '../../lib/format';
import { dragPointer, type DragMove } from '../../lib/pointer';
import css from './montage.module.css';

interface Props {
  assets: Project['assets'];
  ids: string[];
  /** Files that found no place. */
  left: ReadonlySet<string>;
  onAdd: (ids: string[]) => void;
  onMove: (from: number, to: number) => void;
  onRemove: (id: string) => void;
}

/** Pixels from the edge of a long list in which it scrolls while something is dragged. */
const EDGE = 18;

export function ShotRow({ assets, ids, left, onAdd, onMove, onRemove }: Props) {
  const root = useRef<HTMLUListElement>(null);
  const [drag, setDrag] = useState<{ from: number; to: number } | null>(null);
  const { over, target } = useDrop({ kinds: ['video', 'image'], onAssets: onAdd });
  const choose = () => void pickAssets({ title: 'Add shots', about: 'Films and photos.', kinds: ['video', 'image'], multiple: true, fits: (a) => !ids.includes(a.id) }).then((more) => more.length && onAdd(more));

  /** The place in front of which it would be put. */
  const placeAt = ({ x, y }: DragMove): number => {
    const boxes = [...root.current!.querySelectorAll('[data-shot]')].map((item) => item.getBoundingClientRect());
    const row = boxes.filter((b) => y >= b.top - 4 && y <= b.bottom + 4);
    if (!row.length) return y < (boxes[0]?.top ?? 0) ? 0 : boxes.length;
    const after = row.findLast((b) => x > b.left + b.width / 2);
    return after ? boxes.indexOf(after) + 1 : boxes.indexOf(row[0]!);
  };
  const press = (from: number) => (event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    let to = from;
    dragPointer(event, {
      move: (m) => setDrag({ from, to: (to = placeAt(m)) }),
      tick({ y }) {
        const list = root.current!;
        const { top, bottom } = list.getBoundingClientRect();
        const before = list.scrollTop;
        list.scrollTop += y < top + EDGE ? -6 : y > bottom - EDGE ? 6 : 0;
        return list.scrollTop !== before;
      },
      end() {
        setDrag(null);
        if (to !== from && to !== from + 1) onMove(from, to);
      },
      cancel: () => setDrag(null),
    });
  };
  const keys = (i: number) => (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Delete' || event.key === 'Backspace') onRemove(ids[i]!);
    else if (event.altKey && event.key === 'ArrowLeft' && i > 0) onMove(i, i - 1);
    else if (event.altKey && event.key === 'ArrowRight' && i < ids.length - 1) onMove(i, i + 2);
    else return;
    event.preventDefault();
    event.stopPropagation();
  };

  return (
    <ul ref={root} className={cx(css.shots, over && css.over)} aria-label="Shots" {...target}>
      {ids.map((id, i) => {
        const asset = assets[id]!;
        const parts = asset.subclips?.length ?? 0;
        const why = left.has(id) ? ' It finds no place: the music is over before, or it is shorter than a beat.' : parts ? ` ${parts === 1 ? 'Its marked part is' : `Its ${parts} marked parts are`} used.` : '';
        return (
          <li key={id} data-shot data-left={left.has(id) || undefined} data-dragged={drag?.from === i || undefined} data-before={(drag && drag.to === i) || undefined} data-after={(drag && drag.to === ids.length && i === ids.length - 1) || undefined}>
            <button type="button" aria-label={`Shot ${i + 1}: ${asset.name}`} title={`${asset.name}.${why} Drag it to another place, or press Alt and an arrow key.`} onPointerDown={press(i)} onKeyDown={keys(i)}>
              <Thumb asset={asset} className={css.thumb} />
              <b>{i + 1}</b>
            </button>
            <button type="button" className={css.away} aria-label={`Leave out ${asset.name}`} title="Leave it out" onClick={() => onRemove(id)}><X size={11} strokeWidth={2.6} /></button>
          </li>
        );
      })}
      <li><button type="button" className={css.add} aria-label="Add shots" title="Add films and photos" onClick={choose}><Plus size={16} />{!ids.length && <span>Choose films and photos, or drop them here</span>}</button></li>
    </ul>
  );
}
