import { openRemarks } from '@cutroom/core';
import { MessageSquareText } from 'lucide-react';
import { plural } from '../lib/format';
import { useSequence } from '../state/project';
import { useView } from '../state/view';
import { IconButton } from '../ui';
import css from './notes.module.css';
import { toggleNotes } from './store';

/** Opens the notes beside the picture. The number says how many wait. */
export function NotesButton() {
  const open = useSequence((s) => openRemarks(s).length);
  const on = useView((s) => s.notes);
  return (
    <span className={css.badge}>
      <IconButton size="sm" label={on ? 'Close the notes' : open ? `Notes, ${plural(open, 'open one')}` : 'Notes'} icon={<MessageSquareText size={15} />} on={on} onClick={toggleNotes} side="top" />
      {open > 0 && !on && <b aria-hidden>{open > 99 ? '99' : open}</b>}
    </span>
  );
}
