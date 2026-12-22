/** Notes beside the picture: write one, see them all, work through them. */
import { openRemarks, remarksOf } from '@cutroom/core';
import { Inbox, MapPin, MessageSquarePlus, MoreHorizontal, Sparkles, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { withKeys } from '../lib/shortcuts';
import { useSequence } from '../state/project';
import { useTransport } from '../state/transport';
import { Button, IconButton, Menu, TextArea } from '../ui';
import { listEntries } from './entries';
import { NoteList, Verdicts } from './List';
import css from './notes.module.css';
import { askAboutNotes, changeDraft, dropDraft, keepDraft, openArrivals, startNote, toggleNotes, useNotes, type Draft } from './store';
import { placeOf, reachedBy } from './words';

export function NotesColumn() {
  const seq = useSequence((s) => s);
  const draft = useNotes((s) => s.draft);
  const notes = remarksOf(seq);
  const open = openRemarks(seq).length;
  const writing = draft?.sequenceId === seq.id ? draft : null;
  return (
    <aside className={css.column} aria-label="Notes on this video">
      <header>
        <h2>Notes{open > 0 && <small>{open} open</small>}</h2>
        <IconButton size="sm" label="Write a note here" shortcut="edit.note" icon={<MessageSquarePlus size={14} />} onClick={startNote} />
        <Menu align="end" entries={() => listEntries(notes)} trigger={<IconButton size="sm" label="More" icon={<MoreHorizontal size={14} />} />} />
        <IconButton size="sm" label="Close the notes" icon={<X size={14} />} onClick={toggleNotes} />
      </header>
      {writing && <Writer draft={writing} />}
      <div className={css.scroll}>
        <Verdicts />
        <NoteList />
        {!notes.length && !writing && (
          <div className={css.none}>
            <p>No notes on this timeline yet.</p>
            <Button size="sm" title={`Pauses, and writes about what you see${withKeys('edit.note')}`} icon={<MessageSquarePlus size={13} />} onClick={startNote}>Write one here</Button>
            <Button size="sm" title="From a page you sent to somebody: a file, or a text to paste" icon={<Inbox size={13} />} onClick={() => openArrivals()}>Add what came back</Button>
          </div>
        )}
      </div>
      {open > 0 && <footer><Button size="sm" variant="aiSoft" block icon={<Sparkles size={13} />} title="It works on one after the other, and marks what it has done" onClick={() => askAboutNotes()}>Let the copilot do them</Button></footer>}
    </aside>
  );
}

function Writer({ draft }: { draft: Draft }) {
  const fps = useSequence((s) => s.fps);
  const reach = useTransport((s) => JSON.stringify(reachedBy(draft, s.frame)));
  const next = JSON.parse(reach) as ReturnType<typeof reachedBy>;
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => field.current?.focus(), [draft.noteId, draft.sequenceId]);
  const label = !next || next.duration ? (next && next.at < draft.at ? 'From the playhead' : 'Up to the playhead') : 'Only this moment';
  return (
    <form
      className={css.writer} aria-label={draft.noteId ? 'Change the note' : 'New note'} onSubmit={(e) => {
        e.preventDefault();
        keepDraft();
      }}
    >
      <p><time>{placeOf(draft, fps)}</time><button type="button" disabled={!next} title={next ? 'Makes it about a stretch, or about one moment again' : 'Move the playhead to where the stretch ends'} onClick={() => next && changeDraft(next)}>{label}</button></p>
      <TextArea
        ref={field} rows={3} maxLength={2000} aria-label="The note" placeholder="What should change here?" value={draft.text} onChange={(e) => changeDraft({ text: e.target.value })} onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) keepDraft();
          if (e.key === 'Escape') (draft.text.trim() ? e.currentTarget.blur() : dropDraft());
        }}
      />
      <p className={css.how}>
        <MapPin size={12} />
        {draft.x === undefined ? 'Click the picture to point at something.' : <>Points at the picture. <button type="button" onClick={() => changeDraft({ x: undefined, y: undefined })}>Not any more</button></>}
      </p>
      <div>
        <Button size="sm" variant="ghost" onClick={dropDraft}>Cancel</Button>
        <Button size="sm" variant="primary" type="submit" disabled={!draft.text.trim()} title={draft.text.trim() ? undefined : 'Write something first.'}>{draft.noteId ? 'Save' : 'Add note'}</Button>
      </div>
    </form>
  );
}
