/** The windows that name, rename and delete what is on the shelf and the versions of a project. */
import { isFootage, mediaIn, sameName, saysWho, type Client, type ProjectBackup, type ShelfItem, type ShelfKind } from '@cutroom/core';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { person } from '../editor/panels/samples';
import { SavePack } from '../pack/SavePack';
import { api } from '../lib/api';
import { bytes, plural } from '../lib/format';
import { firstKey, macrosHere, printedKey, Steps } from '../macros';
import { showError, toast } from '../state/app';
import { getProject } from '../state/project';
import { Button, Dialog, Field, Input, Spinner, TextArea, Toggle } from '../ui';
import { drawDraft, putOnShelf, saveFirst, type Draft } from './actions';
import css from './shelf.module.css';
import { ShownBrand, ShownCaptions, ShownEffects, ShownLook, ShownProduct, ShownTitle, Stored } from './Shown';
import { useShelf } from './store';
import { Versions } from './VersionsWindow';
import { closeWindow, openWindow, useWindow, type OfProject, type Window } from './windows';

export function ShelfWindows() {
  const open = useWindow((s) => s.open);
  if (!open) return null;
  switch (open.type) {
    case 'save': return <Save draft={open.draft} />;
    case 'edit': return <Edit item={open.item} />;
    case 'delete': return <Delete item={open.item} />;
    case 'version': return <SaveVersion project={open.project} />;
    case 'versions': return <Versions {...open} />;
    case 'pack': return <SavePack project={open.project} />;
    case 'name version': return <NameVersion {...open} />;
    case 'delete version': return <DeleteVersion {...open} />;
  }
}

const FORM = 'shelf-form';

interface NamingProps {
  title: string;
  about?: string;
  name: string;
  placeholder?: string;
  note?: string;
  noteFor?: string;
  busy: boolean;
  onSave: (name: string, note: string) => void;
  onClose?: () => void;
  /** Other ways to save, beside the main one. */
  others?: (name: string, note: string) => ReactNode;
  action: string | ((name: string) => string);
  picture?: ReactNode;
  children?: (name: string) => ReactNode;
}

