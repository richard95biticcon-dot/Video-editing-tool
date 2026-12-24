import type { Asset, PaperLine } from '@cutroom/core';
import { GripVertical, ImagePlus, ListChecks, Play, Plus, Redo2, Square, Undo2, X } from 'lucide-react';
import { Fragment, memo, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { pickAsset, Thumb } from '../../kit';
import { clock, plural } from '../../lib/format';
import { dragPointer } from '../../lib/pointer';
import { redo, undo, useProject } from '../../state/project';
import { Button, Empty, IconButton, Menu, Tip } from '../../ui';
import { Fix, type Fixing } from './Fix';
import { asTheyAre, hasPicture, isUsed, withChange, withMoved, type Entry, type Row } from './lines';
import { stopHearing, useHearing } from './listening';
import css from './paper.module.css';
import { markIn } from './Said';

interface CutProps {
  paper: PaperLine[];
  rows: Row[];
  colors: ReadonlyMap<string, string>;
  /** How long it will be, without the pauses that go. */
  seconds: number;
  after: string | null;
  footage: Asset[];
  note?: ReactNode;
  /** What undo would take back, when it belongs to this window. */
  back: boolean;
  forth: boolean;
  onAfter: (id: string | null) => void;
  onWrite: (lines: Entry[]) => void;
  /** Null while nothing is known about what was said. */
  onSuggest: (() => void) | null;
  onListen: () => void;
  onFootage: () => void;
  onForget: (assetId: string) => void;
}

/** Above this many, what was left out would bury what is used. */
const MANY = 40;

/** The lines that are used, in the order of the video, with what was left out in between. */
export function Cut({ paper, rows, colors, seconds, after, footage, note, back, forth, onAfter, onWrite, onSuggest, onListen, onFootage, onForget }: CutProps) {
  const used = paper.filter(isUsed);
  const out = paper.length - used.length;
  const [asked, setAsked] = useState<boolean | null>(null);
  const showOut = asked ?? out <= MANY;
  const list = useRef<HTMLOListElement>(null);
  /** The line that is being dragged, and the one it would land in front of: null is the end. */
  const [drag, setDrag] = useState<{ id: string; before: string | null } | null>(null);
  const listening = useHearing((s) => s.whole);
  const before = useRef(used);
  useEffect(() => {
    const fresh = used.filter((l) => !before.current.some((was) => was.id === l.id));
    before.current = used;
    // A line that was just taken in should be seen, wherever its place is, and of a new list the beginning.
    if (fresh.length === 1) list.current?.querySelector(`[data-id="${fresh[0]!.id}"]`)?.scrollIntoView({ block: 'nearest' });
    else if (fresh.length === used.length) list.current?.scrollTo({ top: 0 });
  }, [paper]);

  const lift = (id: string, down: PointerEvent) => {
    const box = list.current!;
    const inFront = (y: number): string | null => {
      const others = [...box.querySelectorAll<HTMLElement>('[data-id]')].filter((row) => row.dataset.id !== id);
      return others.find((row) => { const { top, height } = row.getBoundingClientRect(); return y < top + height / 2; })?.dataset.id ?? null;
    };
    let target: string | null = id;
    dragPointer({ clientX: down.clientX, clientY: down.clientY, pointerId: down.pointerId, currentTarget: box }, {
      move: ({ y }) => setDrag({ id, before: (target = inFront(y)) }),
      tick: ({ y }) => {
        const { top, bottom } = box.getBoundingClientRect();
        const at = box.scrollTop;
        box.scrollTop += y < top + 30 ? -9 : y > bottom - 30 ? 9 : 0;
        return box.scrollTop !== at;
      },
      end: () => {
        setDrag(null);
        onWrite(withMoved(paper, id, target));
      },
      cancel: () => setDrag(null),
    });
  };
  const step = (id: string, event: KeyboardEvent) => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    const at = used.findIndex((l) => l.id === id);
    if (event.key === 'ArrowUp' ? at < 1 : at >= used.length - 1) return;
    onWrite(withMoved(paper, id, event.key === 'ArrowUp' ? used[at - 1]!.id : (used[at + 2]?.id ?? null)));
  };
  const show = async (id: string) => {
    const over = await pickAsset({ title: 'Footage over this line', kinds: ['video', 'image'], fits: hasPicture });
    if (over) onWrite(withChange(paper, id, { over }));
  };
  const does = useSteady<Does>({
    choose: (id) => onAfter(after === id ? null : id),
    lift, step,
    show: (id) => void show(id),
    bare: (id) => onWrite(withChange(paper, id, { over: null })),
    remove: (id) => onWrite(asTheyAre(paper.filter((l) => l.id !== id))),
  });

  return (
    <section className={css.side} aria-label="The cut">
      <header>
        <h3>The cut</h3>
        <span className={css.total}>{used.length > 0 && <>{plural(used.length, 'line')}, <b>{clock(seconds)}</b></>}</span>
        {out > 0 && <Button size="sm" variant="ghost" aria-pressed={showOut} onClick={() => setAsked(!showOut)}>{showOut ? `Hide ${out} left out` : `Show ${out} left out`}</Button>}
        <IconButton size="sm" label="Undo" shortcut="app.undo" icon={<Undo2 size={14} />} disabled={!back} onClick={undo} />
        <IconButton size="sm" label="Redo" shortcut="app.redo" icon={<Redo2 size={14} />} disabled={!forth} onClick={redo} />
        <IconButton size="sm" label={listening ? 'Stop' : 'Listen to the cut'} icon={listening ? <Square size={12} fill="currentColor" /> : <Play size={13} fill="currentColor" />} disabled={!used.length} onClick={listening ? stopHearing : onListen} />
      </header>
      {note}
      {paper.length ? (
        <ol ref={list} className={css.scroll} data-dragging={drag ? true : undefined}>
          {rows.map((row) => {
            const { line, speaker } = row;
            const { id } = line;
            const landing = drag?.before === id || undefined;
            if (!row.number) {
              const text = row.runs.map((r) => r.text).join(' ');
              return showOut && (
                <li key={id} data-id={id} data-out data-landing={landing}>
                  <span title={text}>{text}</span><small>{line.out}</small>
                  <Button size="sm" variant="ghost" onClick={() => onWrite(withChange(paper, id, { out: null }))}>Use it</Button>
                </li>
              );
            }
            return <Used key={id} row={row} color={speaker && colors.get(speaker)} chosen={after === id} landing={landing} lifted={drag?.id === id || undefined} does={does} />;
          })}
          <li className={css.end} data-landing={(drag && drag.before === null) || undefined}>{after ? 'New lines go behind the marked one. Click it again to add at the end.' : 'New lines go here. Click a line to add behind it.'}</li>
        </ol>
      ) : <Empty title="Nothing chosen yet" actions={onSuggest && <Button icon={<ListChecks size={14} />} onClick={onSuggest}>Suggest a first cut</Button>}>Click lines on the left in the order of the video, or mark only some words of them. Or begin with a suggestion.</Empty>}
      <footer>
        <Tip label="Goes over the longer stretches, and over lines that mention what it shows"><span>Other footage</span></Tip>
        {footage.map((asset) => (
          <Menu key={asset.id} trigger={<button type="button" aria-label={`${asset.name}: more`} title={asset.name}><Thumb asset={asset} scrub={false} badge={false} /></button>} entries={[{ heading: asset.name }, { label: 'Leave it out', run: () => onForget(asset.id) }]} />
        ))}
        <Button size="sm" variant="ghost" icon={<Plus size={13} />} onClick={onFootage}>Add</Button>
      </footer>
    </section>
  );
}

