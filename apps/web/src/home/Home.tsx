import { onlyProduct, type ProjectKind, type ProjectSummary, type ShelfItemOf } from '@cutroom/core';
import { CircleHelp, Settings } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type DragEvent } from 'react';
import { APP_NAME } from '../brand';
import { useClientList } from '../clients';
import { loadClients } from '../clients/store';
import { timelineIn } from '../foreign/store';
import { openHelp } from '../help/store';
import { api } from '../lib/api';
import { onServerEvent } from '../lib/events';
import { hasFiles } from '../lib/drag';
import { fitting } from '../lib/platform';
import { FIRST_MODE, go, projectPath } from '../lib/router';
import { openPack } from '../pack/open';
import { useLoadedShelf } from '../shelf/store';
import { Logo } from '../shell/Logo';
import { openSettings, showError, toast, useApp } from '../state/app';
import { useProjectStore } from '../state/project';
import { importFiles, type PickedFile } from '../state/uploads';
import { Button, Spinner } from '../ui';
import { ClientHead, Clients, Kept, NO_PRODUCT, StartsWith } from './ForClient';
import css from './home.module.css';
import { KIND, Projects } from './Projects';
import { useShown } from './shown';
import { Starts } from './Starts';
import { Templates } from './Templates';

interface Whose {
  clientId?: string | undefined;
  /** The product a client's project starts with. Null: none. */
  product?: string | null | undefined;
}
/** Opens the project first, so uploads land in it and show their progress there. */
async function start(kind: ProjectKind, { clientId, product }: Whose, files?: PickedFile[], template?: ShelfItemOf<'template'>): Promise<void> {
  const day = new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  const { project } = await api.createProject({ name: `${template?.name ?? KIND[kind]} ${day}`, kind, ...(template ? { template: template.id } : {}), ...(clientId ? { client: clientId, ...(product === undefined ? {} : { product }) } : {}) });
  go(projectPath(project.id, FIRST_MODE[project.kind]));
  if (!files?.length) return;
  await new Promise<void>((resolve) => {
    const done = () => useProjectStore.getState().project?.id === project.id;
    if (done()) return resolve();
    const stop = useProjectStore.subscribe(() => {
      if (!done()) return;
      stop();
      resolve();
    });
  });
  await importFiles(files);
}

/** `npm start` opens Chrome or one of its relatives when there is one. Whoever comes here with another browser is told. */
function OtherBrowser() {
  const { origin } = window.location;
  const copy = () => navigator.clipboard.writeText(origin).then(() => toast('The address is copied.', { tone: 'ok', detail: 'Paste it into Chrome or Edge.' }), () => toast('The address could not be copied.', { detail: `Type it into Chrome or Edge: ${origin}` }));
  return (
    <div className={css.notice} data-tone="warn">
      <p><strong>Open {APP_NAME} in Chrome or Edge.</strong> It plays and exports with what those can do, and was not tried in this browser. Your projects are the same there.</p>
      <Button onClick={() => void copy()}>Copy the address</Button>
    </div>
  );
}

export function Home() {
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null);
  /** The kind or the template that is being started. */
  const [busy, setBusy] = useState<string | null>(null);
  /** The product that was picked for the client, if not the one that goes without saying. */
  const [picked, setPicked] = useState<Record<string, string>>({});
  const connected = useApp((s) => s.connected);
  const settings = useApp((s) => s.settings);
  const list = useClientList((s) => s.list);
  const items = useLoadedShelf();
  const wanted = useShown((s) => s.of);
  const clients = useMemo(() => list ?? [], [list]);
  const client = clients.find((c) => c.id === wanted) ?? null;
  // One that was deleted in another window is not there to be shown.
  const of = client || (wanted === 'none' && clients.length) ? wanted : 'all';
  const load = useCallback(() => api.projects().then(setProjects, showError), []);
  useEffect(() => {
    if (!connected) return;
    void load();
    loadClients();
  }, [connected, load]);
  useEffect(() => onServerEvent((event) => void (event.type === 'clients' && load())), [load]);

  const mine = useMemo(() => items ?? [], [items]);
  const chosen = client && picked[client.id];
  const product = client ? (mine.some((item) => item.id === chosen) || chosen === NO_PRODUCT ? chosen! : (onlyProduct(mine, client.id)?.id ?? NO_PRODUCT)) : NO_PRODUCT;
  const begin = (kind: ProjectKind, files?: PickedFile[], template?: ShelfItemOf<'template'>) => {
    setBusy(template?.id ?? kind);
    start(kind, client ? { clientId: client.id, product: product === NO_PRODUCT ? null : product } : {}, files, template).catch(showError).finally(() => setBusy(null));
  };
  const claude = settings?.providers.find((p) => p.id === 'anthropic');

  return (
    <div className={css.home} onDragOver={(e: DragEvent) => hasFiles(e) && e.preventDefault()} onDrop={(e: DragEvent) => {
      // Only a project can be let go anywhere, or a timeline of another program. Media needs one of the three to start from.
      const file = e.dataTransfer.files[0];
      if (e.defaultPrevented || !file) return;
      e.preventDefault();
      void timelineIn(file).then((timeline) => (timeline ? begin('edit', [{ file }]) : openPack(file, client?.id)));
    }}>
      <header>
        <span className={css.brand}><Logo size={26} /> {APP_NAME}</span>
        <Button variant="ghost" icon={<CircleHelp size={15} />} onClick={() => openHelp()}>How to use it</Button>
        <Button variant="ghost" icon={<Settings size={15} />} onClick={() => openSettings('keys')}>Settings and keys</Button>
      </header>
      <main>
        {!fitting && <OtherBrowser />}
        <Clients clients={clients} projects={projects ?? []} of={of} />
        {client ? <ClientHead client={client} projects={projects ?? []} items={mine} /> : <h1>What are you making?</h1>}
        <Starts busy={busy} clientId={client?.id} onStart={begin} />
        {client && <StartsWith client={client} items={mine} product={product} onProduct={(id) => setPicked({ ...picked, [client.id]: id })} />}

        {settings && claude && !claude.hasKey && (
          <div className={css.notice}>
            <p><strong>The AI writer and copilot need a Claude key.</strong> Everything else works without one: editing, captions on your own computer, background removal, hook templates and export.</p>
            <Button variant="ai" onClick={() => openSettings('keys')}>Add keys</Button>
          </div>
        )}

        <Templates of={of} busy={busy} disabled={busy !== null} onStart={(item) => begin(item.facts!.project!, undefined, item)} />
        {projects && list ? <Projects projects={projects} clients={clients} of={of} client={client} onChange={() => void load()} /> : <section className={css.recent}><Spinner size={18} /></section>}
        {client && <Kept client={client} items={mine} />}
      </main>
    </div>
  );
}
