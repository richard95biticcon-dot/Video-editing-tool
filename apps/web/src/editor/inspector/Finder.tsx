/** A long list to pick one thing from, by typing a few letters or by looking through its groups. */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactElement } from 'react';
import { Input, Popover } from '../../ui';
import css from './inspector.module.css';

export interface Found {
  id: string;
  name: string;
  group: string;
  about?: string | undefined;
}

/** `items` is only worked out when the list opens. */
export function Finder({ trigger, label, items, onPick }: { trigger: ReactElement; label: string; items: () => Found[]; onPick: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const pick = (id: string) => {
    setOpen(false);
    onPick(id);
  };
  return (
    <Popover side="left" align="start" width={290} open={open} onOpenChange={setOpen} trigger={trigger}>
      <Results label={label} items={items} onPick={pick} />
    </Popover>
  );
}

function Results({ label, items, onPick }: { label: string; items: () => Found[]; onPick: (id: string) => void }) {
  const [all] = useState(items);
  const [query, setQuery] = useState('');
  const [at, setAt] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const hits = useMemo(() => {
    const parts = query.toLowerCase().split(/\s+/).filter(Boolean);
    return all.filter((item) => parts.every((part) => `${item.name} ${item.group} ${item.about ?? ''}`.toLowerCase().includes(part)));
  }, [all, query]);
  useEffect(() => {
    list.current?.querySelector('[data-at]')?.scrollIntoView({ block: 'nearest' });
  }, [at, hits]);
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape') return;
    event.stopPropagation();
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step) {
      event.preventDefault();
      setAt((i) => (i + step + hits.length) % Math.max(1, hits.length));
    } else if (event.key === 'Enter' && hits[at]) onPick(hits[at].id);
  };
  return (
    <div className={css.finder}>
      <Input
        autoFocus aria-label={label} placeholder={label} value={query} onKeyDown={onKey} onChange={(e) => {
          setQuery(e.target.value);
          setAt(0);
        }}
      />
      <div ref={list} className={css.found}>
        {hits.map((item, i) => (
          <div key={item.id}>
            {item.group !== hits[i - 1]?.group && <h4>{item.group}</h4>}
            <button type="button" tabIndex={-1} data-at={i === at || undefined} onPointerMove={() => setAt(i)} onClick={() => onPick(item.id)}>
              {item.name}
              {item.about && <small>{item.about}</small>}
            </button>
          </div>
        ))}
        {!hits.length && <p>Nothing matches "{query}".</p>}
      </div>
    </div>
  );
}
