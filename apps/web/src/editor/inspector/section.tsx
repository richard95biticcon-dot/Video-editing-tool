/** The folding parts of the inspector, and the search that hides whatever does not match. */
import { ChevronRight, RotateCcw } from 'lucide-react';
import { createContext, useContext, useEffect, useMemo, type MouseEvent, type ReactNode } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { cx } from '../../lib/format';
import { IconButton } from '../../ui';
import css from './inspector.module.css';

/** Which parts are open, by id. A part that was never touched follows its own default. */
const useFolds = create<{ open: Record<string, boolean> }>()(persist(() => ({ open: {} as Record<string, boolean> }), { name: 'cutroom.inspector', version: 1 }));

/** Opens a part, and with `show` brings it into view. */
export function openSection(id: string, show = false): void {
  useFolds.setState((s) => ({ open: { ...s.open, [id]: true } }));
  // What has no title of its own lies at the top of its section: "color.match" in "color".
  const place = () => [id, id.split('.')[0]!].map((name) => document.querySelector(`[data-fold="${name}"]`)).find(Boolean);
  if (show) requestAnimationFrame(() => place()?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
}

/** `trail` holds the names of the parts around a control, so "shadow blur" finds the blur inside Shadow. */
const Search = createContext<{ parts: string[]; trail: string }>({ parts: [], trail: '' });

export function Searching({ query, children }: { query: string; children: ReactNode }) {
  const value = useMemo(() => ({ parts: query.toLowerCase().split(/\s+/).filter(Boolean), trail: '' }), [query]);
  return <Search.Provider value={value}>{children}</Search.Provider>;
}

/** Whether a control with these names should be on screen. */
export function useHit(...names: (string | undefined)[]): boolean {
  const { parts, trail } = useContext(Search);
  if (!parts.length) return true;
  const text = `${trail} ${names.join(' ')}`.toLowerCase();
  return parts.every((part) => text.includes(part));
}

interface FoldProps {
  id: string;
  title: string;
  /** Other names people look for. */
  words?: string;
  /** What it is for, shown over the title. */
  about?: string;
  /** How things stand, in two or three words, for when it is folded. */
  summary?: ReactNode;
  /** Something in here is not as it was when the clip was new. */
  changed?: boolean;
  onReset?: () => void;
  /** Controls at the end of the title line. */
  aside?: ReactNode;
  /** Open until the user folds it. */
  open?: boolean;
  /** Everything in here is done by the AI. */
  ai?: boolean;
  children: ReactNode;
}

/** The sections on screen. */
const sections = new Set<string>();
const all = (open: boolean): Record<string, boolean> => Object.fromEntries([...sections].map((id) => [id, open]));
export function foldAll(open: boolean): void {
  useFolds.setState((s) => ({ open: { ...s.open, ...all(open) } }));
}

function Fold({ id, title, words = '', about, summary, changed, onReset, aside, open = false, ai, group, children }: FoldProps & { group?: boolean }) {
  const { parts, trail } = useContext(Search);
  const searching = parts.length > 0;
  const shown = useFolds((s) => s.open[id] ?? open) || searching;
  const inner = useMemo(() => ({ parts, trail: `${trail} ${title} ${words} ${about ?? ''}` }), [parts, trail, title, words, about]);
  useEffect(() => {
    if (group) return;
    sections.add(id);
    return () => void sections.delete(id);
  }, [id, group]);
  const toggle = (event: MouseEvent) => {
    const others = event.altKey && !group ? all(false) : {};
    useFolds.setState((s) => ({ open: { ...s.open, ...others, [id]: event.altKey || !shown } }));
  };
  return (
    <section className={cx(css.fold, group && css.group)} data-fold={id} data-ai={ai}>
      <header className={css.bar}>
        <button type="button" aria-expanded={shown} onClick={toggle} title={about ?? (group ? undefined : 'Alt-click opens this one and folds the others')}>
          <ChevronRight size={12} />
          <span>{title}</span>
          {changed && <i title="Something here was changed" />}
          {!shown && summary !== undefined && <small>{summary}</small>}
        </button>
        {changed && onReset && <IconButton size="sm" label={`Reset ${title.toLowerCase()}`} icon={<RotateCcw size={12} />} onClick={onReset} />}
        {aside}
      </header>
      {shown && (
        <Search.Provider value={inner}>
          <div className={css.body}>{children}</div>
        </Search.Provider>
      )}
    </section>
  );
}

export const Section = (props: FoldProps) => <Fold {...props} />;
/** A smaller part inside a section. */
export const Group = (props: FoldProps) => <Fold {...props} group />;

/** Anything in a section that is not a line with a name and a value. `words` is what the search finds it by. */
export function Part({ words, className, children }: { words?: string; className?: string | undefined; children: ReactNode }) {
  if (!useHit(words)) return null;
  return <div className={cx(css.part, className)} data-hit>{children}</div>;
}
