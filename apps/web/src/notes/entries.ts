/** What can be done with a note, for the menus beside the picture, in the inspector and on the timeline. */
import type { Marker } from '@cutroom/core';
import { toast } from '../state/app';
import type { MenuEntry } from '../ui';
import { askAboutNotes, copyNotes, editNote, moveHere, openArrivals, removeNotes, setDone, useNotes } from './store';

export function noteEntries(note: Marker): MenuEntry[] {
  const { done, from, text } = note.feedback!;
  return [
    { label: 'Let the copilot do this', tone: 'ai', run: () => askAboutNotes(note) },
    'line',
    { label: done ? 'Open it again' : 'Mark as done', run: () => setDone([note.id], !done) },
    !from && { label: 'Change it', run: () => editNote(note) },
    { label: 'Move it to the playhead', run: () => moveHere(note.id) },
    { label: 'Copy the words', run: () => void navigator.clipboard.writeText(text).then(() => toast('Copied.', { tone: 'ok', life: 1500 }), () => toast('Your browser did not allow copying.', { tone: 'error' })) },
    'line',
    { label: 'Delete', tone: 'danger', run: () => removeNotes([note.id]) },
  ];
}

export function listEntries(notes: Marker[]): MenuEntry[] {
  const [open, done] = [notes.filter((m) => !m.feedback!.done), notes.filter((m) => m.feedback!.done)];
  const { all } = useNotes.getState();
  const ids = (list: Marker[]) => list.map((m) => m.id);
  return [
    { label: 'Add notes that came back', run: () => openArrivals() },
    { label: 'Copy all of them as text', disabled: !notes.length, why: 'There are none yet.', run: copyNotes },
    'line',
    { label: 'Show those that are done', checked: all, run: () => useNotes.setState({ all: !all }) },
    { label: 'Mark all as done', disabled: !open.length, why: 'None is open.', run: () => setDone(ids(open), true) },
    'line',
    { label: 'Delete those that are done', tone: 'danger', disabled: !done.length, why: 'None is done.', run: () => removeNotes(ids(done)) },
    { label: 'Delete all', tone: 'danger', disabled: !notes.length, why: 'There are none.', run: () => removeNotes(ids(notes)) },
  ];
}
