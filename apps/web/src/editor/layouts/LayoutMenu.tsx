/** The menu at the top that arranges the panels, and the window that names a layout of one's own. */
import { PanelsTopLeft, Pencil, Plus, Save, Undo2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { create } from 'zustand';
import { useView } from '../../state/view';
import { toast } from '../../state/app';
import { Button, Dialog, Field, IconButton, Input, Menu, type MenuEntry } from '../../ui';
import { READY } from './ready';
import { chooseLayout, deleteLayout, goBack, isMoved, nameOf, OWN_KEYS, ownCalled, renameLayout, saveLayout, useLayouts, wrongName, type OwnLayout } from './store';

/** Naming a new one, or one there is. */
const useNaming = create<{ open: 'new' | OwnLayout | null }>(() => ({ open: null }));
export const nameLayout = (open: 'new' | OwnLayout = 'new'): void => useNaming.setState({ open });

const keep = (name: string): void => {
  const known = ownCalled(name) !== undefined;
  const { slot } = saveLayout(name);
  toast(known ? `The layout "${name.trim()}" is now as the panels stand.` : `Saved as the layout "${name.trim()}".`, { tone: 'ok', ...(known ? {} : { detail: slot > OWN_KEYS ? 'It is in the layout menu at the top.' : `It is in the layout menu at the top, and has a key there.` }) });
};

function entries(): MenuEntry[] {
  const { own, current, before } = useLayouts.getState();
  const moved = isMoved();
  const chosen = own.find((l) => l.id === current?.id);
  return [
    { heading: 'Arrange the panels for' },
    ...READY.map(({ id, name }) => ({ label: name, checked: current?.id === id, shortcut: `edit.layout-${id}`, run: () => chooseLayout(id) })),
    own.length > 0 && 'line',
    own.length > 0 && { heading: 'Yours' },
    ...own.map(({ id, name, slot }) => ({ label: name, checked: current?.id === id, ...(slot > OWN_KEYS ? {} : { shortcut: `edit.layout-own-${slot}` }), run: () => chooseLayout(id) })),
    'line',
    before && { label: 'Back to how you had it', icon: <Undo2 size={14} />, run: goBack },
    chosen && moved && { label: `Save the changes to "${chosen.name}"`, icon: <Save size={14} />, run: () => keep(chosen.name) },
    { label: 'Save this layout…', icon: <Plus size={14} />, run: () => nameLayout() },
    own.length > 0 && { label: 'Rename or delete', icon: <Pencil size={14} />, items: own.map((layout) => ({ label: layout.name, items: [{ label: 'Rename…', run: () => nameLayout(layout) }, { label: 'Delete', tone: 'danger' as const, run: () => deleteLayout(layout.id) }] })) },
  ];
}

export function LayoutMenu() {
  const current = useLayouts((s) => s.current?.id);
  const naming = useNaming((s) => s.open);
  // Whoever moves a panel has left the layout, and the name goes.
  useView();
  const name = isMoved() ? undefined : nameOf(current);
  return (
    <>
      <Menu align="end" trigger={<IconButton label={name ? `Layout: ${name}` : 'Layout: which panels are open'} icon={<PanelsTopLeft size={16} />} />} entries={entries} />
      {naming && <Naming of={naming === 'new' ? null : naming} />}
    </>
  );
}

const FORM = 'name-layout';
function Naming({ of }: { of: OwnLayout | null }) {
  const [name, setName] = useState(of?.name ?? '');
  const close = () => useNaming.setState({ open: null });
  const wrong = wrongName(name, of?.id);
  const known = of ? undefined : ownCalled(name);
  const save = (event: FormEvent) => {
    event.preventDefault();
    if (wrong) return;
    if (of) renameLayout(of.id, name);
    else keep(name);
    close();
  };
  return (
    <Dialog
      open onClose={close} width={420} title={of ? 'Rename the layout' : 'Save this layout'} about={of ? undefined : 'Which panels are open, what they show and how much room each has. It is kept on this computer, for every project.'}
      footer={<><Button onClick={close}>Cancel</Button><Button type="submit" form={FORM} variant="primary" disabled={wrong !== null} title={wrong ?? undefined}>{of ? 'Rename' : known ? 'Replace' : 'Save'}</Button></>}
    >
      <form id={FORM} onSubmit={save}>
        <Field label="Name" error={name.trim() ? (wrong ?? undefined) : undefined} hint={known ? 'You have one with this name. It will be replaced, and keeps its key.' : undefined}>
          {(id) => <Input id={id} autoFocus value={name} maxLength={60} placeholder="Podcast days" onChange={(e) => setName(e.target.value)} />}
        </Field>
      </form>
    </Dialog>
  );
}