/** What can be done with a line, by its id. */
interface Does {
  /** New lines go behind it. */
  choose: (id: string) => void;
  lift: (id: string, down: PointerEvent) => void;
  step: (id: string, event: KeyboardEvent) => void;
  /** Asks for footage to show over it. */
  show: (id: string) => void;
  bare: (id: string) => void;
  remove: (id: string) => void;
}

/** The same functions every time, so that rows are not drawn again because of them. A call reaches the newest version. */
function useSteady<T extends object>(functions: T): T {
  const latest = useRef(functions);
  latest.current = functions;
  return useMemo(() => Object.fromEntries(Object.keys(functions).map((key) => [key, (...args: unknown[]) => (latest.current as Record<string, (...args: unknown[]) => void>)[key]!(...args)])) as T, []);
}

interface UsedProps {
  row: Row;
  color: string | undefined;
  chosen: boolean;
  landing: boolean | undefined;
  lifted: boolean | undefined;
  does: Does;
}

const Used = memo(function Used({ row: { line, number, runs, said, seconds, speaker }, color, chosen, landing, lifted, does }: UsedProps) {
  const over = useProject((p) => (line.over ? p.assets[line.over] : undefined));
  const playing = useHearing((s) => s.id === line.id);
  const [fixing, setFixing] = useState<Fixing>(null);
  const words = useRef<HTMLParagraphElement>(null);
  return (
    <li data-id={line.id} data-chosen={chosen || undefined} data-landing={landing} data-lifted={lifted} data-playing={playing || undefined}>
      <button type="button" className={css.grip} aria-label={`Line ${number}: drag it, or move it with the arrow keys`} title="Drag it, or move it with the arrow keys" onPointerDown={(e) => does.lift(line.id, e)} onKeyDown={(e) => does.step(line.id, e)}><span>{number}</span><GripVertical size={13} /></button>
      <div role="button" tabIndex={0} aria-pressed={chosen} onClick={() => does.choose(line.id)} onDoubleClick={() => said && setFixing({ mark: markIn(words.current!) })} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); does.choose(line.id); } }}>
        {speaker && <b style={{ '--c': color } as CSSProperties}>{speaker}</b>}
        <p ref={words}>{runs.length ? runs.map(({ text, on }, i) => <Fragment key={i}>{i > 0 && ' '}{on ? text : <s>{text}</s>}</Fragment>) : 'The words of this line are not in the transcript any more.'}</p>
      </div>
      {said ? <Fix className={css.faint} line={{ assetId: line.assetId, ...said }} fixing={fixing} onFixing={setFixing} /> : <span />}
      {over ? (
        <Menu align="end" trigger={<button type="button" className={css.over} aria-label={`${over.name} is shown over it`} title={`"${over.name}" is shown over it`}><Thumb asset={over} scrub={false} badge={false} /></button>} entries={[{ heading: over.name }, { label: 'Another file…', run: () => does.show(line.id) }, { label: 'Nothing over it', run: () => does.bare(line.id) }]} />
      ) : <IconButton size="sm" className={css.faint} label="Show other footage over this line" icon={<ImagePlus size={13} />} onClick={() => does.show(line.id)} />}
      <small>{seconds.toFixed(1)} s</small>
      <IconButton size="sm" className={css.faint} label="Take it off" icon={<X size={13} />} onClick={() => does.remove(line.id)} />
    </li>
  );
});
