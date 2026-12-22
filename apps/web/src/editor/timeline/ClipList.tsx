/** Every clip of the timeline in the order in which it plays: find one, jump to it, or select all that were found. */
import { exactFps, findClip } from '@cutroom/core';
import { ListVideo, Search, X } from 'lucide-react';
import { useDeferredValue, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent } from 'react';
import { keysOf } from '../../keys/store';
import { clock, plural } from '../../lib/format';
import { comboOf } from '../../lib/shortcuts';
import { activeSequence, getSequence, select, useProject, useProjectStore } from '../../state/project';
import { useTransport } from '../../state/transport';
import { setView } from '../../state/view';
import { Button, Empty, IconButton, RightClick, Select, type MenuEntry } from '../../ui';
import { SHOWN, clipRows, findRows, rowAt, type Shown } from '../clipRows';
import { goToClip, listAsked } from '../goTo';
import css from './clipList.module.css';
import { clipEntries } from './menus';

const ROW = 28;
/** Rows drawn beyond what can be seen, so that scrolling shows no gaps. */
const SPARE = 10;

export function ClipList() {
  const project = useDeferredValue(useProject((p) => p));
  const seq = activeSequence(project);
  const selection = useProjectStore((s) => s.selection);
  const [query, setQuery] = useState('');
  const [shown, setShown] = useState<Shown>('all');
  const rows = useMemo(() => clipRows(project, seq), [project, seq]);
  const found = useMemo(() => findRows(rows, query, shown), [rows, query, shown]);
  const field = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const id = useId();
  const { top, height, onScroll } = useWindow(list);
  const chosen = useMemo(() => new Set(selection), [selection]);
  const lead = selection.at(-1);
  const leadAt = useMemo(() => found.findIndex((row) => row.id === lead), [found, lead]);
  const now = useTransport((s) => rowAt(found, s.frame));
  /** Where a selection with shift began. */
  const anchor = useRef<string | null>(null);

  useEffect(() => {
    if (listAsked.on) field.current?.focus();
    listAsked.on = false;
  }, []);
  // What is selected on the timeline is shown here too. Typing begins at the top.
  useLayoutEffect(() => {
    const element = list.current;
    if (!element || leadAt < 0) return;
    if (leadAt * ROW < element.scrollTop) element.scrollTop = leadAt * ROW;
    else if ((leadAt + 1) * ROW > element.scrollTop + element.clientHeight) element.scrollTop = (leadAt + 1) * ROW - element.clientHeight;
  }, [lead, leadAt]);

  const go = (index: number) => {
    const row = found[Math.max(0, Math.min(found.length - 1, index))];
    if (!row) return;
    anchor.current = row.id;
    goToClip(row.id);
  };
  const press = (event: MouseEvent, index: number) => {
    const from = found.findIndex((row) => row.id === (anchor.current ?? lead));
    if (event.shiftKey && from >= 0) select(found.slice(Math.min(from, index), Math.max(from, index) + 1).map((row) => row.id));
    else if (event.metaKey || event.ctrlKey) select([found[index]!.id], 'toggle');
    else go(index);
  };
  /** From the field the first arrow goes to the first row. In the list it goes on from the clip that is selected, or from the playhead. */
  const walk = (event: KeyboardEvent, inField: boolean) => {
    const start = leadAt >= 0 ? leadAt : now;
    const to = { ArrowDown: start + 1, ArrowUp: start - 1, PageDown: start + 10, PageUp: start - 10, ...(inField ? {} : { Home: 0, End: found.length - 1 }), Enter: Math.max(0, leadAt) }[event.key];
    if (to === undefined || event.metaKey || event.ctrlKey || event.altKey) return;
    event.preventDefault();
    event.stopPropagation();
    go(inField && leadAt < 0 ? 0 : to);
    list.current?.focus();
  };
  const type = (event: KeyboardEvent<HTMLInputElement>) => {
    if (keysOf('edit.clips').includes(comboOf(event.nativeEvent))) {
      event.preventDefault();
      setView({ clipList: false });
    } else if (event.key === 'Escape') {
      if (query) setQuery('');
      else event.currentTarget.blur();
    } else if (!event.nativeEvent.isComposing) walk(event, true);
  };
  const under = useRef<string | null>(null);
  const entries = (): MenuEntry[] => {
    const hit = under.current ? findClip(getSequence(), under.current) : null;
    if (!hit) return [];
    if (!useProjectStore.getState().selection.includes(hit.clip.id)) select([hit.clip.id]);
    return clipEntries(hit.clip, hit.track, useProjectStore.getState().selection);
  };

  const first = Math.max(0, Math.floor(top / ROW) - SPARE);
  const fps = exactFps(seq.fps);
  return (
    <>
      <div className={css.head}>
        <label>
          <Search size={13} />
          <input ref={field} data-find-clip value={query} placeholder="Find a clip" aria-label="Find a clip on the timeline" aria-controls={id} spellCheck={false} onKeyDown={type} onChange={(e) => {
            setQuery(e.target.value);
            list.current?.scrollTo(0, 0);
          }} />
          {query && <button type="button" aria-label="Clear the search" onClick={() => { setQuery(''); field.current?.focus(); }}><X size={12} /></button>}
        </label>
        <Select className={css.kind} label="Kind of clip" value={shown} onChange={(value) => setShown(value as Shown)} options={Object.entries(SHOWN).map(([value, { label }]) => ({ value, label }))} />
        <IconButton size="sm" label="Close the list" shortcut="edit.clips" icon={<X size={14} />} onClick={() => setView({ clipList: false })} />
      </div>
      {found.length > 0 ? (
        <RightClick entries={entries}>
          <div
            ref={list} id={id} className={css.list} role="listbox" aria-label="Clips on the timeline" aria-multiselectable tabIndex={0} aria-activedescendant={lead && leadAt >= 0 ? `${id}-${lead}` : undefined}
            onScroll={onScroll} onKeyDown={(e) => walk(e, false)}
            onContextMenuCapture={(e) => { under.current = (e.target as HTMLElement).closest<HTMLElement>('[data-row]')?.dataset.row ?? null; }}
          >
            <div style={{ height: found.length * ROW }}>
              {found.slice(first, first + Math.ceil(height / ROW) + 2 * SPARE).map((row, i) => (
                <div
                  key={row.id} id={`${id}-${row.id}`} className={css.row} role="option" aria-selected={chosen.has(row.id)} aria-posinset={first + i + 1} aria-setsize={found.length}
                  data-row={row.id} data-off={row.off || undefined} data-now={first + i === now || undefined} title={`${row.name}\n${row.track}, ${(row.duration / fps).toFixed(1)} s`}
                  style={{ top: (first + i) * ROW, '--c': `var(--clip-${row.look})` } as CSSProperties} onClick={(e) => press(e, first + i)}
                >
                  <span>{row.name}</span>
                  <small>{row.track}</small>
                  <time>{clock(row.start / fps)}</time>
                </div>
              ))}
            </div>
          </div>
        </RightClick>
      ) : rows.length === 0 ? <Empty icon={<ListVideo size={20} />} title="The timeline is still empty">Every clip you put on it is listed here.</Empty> : (
        <Empty icon={<Search size={20} />} title="No clip found" actions={<Button size="sm" onClick={() => { setQuery(''); setShown('all'); }}>Show all {rows.length}</Button>}>Names, spoken words, files, tracks and effects are searched.</Empty>
      )}
      {found.length > 0 && (
        <div className={css.foot}>
          <span>{found.length < rows.length ? `${found.length} of ${plural(rows.length, 'clip')}` : plural(rows.length, 'clip')}</span>
          <Button size="sm" variant="ghost" title="To change them together in the inspector" onClick={() => select(found.map((row) => row.id))}>Select {found.length < rows.length ? 'these' : 'all'}</Button>
        </div>
      )}
    </>
  );
}

/** The part of a long list that can be seen. */
function useWindow(list: { current: HTMLDivElement | null }) {
  const [seen, setSeen] = useState({ top: 0, height: 400 });
  const measure = () => {
    const element = list.current;
    // In whole rows, so that scrolling within one draws nothing again.
    if (element) setSeen((was) => (Math.floor(was.top / ROW) === Math.floor(element.scrollTop / ROW) && was.height === element.clientHeight ? was : { top: element.scrollTop, height: element.clientHeight }));
  };
  useLayoutEffect(() => {
    measure();
    const observer = new ResizeObserver(measure);
    if (list.current) observer.observe(list.current);
    return () => observer.disconnect();
  }, []);
  return { ...seen, onScroll: measure };
}
