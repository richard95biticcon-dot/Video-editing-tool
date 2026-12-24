/** Everything the app can do and everything in the project, found by a few letters. */
import { exactFps, sequenceDuration } from '@cutroom/core';
import { Clock, Search, Sparkles } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { scrollToFrame } from '../editor/timeline/view';
import { useShownKey } from '../keys/store';
import { clock } from '../lib/format';
import type { Mode } from '../lib/router';
import { printCombo } from '../lib/shortcuts';
import { loadShelf, useShelfStore } from '../shelf/store';
import { getSequence } from '../state/project';
import { currentFrame, seekSeconds } from '../state/transport';
import { askCopilot } from '../state/view';
import { Dialog } from '../ui';
import { on, type Entry } from './entries';
import { everything } from './everything';
import { nearest, ranked } from './rank';
import { remember, useRecent } from './recent';
import css from './search.module.css';
import { closeSearch, giveBack, useCommandSearch } from './store';
import { clips } from './things';
import { readTime } from './time';

/** More than anybody looks through. Another letter finds the rest. */
const MOST = 60;
/** A long timeline must not push everything else off the list. */
const MOST_CLIPS = 10;
/** What people begin with, while there is nothing they used lately. */
const FIRST = ['edit.split', 'edit.clips', 'edit.match', 'project.import', 'project.record', 'make.video-words', 'jobs.pauses', 'jobs.captions', 'title.headline', 'app.export', 'settings.shortcuts'];

export function CommandSearch({ mode }: { mode: Mode }) {
  const open = useCommandSearch((s) => s.open);
  const chosen = useRef<Entry | null>(null);
  // The search is about the open project. It goes along with it.
  useEffect(() => closeSearch, []);
  useEffect(() => {
    if (open) return;
    const run = chosen.current?.run;
    chosen.current = null;
    // Once the window has let go of the keyboard. What is done then may want it for itself.
    setTimeout(() => {
      giveBack();
      run?.();
    });
  }, [open]);
  return (
    <Dialog open={open} onClose={closeSearch} title="Find anything" width={660} bare>
      <Finder mode={mode} onPick={(entry) => {
        chosen.current = entry;
        closeSearch();
      }} />
    </Dialog>
  );
}

function Finder({ mode, onPick }: { mode: Mode; onPick: (entry: Entry) => void }) {
  const [query, setQuery] = useState(() => useCommandSearch.getState().query);
  const [at, setAt] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const id = useId();
  const recent = useRecent((s) => s.ids);
  const saved = useShelfStore((s) => s.items);
  useEffect(() => {
    if (!saved) loadShelf();
  }, []);
  // How things stand is read once: the list must not change under the pointer while the AI works behind it.
  const all = useMemo(() => everything(mode, saved ?? []), [mode, saved]);
  const typed = query.trim();
  const onLine = useMemo(() => (typed.length > 1 ? clips() : []), [typed.length > 1]);
  const { hits, cut, loose } = useMemo((): ReturnType<typeof find> => {
    if (typed) return find(typed, all, onLine, recent);
    const known = new Map(all.map((entry) => [entry.id, entry]));
    const lately = recent.flatMap((one) => known.get(one) ?? []).slice(0, 8);
    return { hits: [...lately, ...FIRST.flatMap((one) => known.get(one) ?? []).filter((entry) => !entry.blocked && !lately.includes(entry))], cut: lately.length };
  }, [typed, all, onLine, recent]);

  const pick = (entry: Entry) => {
    if (entry.blocked) return;
    if (all.includes(entry)) remember(entry.id);
    onPick(entry);
  };
  const move = (to: number) => {
    setAt(to);
    requestAnimationFrame(() => list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }));
  };
  const press = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 8, PageUp: -8 }[event.key];
    if (step) {
      event.preventDefault();
      const next = at + step;
      // One step past an end goes on at the other. A page stops there.
      move(Math.abs(step) === 1 ? (next + hits.length) % hits.length : Math.max(0, Math.min(hits.length - 1, next)));
    } else if (event.key === 'Enter' && hits[at]) {
      event.preventDefault();
      pick(hits[at]);
    }
  };
  return (
    <>
      <div className={css.field}>
        <Search size={17} />
        <input
          autoFocus role="combobox" aria-expanded aria-controls={id} aria-activedescendant={`${id}-${at}`} aria-label="Find anything" spellCheck={false} autoComplete="off"
          placeholder="Find a function, an effect, a file, or type 0:12 to go there" value={query} onKeyDown={press}
          onChange={(e) => {
            setQuery(e.target.value);
            setAt(0);
            list.current?.scrollTo(0, 0);
          }}
        />
      </div>
      <div className={css.list} ref={list} id={id} role="listbox" aria-label="What was found">
        {!typed && cut > 0 && <h3>Used lately</h3>}
        {hits.map((entry, i) => (
          <div key={entry.id}>
            {!typed && i === cut && <h3>Good to begin with</h3>}
            {typed && i === 0 && loose && <p>Nothing fits all of "{typed}". These come closest:</p>}
            {typed && i === 0 && entry.id === ASK && <p>Nothing in the app or the project is called "{typed}". Try another word for it.</p>}
            <Line id={`${id}-${i}`} entry={entry} on={i === at} onPoint={() => i !== at && setAt(i)} onPick={() => pick(entry)} />
          </div>
        ))}
        {typed && cut > 0 && <p>{cut} more. Type another letter to see them.</p>}
      </div>
    </>
  );
}