/** A name and a note: everything that is kept has these. */
function Naming({ title, about, name: first, placeholder, note: before = '', noteFor = 'What it is good for, or what to change next time', busy, onSave, onClose = closeWindow, others, action, picture, children }: NamingProps) {
  const [name, setName] = useState(first);
  const [note, setNote] = useState(before);
  const ready = !!name.trim();
  const field = useRef<HTMLInputElement>(null);
  // Above another window autoFocus is not enough: that one takes the focus back until this one is in charge.
  useEffect(() => {
    const later = setTimeout(() => field.current?.focus());
    return () => clearTimeout(later);
  }, []);
  const form = (
    <form id={FORM} onSubmit={(e) => { e.preventDefault(); if (ready && !busy) onSave(name.trim(), note.trim()); }}>
      <Field label="Name">
        {(id) => <Input id={id} ref={field} autoFocus value={name} maxLength={120} placeholder={placeholder} onFocus={(e) => e.target.select()} onChange={(e) => setName(e.target.value)} />}
      </Field>
      <Field label="Note, if you like">
        {(id) => <TextArea id={id} rows={2} value={note} maxLength={2000} placeholder={noteFor} onChange={(e) => setNote(e.target.value)} />}
      </Field>
      {children?.(name)}
    </form>
  );
  return (
    <Dialog open onClose={onClose} title={title} about={about} width={picture ? 600 : 460} footer={
      <>
        <span className={css.push} />
        {others?.(name.trim(), note.trim())}
        <Button type="submit" form={FORM} variant="primary" busy={busy} disabled={!ready} title={ready ? undefined : 'Give it a name first'}>{typeof action === 'string' ? action : action(name)}</Button>
      </>
    }>
      <div className={css.naming} data-plain={!picture || undefined}>
        {picture}
        {form}
      </div>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Putting something on the shelf

const TITLE: Record<ShelfKind, string> = { caption: 'Save this caption style', title: 'Save this title style', look: 'Save this look', effects: 'Save these effects', piece: 'Save these clips as a piece', brand: 'Save this brand kit', product: 'Keep this product', macro: 'Save this macro', template: 'Save this project as a template' };
const ABOUT: Record<ShelfKind, string> = {
  caption: 'Letters, colours, place, and how the spoken word is marked.', title: 'Letters, place and movement. Its words are only kept as an example.', look: 'Every colour setting of this clip, together with its look.',
  effects: 'All effects of this clip, with their settings and animation.', piece: 'The clips with their texts, movement and media, to add to another video in one go.', brand: 'Logo, colours, fonts, tone and voice, for other projects.',
  product: 'Its facts, offer, proof, people and pictures. The next project can start with them.', macro: 'These steps, to do them again on any clip.',
  template: 'New projects can start from it: its timelines, styles, brand kit and studio settings.',
};
/** Where it is found again. */
const WHERE: Record<Exclude<ShelfKind, 'brand' | 'template' | 'macro'>, string> = { caption: 'Captions', title: 'Text', look: 'Effects', effects: 'Effects', piece: 'Elements', product: 'the first step of the Ads studio' };
const whereIs = ({ id, kind }: ShelfItem, client: Client | null): string =>
  kind === 'brand' ? '' : kind === 'macro' ? `Run it from the menu of a clip${printedKey(id) ? `, with ${printedKey(id)}` : ''} or from the search.` : kind === 'template' ? `The home page offers it when you start something new${client ? ` for ${client.name}` : ''}.` : `It is under "Yours" in ${WHERE[kind]}, in every project${client ? ` for ${client.name}` : ''}.`;

function Save({ draft }: { draft: Draft }) {
  const [busy, setBusy] = useState(false);
  const [withMedia, setWithMedia] = useState(false);
  const [drawing] = useState(() => drawDraft(draft));
  const [address, setAddress] = useState<string | null | undefined>(null);
  useEffect(() => void drawing.then(setAddress), [drawing]);
  const [shared, setShared] = useState(false);
  const client = shared ? null : draft.client;
  const others = useShelf(draft.kind);
  const old = (name: string) => others?.find((item) => item.clientId === client?.id && sameName(item.name, name));
  const taken = (name: string) => old(name) !== undefined;
  const save = async (name: string, note: string, replace: boolean) => {
    setBusy(true);
    try {
      const item = await putOnShelf(draft, { name, note, withMedia, replace, picture: await drawing, shared });
      if (item.kind === 'macro') firstKey(item.id, replace ? old(name)?.id : undefined, macrosHere());
      closeWindow();
      // A brand kit shows up in the window under this one, whose buttons a message would cover.
      if (draft.kind !== 'brand') toast(`"${item.name}" is saved.`, { tone: 'ok', detail: whereIs(item, client) });
    } catch (error) {
      showError(error);
      setBusy(false);
    }
  };
  return (
    <Naming
      title={TITLE[draft.kind]} about={ABOUT[draft.kind]} name={draft.name} busy={busy} onSave={(name, note) => void save(name, note, taken(name))} action={(name) => (taken(name) ? 'Replace the old one' : 'Save')}
      others={(name, note) => taken(name) && <Button disabled={busy} onClick={() => void save(name, note, false)}>Keep both</Button>}
      picture={<div className={css.preview} style={{ '--ratio': ratioOf(draft) } as CSSProperties}><Preview draft={draft} address={address} /></div>}
    >
      {(name) => (
        <>
          {draft.kind === 'template' ? <Media draft={draft} on={withMedia} onChange={setWithMedia} /> : <Files draft={draft} />}
          {draft.client && <For client={draft.client} kind={draft.kind} shared={shared} onChange={setShared} />}
          {taken(name) && <p className={css.taken}>You have one called "{name.trim()}" already.</p>}
        </>
      )}
    </Naming>
  );
}

/** A brand kit and a product say who somebody is, so those of a client stay with the client. Everything else can be of use to others. */
function For({ client: { name }, kind, shared, onChange }: { client: Client; kind: ShelfKind; shared: boolean; onChange: (shared: boolean) => void }) {
  if (saysWho(kind)) return <p className={css.fact}>It is kept for {name}. Projects for other clients never see it.</p>;
  return <Toggle checked={!shared} onChange={(only) => onChange(!only)} label={`Only for ${name}`} about={shared ? 'Every project can use it, also those for other clients. The words and pictures in it come along.' : 'Projects for other clients never see it.'} />;
}

/** Width by height of its picture. */
const ratioOf = (draft: Draft): number => {
  const seq = draft.kind === 'template' ? draft.project.sequences[draft.project.activeSequenceId]! : draft.kind === 'piece' ? draft.content.from : null;
  return seq ? seq.width / seq.height : 4 / 3;
};

function Preview({ draft, address }: { draft: Draft; address: string | null | undefined }) {
  switch (draft.kind) {
    case 'caption': return <ShownCaptions style={draft.content} assets={[]} active />;
    case 'title': return <ShownTitle title={draft.content} assets={[]} active={false} fonts={0} />;
    case 'look': return <ShownLook grade={draft.content} assets={Object.values(getProject().assets)} still={person()} />;
    case 'effects': return <ShownEffects effects={draft.content} still={person()} active />;
    case 'brand': return <ShownBrand brand={draft.content} assets={Object.values(getProject().assets)} />;
    case 'product': return <ShownProduct product={draft.content} assets={Object.values(getProject().assets)} />;
    case 'macro': return <Steps steps={draft.content.steps} assets={Object.values(getProject().assets)} />;
    default: return address === null ? <Spinner /> : <Stored kind={draft.kind} url={address} />;
  }
}

/** Says so when files are copied, because that takes room. */
function Files({ draft }: { draft: Exclude<Draft, { kind: 'template' }> }) {
  const { assets } = getProject();
  const files = mediaIn(draft.content, assets).map((id) => assets[id]!);
  return files.length ? <p className={css.fact}>{plural(files.length, 'file')} it needs {files.length === 1 ? 'is' : 'are'} copied along: {bytes(files.reduce((sum, a) => sum + a.sizeBytes, 0))}.</p> : null;
}

function Media({ draft, on, onChange }: { draft: Extract<Draft, { kind: 'template' }>; on: boolean; onChange: (on: boolean) => void }) {
  const files = Object.values(draft.project.assets).filter((a) => a.status === 'ready' && (isFootage(a) || a.kind === 'document') && a.id !== draft.project.brand.logoAssetId);
  if (!files.length) return null;
  return <Toggle checked={on} onChange={onChange} label="Keep its media" about={on ? `Copies ${plural(files.length, 'file')}, ${bytes(files.reduce((sum, a) => sum + a.sizeBytes, 0))}, into the template.` : 'Without it, videos and pictures become empty places to fill. Sounds and the captions of what was said are left out.'} />;
}

// ---------------------------------------------------------------------------------------------------------------------
// Changing what is there

function Edit({ item }: { item: ShelfItem }) {
  const [busy, setBusy] = useState(false);
  const save = (name: string, note: string) => {
    setBusy(true);
    api.changeOnShelf(item.id, { name, note }).then(closeWindow, (error: unknown) => {
      showError(error);
      setBusy(false);
    });
  };
  return <Naming title="Name and note" name={item.name} note={item.note} busy={busy} onSave={save} action="Save" />;
}

const KEEPS: Record<ShelfKind, string> = {
  caption: 'Captions that use it stay as they are.', title: 'Titles that use it stay as they are.', look: 'Clips that use it stay as they are.', effects: 'Clips that use them stay as they are.', piece: 'Videos that use it stay as they are.',
  brand: 'Projects that use it keep their brand kit.', product: 'Projects that sell it keep everything they know about it.', macro: 'What was done with it stays as it is.', template: 'Projects that began with it stay as they are.',
};
function Delete({ item }: { item: ShelfItem }) {
  const remove = () => {
    closeWindow();
    api.deleteFromShelf(item.id).catch(showError);
  };
  return (
    <Dialog open onClose={closeWindow} title={`Delete "${item.name}"?`} footer={<><Button onClick={closeWindow}>Keep it</Button><Button variant="danger" onClick={remove}>Delete</Button></>}>
      <p>{KEEPS[item.kind]}{item.standard && !item.clientId ? ' New projects will start without a brand kit again.' : ''}</p>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Versions

const FOR_VERSION = 'What is special about it, or who has seen it';

function SaveVersion({ project }: { project: OfProject }) {
  const [busy, setBusy] = useState(false);
  const save = async (name: string, note: string) => {
    setBusy(true);
    try {
      await saveFirst(project.id);
      const version = await api.saveVersion(project.id, { name, ...(note ? { note } : {}) });
      closeWindow();
      toast(`Version "${version.name}" is saved.`, { tone: 'ok', detail: 'It is kept until you delete it.', action: { label: 'Show all versions', run: () => openWindow({ type: 'versions', project }) } });
    } catch (error) {
      showError(error);
      setBusy(false);
    }
  };
  return <Naming title="Save a version" about="Keeps the whole project as it is now, so that you can try something else and come back." name="" placeholder="Before the client call" noteFor={FOR_VERSION} busy={busy} onSave={(name, note) => void save(name, note)} action="Save version" />;
}

type OfVersion = Extract<Window, { version: ProjectBackup }>;

function NameVersion({ projectId, version, done }: OfVersion) {
  const [busy, setBusy] = useState(false);
  const save = (name: string, note: string) => {
    setBusy(true);
    api.nameVersion(projectId, version.id, { name, ...(note ? { note } : {}) }).then(done, (error: unknown) => {
      showError(error);
      setBusy(false);
    });
  };
  return <Naming title={version.name ? 'Name and note' : 'Name this version'} about={version.name ? undefined : 'With a name it is kept until you delete it.'} name={version.name ?? ''} placeholder="Before the client call" note={version.note} noteFor={FOR_VERSION} busy={busy} onSave={save} onClose={done} action="Save" />;
}

function DeleteVersion({ projectId, version, done }: OfVersion) {
  const remove = () => void api.deleteVersion(projectId, version.id).catch(showError).finally(done);
  return (
    <Dialog open onClose={done} title={`Delete the version "${version.name}"?`} footer={<><Button onClick={done}>Keep it</Button><Button variant="danger" onClick={remove}>Delete</Button></>}>
      <p>It cannot be brought back afterwards. The project as it is now stays.</p>
    </Dialog>
  );
}
