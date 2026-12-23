/** Whose work the home page shows, and what is kept for them: every new project of theirs starts with it. */
import { firstKit, type Client, type ProjectSummary, type ShelfItem, type ShelfKind } from '@cutroom/core';
import { Gift, MoreHorizontal, Plus } from 'lucide-react';
import { ClientDot, clientEntries, openClientWindow } from '../clients';
import { api } from '../lib/api';
import { plural } from '../lib/format';
import { itemEntries } from '../shelf';
import { ShownBrand, ShownProduct, Stored } from '../shelf/Shown';
import { showError } from '../state/app';
import { Button, IconButton, Menu, Select, type MenuEntry } from '../ui';
import css from './home.module.css';
import type { Shown } from './lists';
import { show } from './shown';

const newClient = (): void => openClientWindow({ type: 'client', done: (client) => show(client.id) });

/** Only there once somebody has clients. */
export function Clients({ clients, projects, of }: { clients: Client[]; projects: ProjectSummary[]; of: Shown }) {
  if (!clients.length) return null;
  const count = (id: Shown) => projects.filter((p) => !p.away && (p.clientId ?? 'none') === id).length;
  const chip = (id: Shown, name: React.ReactNode, n?: number) => <button key={id} type="button" aria-pressed={of === id} onClick={() => show(id)}>{name}{n ? <small>{n}</small> : null}</button>;
  return (
    <nav className={css.clients} aria-label="Clients">
      {chip('all', 'Everything')}
      {clients.filter((c) => !c.away || c.id === of).map((c) => chip(c.id, <><ClientDot client={c} /><span>{c.name}</span></>, count(c.id)))}
      {(count('none') > 0 || of === 'none') && chip('none', 'No client', count('none'))}
      <button type="button" className={css.add} onClick={newClient}><Plus size={13} /> Add a client</button>
    </nav>
  );
}

const holds = (projects: number, things: number): string | null => [projects && plural(projects, 'project'), things && `${things} saved ${things === 1 ? 'thing' : 'things'}`].filter(Boolean).join(' and ') || null;

export function ClientHead({ client, projects, items }: { client: Client; projects: ProjectSummary[]; items: ShelfItem[] }) {
  const held = holds(projects.filter((p) => p.clientId === client.id).length, items.filter((i) => i.clientId === client.id).length);
  return (
    <div className={css.clientHead}>
      <h1>What are you making for <ClientDot client={client} /> {client.name}?</h1>
      <Menu align="end" trigger={<IconButton label={`More for ${client.name}`} icon={<MoreHorizontal size={16} />} />} entries={clientEntries(client, held)} />
      {client.note && <p title={client.note}>{client.note}</p>}
    </div>
  );
}

export const NO_PRODUCT = 'none';
/** What the next project starts with, below the three ways to start. */
export function StartsWith({ client, items, product, onProduct }: { client: Client; items: ShelfItem[]; product: string; onProduct: (id: string) => void }) {
  const kit = firstKit(items, client.id);
  const products = items.filter((item) => item.kind === 'product' && item.clientId === client.id);
  return (
    <p className={css.startsWith}>
      {kit ? <>Each starts with the brand kit "{kit.name}"</> : <>There is no brand kit for {client.name} yet. Fill one in inside a project and save it there: every later project starts with it</>}
      {products.length > 0 && <>{kit ? ' and the product' : ', and with the product'} <Select label={`Product a new project for ${client.name} starts with`} className={css.product} value={product} onChange={onProduct} options={[...products.map((p) => ({ value: p.id, label: p.name })), { value: NO_PRODUCT, label: 'None yet' }]} /></>}
      {!products.length && '.'}
    </p>
  );
}

const KIND: Record<ShelfKind, string> = { brand: 'Brand kit', product: 'Product', caption: 'Caption style', title: 'Title style', look: 'Look', effects: 'Effects', piece: 'Piece', macro: 'Macro', template: 'Template' };
const ORDER = Object.keys(KIND);
const byKind = (a: ShelfItem, b: ShelfItem): number => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind);

/** Templates have a list of their own above. */
export function Kept({ client, items }: { client: Client; items: ShelfItem[] }) {
  const own = items.filter((item) => item.clientId === client.id && item.kind !== 'template').sort(byKind);
  const free = items.filter((item) => !item.clientId).sort(byKind);
  const standard = own.filter((item) => item.kind === 'brand').length > 1 ? firstKit(items, client.id) : null;
  const give = (): MenuEntry[] => [
    { heading: `Becomes ${client.name}'s, and no other client sees it` },
    ...free.map((item): MenuEntry => ({ label: `${item.name} (${KIND[item.kind].toLowerCase()})`, run: () => void api.changeOnShelf(item.id, { clientId: client.id }).catch(showError) })),
  ];
  return (
    <section className={css.recent}>
      <div className={css.recentHead}>
        <h2>Kept for {client.name}</h2>
        {free.length > 0 && <Menu align="end" trigger={<Button size="sm" variant="ghost" icon={<Gift size={13} />} title="Something you saved before that belongs to nobody yet">Give them something you have</Button>} entries={give} />}
      </div>
      {own.length ? (
        <ul className={css.kept}>
          {own.map((item) => (
            <li key={item.id} title={item.note}>
              <span data-wide={item.kind === 'brand' || undefined}><Picture item={item} /></span>
              <b>{item.name}</b>
              <small>{KIND[item.kind]}{item === standard ? ', the standard' : ''}</small>
              <Menu align="end" trigger={<button type="button" aria-label={`More for ${item.name}`}><MoreHorizontal size={14} /></button>} entries={() => itemEntries(item)} />
            </li>
          ))}
        </ul>
      ) : <p className={css.none}>Nothing yet. What you save in a project for {client.name}, such as the brand kit, a product, a caption style or an end card, is kept here for the next one.</p>}
    </section>
  );
}

function Picture({ item }: { item: ShelfItem }) {
  if (item.kind === 'brand') return <ShownBrand brand={item.content!} assets={item.assets} />;
  if (item.kind === 'product') return <ShownProduct product={item.content!} assets={item.assets} />;
  return <Stored kind={item.kind} url={item.pictureUrl} />;
}
