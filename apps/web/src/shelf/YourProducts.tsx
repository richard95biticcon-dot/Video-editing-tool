/** The products a person keeps, where a product is entered. */
import type { ShelfItemOf } from '@cutroom/core';
import { MoreHorizontal } from 'lucide-react';
import { useState } from 'react';
import { matches } from '../editor/panels/match';
import { SearchBox } from '../editor/panels/parts';
import { cx } from '../lib/format';
import { useProject, useProjectStore } from '../state/project';
import { Button, Menu } from '../ui';
import { applyProduct } from './actions';
import { itemEntries } from './menus';
import { SaveThis } from './SaveThis';
import css from './shelf.module.css';
import { ShownProduct } from './Shown';
import { loadShelf, useShelf, useShelfStore } from './store';
import { wearsProduct } from './use';

/** More than this stand in the way of everything else until somebody asks for them. */
const AT_FIRST = 4;

/** With `keep` the product of this project can be put there too. Without it nothing is shown while there is none. */
export function YourProducts({ keep = false }: { keep?: boolean }) {
  const items = useShelf('product');
  const problem = useShelfStore((s) => (s.items ? null : s.error));
  const product = useProject((p) => p.ad.product);
  const client = useProjectStore((s) => s.client);
  const [all, setAll] = useState(false);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const count = items?.length ?? 0;
  if (!keep && !count && !problem) return null;
  const found = items?.filter(({ name, note, content }) => matches(query, name, note, content!.name, content!.category)) ?? [];
  const shown = all ? found : found.slice(0, AT_FIRST);
  const use = async (item: ShelfItemOf<'product'>) => {
    setBusy(item.id);
    await applyProduct(item);
    setBusy(null);
  };
  return (
    <section className={css.products}>
      <header>
        <h3>Yours</h3>
        {keep && <SaveThis kind="product" variant="secondary" />}
      </header>
      {problem && <p className={css.problem}>{problem}<Button size="sm" onClick={loadShelf}>Try again</Button></p>}
      {keep && items && !count && <p>Keep it once, and {client ? `new projects for ${client.name}` : 'the next project'} can start with its facts, offer, proof, people and pictures.</p>}
      {all && count > 2 * AT_FIRST && <SearchBox value={query} onChange={setQuery} label="Find a product of yours" placeholder="Name or kind of product" />}
      {shown.length > 0 && (
        <ul>
          {shown.map((item) => {
            const { price, offer } = item.content!;
            const on = wearsProduct(product, item.content!);
            return (
              <li key={item.id}>
                <button type="button" className={cx(css.product, on && css.worn)} disabled={busy !== null} aria-busy={busy === item.id} aria-current={on || undefined} title={on ? 'This project sells it, just as you kept it' : item.note ?? `Sell "${item.name}" in this project`} onClick={() => !on && void use(item)}>
                  <span><ShownProduct product={item.content!} assets={item.assets} /></span>
                  <b>{item.name}</b>
                  <small>{[price, offer].filter(Boolean).join(', ') || item.note || 'No price yet'}</small>
                </button>
                <Menu align="end" trigger={<button type="button" className={css.dots} aria-label={`More for ${item.name}`}><MoreHorizontal size={13} /></button>} entries={() => itemEntries(item)} />
              </li>
            );
          })}
        </ul>
      )}
      {query && !found.length && <p>None of yours is called that.</p>}
      {!all && shown.length < count && <Button size="sm" variant="ghost" className={css.more} onClick={() => setAll(true)}>Show all {count}</Button>}
    </section>
  );
}
