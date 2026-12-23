/** Projects that were saved to start others from. */
import { fits, type ShelfItemOf } from '@cutroom/core';
import { LayoutTemplate, MoreHorizontal } from 'lucide-react';
import { useState } from 'react';
import { clock, plural } from '../lib/format';
import { itemEntries, useShelf } from '../shelf';
import { Button, IconButton, Menu, Spinner } from '../ui';
import css from './home.module.css';
import type { Shown } from './lists';

/** More than this push the projects off the screen. */
const AT_FIRST = 5;

const facts = ({ facts, files }: ShelfItemOf<'template'>): string => [clock(facts!.seconds), plural(facts!.clips, 'clip'), facts!.places ? `${plural(facts!.places, 'shot')} to fill in` : files ? 'with its media' : ''].filter(Boolean).join(' · ');

export function Templates({ of, busy, disabled, onStart }: { of: Shown; /** The one that is being opened. */ busy: string | null; disabled: boolean; onStart: (item: ShelfItemOf<'template'>) => void }) {
  const items = useShelf('template')?.filter((item) => of === 'all' || fits(item, of === 'none' ? null : of));
  const [all, setAll] = useState(false);
  if (!items?.length) return null;
  return (
    <section className={css.recent}>
      <div className={css.recentHead}>
        <h2>Start from your own template</h2>
        {items.length > AT_FIRST && <Button size="sm" variant="ghost" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${items.length}`}</Button>}
      </div>
      <ul className={css.grid}>
        {(all ? items : items.slice(0, AT_FIRST)).map((item) => (
          <li key={item.id}>
            <button type="button" className={css.card} disabled={disabled} title={item.note ?? `A new project that starts out like "${item.name}"`} onClick={() => onStart(item)}>
              <span className={`${css.poster} ${css.whole}`} style={item.pictureUrl ? { backgroundImage: `url("${item.pictureUrl}")` } : undefined}>
                {busy === item.id ? <Spinner size={22} /> : !item.pictureUrl && <LayoutTemplate size={22} />}
              </span>
              <strong>{item.name}</strong>
              <small>{facts(item)}</small>
            </button>
            <span className={css.more}><Menu align="end" trigger={<IconButton size="sm" variant="secondary" label={`More for ${item.name}`} icon={<MoreHorizontal size={14} />} />} entries={() => itemEntries(item)} /></span>
          </li>
        ))}
      </ul>
    </section>
  );
}
