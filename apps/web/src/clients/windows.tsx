/** The windows about clients and about the place of a project. They are drawn once for the whole app, so that every page can open them. */
import { emptyBrand, LABEL_COLORS, saysWho, type Client, type LabelColor, type ProjectKind } from '@cutroom/core';
import { useState, type FormEvent } from 'react';
import { create } from 'zustand';
import { LABELS } from '../editor/panels/media/listing';
import { api } from '../lib/api';
import { saveFirst } from '../shelf/actions';
import { lacks, take } from '../shelf/take';
import { alike } from '../shelf/use';
import { showError, toast } from '../state/app';
import { Button, Dialog, Field, Input, TextArea, Tip, Toggle } from '../ui';
import css from './clients.module.css';
import { clientOf, clientsNow } from './store';

export interface Placed {
  id: string;
  name: string;
  kind: ProjectKind;
  clientId?: string;
}
type Window =
  /** A new one when `client` is left out, and with `project` the first project of it. `name` is what it may be called. */
  | { type: 'client'; client?: Client; project?: Placed; name?: string; done?: (client: Client) => void }
  | { type: 'delete'; client: Client }
  | { type: 'move'; project: Placed; to: Client }
  | { type: 'rename'; project: Placed };

const useWindow = create<{ open: Window | null }>(() => ({ open: null }));
export const openClientWindow = (open: Window): void => useWindow.setState({ open });
const close = (): void => useWindow.setState({ open: null });

export function ClientWindows() {
  const open = useWindow((s) => s.open);
  switch (open?.type) {
    case 'client': return <Edit {...open} />;
    case 'delete': return <Delete client={open.client} />;
    case 'move': return <Move {...open} />;
    case 'rename': return <Rename project={open.project} />;
    default: return null;
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// The place of a project

/** With `dress` the brand kit and the product of the client take the place of those in the project. */
async function settle({ id }: Placed, to: Client | null, dress = false): Promise<void> {
  // The server changes the project it has, so it needs to have the latest first.
  await saveFirst(id);
  await api.placeProject(id, { clientId: to?.id ?? null, ...(dress ? { dress } : {}) });
}

/** From one client to another it asks first, because what the project holds of the first one goes along. */
export function moveTo(project: Placed, to: Client | null): void {
  if ((project.clientId ?? null) === (to?.id ?? null)) return;
  if (project.clientId && to) return openClientWindow({ type: 'move', project, to });
  const from = clientOf(project.clientId);
  settle(project, to).then(async () => {
    const theirs = to !== null && (await api.shelf(project.id)).some((item) => item.clientId === to.id && saysWho(item.kind));
    if (to) toast(`"${project.name}" belongs to ${to.name} now.`, { tone: 'ok', ...(theirs ? { detail: 'It still has the brand kit it had.', life: 9000, action: { label: `Use the brand kit and product of ${to.name}`, run: () => void settle(project, to, true).catch(showError) } } : {}) });
    else toast(`"${project.name}" belongs to no client now.`, { tone: 'ok', ...(from ? { action: { label: 'Undo', run: () => void settle(project, from).catch(showError) } } : {}) });
  }).catch(showError);
}

function Move({ project, to }: { project: Placed; to: Client }) {
  const [dress, setDress] = useState(true);
  const [busy, setBusy] = useState(false);
  const from = clientOf(project.clientId)?.name ?? 'its client';
  const move = () => {
    setBusy(true);
    settle(project, to, dress).then(close, (error: unknown) => {
      showError(error);
      setBusy(false);
    });
  };
  return (
    <Dialog open onClose={close} width={480} title={`Move "${project.name}" to ${to.name}?`} footer={<><Button onClick={close}>Leave it with {from}</Button><Button variant="primary" busy={busy} onClick={move}>Move it</Button></>}>
      <div className={css.about}>
        <p>Its timelines, files, words and notes stay as they are. Look through them for anything about {from} before you show it to {to.name}.</p>
        <Toggle checked={dress} onChange={setDress} label={`Use the brand kit and the product of ${to.name}`} about={dress ? `Those of ${from} leave the project, with their logo and pictures. What ${to.name} does not have yet stays empty.` : `The project keeps the brand kit and the product of ${from}, and the AI goes on reading them.`} />
        <p className={css.hint}>The copilot starts a new conversation, so that nothing said about {from} comes along. Undo does not reach back behind the move.</p>
      </div>
    </Dialog>
  );
}

const FORM = 'client-form';

function Rename({ project }: { project: Placed }) {
  const [name, setName] = useState(project.name);
  const [busy, setBusy] = useState(false);
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || busy) return;
    setBusy(true);
    api.placeProject(project.id, { name: name.trim() }).then(close, (error: unknown) => {
      showError(error);
      setBusy(false);
    });
  };
  return (
    <Dialog open onClose={close} width={420} title="Rename the project" footer={<><Button onClick={close}>Cancel</Button><Button type="submit" form={FORM} variant="primary" busy={busy} disabled={!name.trim()} title={name.trim() ? undefined : 'Give it a name first'}>Rename</Button></>}>
      <form id={FORM} className={css.form} onSubmit={save}>
        <Field label="Name">{(id) => <Input id={id} autoFocus value={name} maxLength={300} onFocus={(e) => e.target.select()} onChange={(e) => setName(e.target.value)} />}</Field>
      </form>
    </Dialog>
  );
}