function Line({ id, entry, on: active, onPoint, onPick }: { id: string; entry: Entry; on: boolean; onPoint: () => void; onPick: () => void }) {
  const { icon: Icon, label, detail, group, blocked, ai, shortcut } = entry;
  const key = useShownKey(shortcut ?? '');
  return (
    <div className={css.line} id={id} role="option" aria-selected={active} aria-disabled={Boolean(blocked) || undefined} data-ai={ai} onPointerMove={onPoint} onClick={onPick}>
      <Icon size={15} />
      <span className={css.label}>{label}</span>
      <small title={blocked ?? detail}>{blocked ?? detail}</small>
      <i>{group}</i>
      {key && <kbd>{printCombo(key)}</kbd>}
    </div>
  );
}

const ASK = 'ask';

/** `cut` counts what fits too but is not shown. `loose`: nothing fits all that was typed, these only come close. */
function find(typed: string, all: Entry[], onLine: Entry[], recent: readonly string[]): { hits: Entry[]; cut: number; loose?: boolean } {
  const found = ranked(typed, [...all, ...onLine], recent);
  let left = MOST_CLIPS;
  const mixed = found.filter((entry) => !onLine.includes(entry) || left-- > 0);
  const time = jump(typed);
  const ask: Entry = { id: ASK, label: `Ask the AI: "${typed}"`, group: 'Copilot', icon: Sparkles, ai: true, run: () => askCopilot(typed) };
  const close = found.length || time ? [] : nearest(typed, all);
  return { hits: [...(time?.first ? [time.entry] : []), ...mixed.slice(0, MOST), ...(time && !time.first ? [time.entry] : []), ...close, ask], cut: found.length - Math.min(mixed.length, MOST), loose: close.length > 0 };
}

/** `first` is false for what may well mean something else: a bare number, or "9:16" on a timeline of a minute. */
function jump(typed: string): { entry: Entry; first: boolean } | null {
  const seq = getSequence();
  const end = sequenceDuration(seq) / exactFps(seq.fps);
  const read = readTime(typed, seq.fps, end);
  if (!read) return null;
  const { seconds, sure } = read;
  const beyond = seconds > end + 0.02;
  const label = `Jump to ${clock(Math.floor(seconds))}${seconds % 1 ? (seconds % 1).toFixed(2).slice(1) : ''}`;
  const run = () => on('edit', () => {
    seekSeconds(seconds);
    scrollToFrame(currentFrame());
  });
  return { first: sure && !beyond, entry: { id: 'jump', label, group: 'Timeline', icon: Clock, ...(beyond ? { blocked: `The timeline ends at ${clock(end)}.` } : {}), run } };
}
