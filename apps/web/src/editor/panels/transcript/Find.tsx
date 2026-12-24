import { ChevronDown, ChevronUp, Replace, Search, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { IconButton, Input } from '../../../ui';
import { openWording } from '../../../wording/store';
import { search, type Span, type SpokenWord } from './text';
import css from './words.module.css';

export interface Finding {
  query: string;
  setQuery: (query: string) => void;
  found: Span[];
  /** Which one is being shown, -1 without any. */
  at: number;
  step: (by: 1 | -1) => void;
}

/** Searches what is said. `onShow` gets each place that is stepped to. */
export function useFind(words: SpokenWord[], onShow: (span: Span) => void): Finding {
  const [query, setQuery] = useState('');
  const [at, setAt] = useState(0);
  const found = useMemo(() => search(words, query), [words, query]);
  const show = (next: number) => {
    setAt(next);
    if (found[next]) onShow(found[next]);
  };
  useEffect(() => show(0), [query]);
  const now = found.length ? Math.min(at, found.length - 1) : -1;
  return { query, setQuery, found, at: now, step: (by) => found.length && show((now + by + found.length) % found.length) };
}

export function FindBar({ query, setQuery, found, at, step, placeholder }: Finding & { placeholder: string }) {
  return (
    <div className={css.find}>
      <Search size={13} />
      <Input
        value={query}
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') step(e.shiftKey ? -1 : 1);
          else if (e.key === 'Escape') setQuery('');
          else return;
          e.preventDefault();
        }}
      />
      {query && (
        <span>
          <small role="status">{found.length ? `${at + 1} of ${found.length}` : 'Not said'}</small>
          <IconButton size="sm" label="Previous" icon={<ChevronUp size={13} />} disabled={!found.length} onClick={() => step(-1)} />
          <IconButton size="sm" label="Next" icon={<ChevronDown size={13} />} disabled={!found.length} onClick={() => step(1)} />
          <IconButton size="sm" label="Find it in the whole project, and replace it" shortcut="app.wording" icon={<Replace size={13} />} onClick={() => openWording(query)} />
          <IconButton size="sm" label="Clear" icon={<X size={13} />} onClick={() => setQuery('')} />
        </span>
      )}
    </div>
  );
}