export function putAway({ id, name }: Placed, away = true): void {
  api.placeProject(id, { away }).then(() => {
    if (away) toast(`"${name}" is put away.`, { detail: 'It is at the bottom of the page. Nothing was deleted.', action: { label: 'Undo', run: () => putAway({ id, name } as Placed, false) } });
  }, showError);
}

// ---------------------------------------------------------------------------------------------------------------------
// A client

/** The first colour that no client has yet. */
const freeColor = (): LabelColor => {
  const taken = new Set(clientsNow().map((c) => c.color));
  return ['blue', 'orange', 'green', 'pink', 'teal', 'yellow', 'red'].find((color) => !taken.has(color as LabelColor)) as LabelColor | undefined ?? 'blue';
};

function Edit({ client, project, name: proposed = '', done }: Extract<Window, { type: 'client' }>) {
  const [name, setName] = useState(client?.name ?? proposed);
  const [color, setColor] = useState<LabelColor>(client?.color ?? freeColor);
  const [note, setNote] = useState(client?.note ?? '');
  const [keep, setKeep] = useState(true);
  const [busy, setBusy] = useState(false);
  const ready = !!name.trim();
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    try {
      const body = { name: name.trim(), color, note: note.trim() };
      const saved = client ? await api.changeClient(client.id, body) : await api.addClient(body);
      if (project) {
        await settle(project, saved);
        if (keep) await keepFor(project.id, saved);
        toast(`"${project.name}" belongs to ${saved.name} now.`, { tone: 'ok' });
      }
      close();
      done?.(saved);
    } catch (error) {
      showError(error);
      setBusy(false);
    }
  };
  return (
    <Dialog
      open onClose={close} width={480} title={client ? 'Name, colour and note' : 'A new client'}
      about={client ? undefined : 'Their brand kit, products and saved pieces are kept together, and every new project for them starts with these. Nothing of one client is ever sent to the AI in a project for another.'}
      footer={<><Button onClick={close}>Cancel</Button><Button type="submit" form={FORM} variant="primary" busy={busy} disabled={!ready} title={ready ? undefined : 'Give it a name first'}>{client ? 'Save' : 'Add client'}</Button></>}
    >
      <form id={FORM} className={css.form} onSubmit={(e) => void save(e)}>
        <Field label="Name">{(id) => <Input id={id} autoFocus value={name} maxLength={120} placeholder="A company, a person, a show" onChange={(e) => setName(e.target.value)} />}</Field>
        <div className={css.colors} role="radiogroup" aria-label="Colour">
          {LABEL_COLORS.map((c) => <Tip key={c} label={LABELS[c]}><button type="button" role="radio" aria-checked={c === color} aria-label={LABELS[c]} onClick={() => setColor(c)}><i style={{ background: `var(--label-${c})` }} /></button></Tip>)}
        </div>
        <Field label="Note, if you like" hint="The copilot reads it in every project for them, so it can hold what they always want.">
          {(id) => <TextArea id={id} rows={3} value={note} maxLength={2000} placeholder="Anna decides. Captions in German. They never want music under a voice." onChange={(e) => setNote(e.target.value)} />}
        </Field>
        {project && <Toggle checked={keep} onChange={setKeep} label={`Keep the brand kit and the product of "${project.name}" for them`} about="Then the next project for them starts with both. Empty ones are left out." />}
      </form>
    </Dialog>
  );
}

/** The first project of a client is where their brand kit and their product are. */
async function keepFor(projectId: string, client: Client): Promise<void> {
  const { project } = await api.openProject(projectId);
  const seq = project.sequences[project.activeSequenceId]!;
  for (const kind of ['brand', 'product'] as const) {
    if (lacks(kind, project, seq, []) || (kind === 'brand' && alike(project.brand, emptyBrand()))) continue;
    const { name, content } = take(kind, project, seq, []);
    await api.saveToShelf({ kind, projectId, clientId: client.id, name, content } as Parameters<typeof api.saveToShelf>[0]);
  }
}

export function putClientAway(client: Client, away = true): void {
  api.changeClient(client.id, { away }).then(() => {
    if (away) toast(`${client.name} is put away.`, { detail: 'It is at the bottom of the page with its projects. Nothing was deleted.', action: { label: 'Undo', run: () => putClientAway(client, false) } });
  }, showError);
}

function Delete({ client }: { client: Client }) {
  const [busy, setBusy] = useState(false);
  const remove = () => {
    setBusy(true);
    api.deleteClient(client.id).catch(showError).finally(close);
  };
  return (
    <Dialog open onClose={close} width={420} title={`Delete ${client.name}?`} footer={<><Button onClick={close}>Keep it</Button><Button variant="danger" busy={busy} onClick={remove}>Delete</Button></>}>
      <p>Its name, colour and note are gone afterwards. No project and nothing saved belongs to it.</p>
    </Dialog>
  );
}
