/** The named parts of a file, in the source viewer: a click marks one, dragging puts it on the timeline. */
import type { Asset, Subclip } from '@cutroom/core';
import { ArrowRightToLine, MoreHorizontal, PencilLine, Scissors, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { endDrag, startDrag } from '../../../lib/drag';
import { run } from '../../../state/project';
import { Input, Menu, RightClick, type MenuEntry } from '../../../ui';
import css from './media.module.css';
import type { Marks } from './source';

export interface SubclipsProps {
  asset: Asset;
  marks: Marks;
  use: 'both' | 'picture' | 'sound';
  /** What is being given a name: a subclip, or the marked part that is to become "new". */
  naming: string | null;
  onNaming: (what: string | null) => void;
  onOpen: (part: Subclip) => void;
  onInsert: (part: Subclip) => void;
}

const printLength = ({ in: from, out: to }: Subclip): string => `${(to - from).toFixed(to - from < 10 ? 1 : 0)} s`;

export function Subclips({ asset, marks, use, naming, onNaming, onOpen, onInsert }: SubclipsProps) {
  const list = asset.subclips ?? [];
  /** Its menu stays within reach while the marks are moved, to give it other ends. */
  const [last, setLast] = useState<string | null>(null);
  const range = { from: marks.in ?? 0, to: marks.out ?? asset.duration };
  const marked = marks.in !== null || marks.out !== null;
  const isOpen = (part: Subclip) => marked && Math.abs(part.in - range.from) < 1e-3 && Math.abs(part.out - range.to) < 1e-3;
  const menu = (part: Subclip): MenuEntry[] => [
    { label: 'Insert at the playhead', icon: <ArrowRightToLine size={14} />, run: () => onInsert(part) },
    { label: 'Rename', icon: <PencilLine size={14} />, run: () => onNaming(part.id) },
    { label: 'Change it to the marked part', icon: <Scissors size={14} />, disabled: !marked || isOpen(part), why: marked ? 'It is that part already.' : 'Mark another part first.', run: () => run('save_subclip', { assetId: asset.id, subclipId: part.id, ...range }) },
    'line',
    { label: 'Delete', icon: <Trash2 size={14} />, tone: 'danger', run: () => run('remove_subclip', { assetId: asset.id, subclipId: part.id }) },
  ];
  if (!list.length && !naming) return null;
  return (
    <ul className={css.subclips} aria-label="Subclips">
      {naming === 'new' && <li><NameField label="Name of the marked part" name="" onDone={(name) => {
        onNaming(null);
        if (name !== null) run('save_subclip', { assetId: asset.id, ...range, ...(name ? { name } : {}) });
      }} /></li>}
      {list.map((part) => (
        <li key={part.id} data-on={isOpen(part) || undefined}>
          {naming === part.id ? <NameField label="Name of the subclip" name={part.name} onDone={(name) => {
            onNaming(null);
            if (name && name !== part.name) run('save_subclip', { assetId: asset.id, subclipId: part.id, name });
          }} /> : (
            <>
              <RightClick entries={() => menu(part)}>
                <button
                  type="button" draggable title={`${part.name}. Click to mark it, drag it to the timeline.`}
                  onClick={() => {
                    setLast(part.id);
                    onOpen(part);
                  }}
                  onDoubleClick={() => onNaming(part.id)}
                  onDragStart={(event) => startDrag(event, { type: 'part', assetId: asset.id, name: part.name, from: part.in, to: part.out, use }, part.name)} onDragEnd={endDrag}
                >
                  <span>{part.name}</span><small>{printLength(part)}</small>
                </button>
              </RightClick>
              {(isOpen(part) || last === part.id) && <Menu align="end" entries={() => menu(part)} trigger={<button type="button" aria-label={`More for ${part.name}`}><MoreHorizontal size={13} /></button>} />}
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Enter keeps the name, Escape does not. Going elsewhere keeps what was typed. */
function NameField({ label, name, onDone }: { label: string; name: string; onDone: (name: string | null) => void }) {
  const over = useRef(false);
  const done = (value: string | null) => {
    if (over.current) return;
    over.current = true;
    onDone(value === null ? null : value.trim());
  };
  return (
    <Input
      autoFocus defaultValue={name} placeholder="Name this part" aria-label={label} maxLength={120}
      onFocus={(e) => e.target.select()}
      onBlur={(e) => done(e.target.value.trim() ? e.target.value : null)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Enter') done(e.currentTarget.value);
        else if (e.key === 'Escape') done(null);
      }}
    />
  );
}
