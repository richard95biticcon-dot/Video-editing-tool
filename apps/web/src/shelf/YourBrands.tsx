/** The brand kits a person keeps, on top of the one of the open project. */
import { firstKit, type ShelfItemOf } from '@cutroom/core';
import { MoreHorizontal } from 'lucide-react';
import { useState } from 'react';
import { api } from '../lib/api';
import { cx } from '../lib/format';
import { showError } from '../state/app';
import { undo, useProject, useProjectStore } from '../state/project';
import { Button, Menu } from '../ui';
import { applyBrand } from './actions';
import { itemEntries } from './menus';
import { SaveThis } from './SaveThis';
import css from './shelf.module.css';
import { ShownBrand } from './Shown';
import { loadShelf, useShelf, useShelfStore } from './store';
import { alike } from './use';

const lastStep = (s: ReturnType<typeof useProjectStore.getState>) => s.history.past.at(-1);

export function YourBrands() {
  const kits = useShelf('brand');
  const problem = useShelfStore((s) => (s.items ? null : s.error));
  const brand = useProject((p) => p.brand);
  const [busy, setBusy] = useState<string | null>(null);
  /** The step the last click made. It is offered for undo until something else is done. */
  const [made, setMade] = useState<{ step: object; name: string } | null>(null);
  const last = useProjectStore(lastStep);
  const client = useProjectStore((s) => s.client);
  const first = firstKit(kits ?? [], client?.id ?? null);
  const whose = client ? ` for ${client.name}` : '';
  const load = async (item: ShelfItemOf<'brand'>) => {
    setBusy(item.id);
    const before = lastStep(useProjectStore.getState());
    await applyBrand(item);
    const step = lastStep(useProjectStore.getState());
    setMade(step && step !== before ? { step, name: item.name } : null);
    setBusy(null);
  };
  return (
    <section className={css.kits}>
      <header>
        <div>
          <h3>{client ? `Brand kits of ${client.name}` : 'Your brand kits'}</h3>
          <p role="status">{made && made.step === last ? <>This project uses "{made.name}" now. <button type="button" className={css.undo} onClick={undo}>Undo</button></> : kits?.length ? `Click one to use it in this project.${first ? ` New projects${whose} start with "${first.name}".` : ''}` : client ? `Save this one, and new projects${whose} start with it. A kit that you saved for nobody in particular can be given to ${client.name} on the home page.` : 'Save this one, and every other project can use it. One can be the standard for new projects.'}</p>
        </div>
        <SaveThis kind="brand" variant="secondary" />
      </header>
      {problem && <p className={css.problem}>{problem}<Button size="sm" onClick={loadShelf}>Try again</Button></p>}
      {!!kits?.length && (
        <ul>
          {kits.map((item) => (
            <li key={item.id}>
              <button type="button" className={cx(css.kit, alike(brand, item.content) && css.worn)} disabled={busy !== null} aria-busy={busy === item.id} title={item.note ?? `Use "${item.name}" in this project`} onClick={() => void load(item)}>
                <span><ShownBrand brand={item.content!} assets={item.assets} /></span>
                <b>{item.name}{item === first && <small>Standard</small>}</b>
              </button>
              <Menu
                align="end" trigger={<button type="button" className={css.dots} aria-label={`More for ${item.name}`}><MoreHorizontal size={13} /></button>}
                entries={() => [item === first && !item.standard ? null : { label: `${item.standard ? 'No longer start' : 'Start'} new projects${whose} with it`, run: () => void api.changeOnShelf(item.id, { standard: !item.standard }).catch(showError) }, ...itemEntries(item)]}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
