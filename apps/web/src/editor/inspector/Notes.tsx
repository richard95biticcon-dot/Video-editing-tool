/** Notes in the inspector: the list for the whole timeline, and a single one with all that belongs to it. */
import { openRemarks, remarksOf, type Marker } from '@cutroom/core';
import { ChevronLeft, ChevronRight, MessageSquarePlus, MessageSquareText, MoreHorizontal, Sparkles } from 'lucide-react';
import { noteEntries } from '../../notes/entries';
import { Answer, byLine, NoteList, NoteMore, Verdicts } from '../../notes/List';
import notes from '../../notes/notes.module.css';
import { askAboutNotes, goToNote, openArrivals, setDone, startNote } from '../../notes/store';
import { writerOf } from '../../notes/words';
import { useSequence } from '../../state/project';
import { Button, IconButton, Menu } from '../../ui';
import { HeadBar, type Finding } from './Head';
import css from './inspector.module.css';
import { Part, Section } from './section';

export function NotesSection() {
  const seq = useSequence((s) => s);
  const all = remarksOf(seq);
  const open = openRemarks(seq).length;
  return (
    <Section
      id="seq.notes" title="Notes" words="feedback comments client review approval" about="What you or others want changed, each at its moment of the video" open={all.length > 0} summary={open ? `${open} open` : all.length ? 'all done' : undefined}
      aside={<IconButton size="sm" label="Write a note at the playhead" shortcut="edit.note" icon={<MessageSquarePlus size={13} />} onClick={startNote} />}
    >
      <Part words={all.map((m) => `${m.feedback!.by} ${m.feedback!.text}`).join(' ')}>
        <div className={notes.inside}>
          <Verdicts />
          <NoteList />
        </div>
        {!all.length && <p className={css.note}>What should change, each at its moment. Write it yourself, or add what somebody sent back from a page.</p>}
        <div className={css.actions} style={{ marginTop: 8 }}>
          {open > 0 && <Button size="sm" variant="aiSoft" icon={<Sparkles size={13} />} title="It works on one after the other, and marks what it has done" onClick={() => askAboutNotes()}>Let the copilot do them</Button>}
          <Button size="sm" title="From a page you sent to somebody: a file, or a text to paste" onClick={() => openArrivals()}>Add what came back</Button>
        </div>
      </Part>
    </Section>
  );
}

export function NoteHead({ note, ...finding }: { note: Marker } & Finding) {
  const fps = useSequence((s) => s.fps);
  const markers = useSequence((s) => s.markers);
  const all = remarksOf({ markers });
  const place = all.findIndex((m) => m.id === note.id);
  const [before, after] = [all[place - 1], all[place + 1]];
  return (
    <HeadBar {...finding} picture={<MessageSquareText size={16} color={note.color} />} title={<strong>{note.feedback!.by || note.feedback!.ai ? `Note from ${writerOf(note.feedback!)}` : 'Your note'}</strong>} meta={<span>{byLine(note, fps)}</span>}>
      <IconButton size="sm" label="Note before" icon={<ChevronLeft size={14} />} disabled={!before} onClick={() => before && goToNote(before)} />
      <IconButton size="sm" label="Next note" icon={<ChevronRight size={14} />} disabled={!after} onClick={() => after && goToNote(after)} />
      <Menu align="end" entries={() => noteEntries(note)} trigger={<IconButton size="sm" label="More" icon={<MoreHorizontal size={14} />} />} />
    </HeadBar>
  );
}

export function NotePanel({ note }: { note: Marker }) {
  const fps = useSequence((s) => s.fps);
  const { text, done } = note.feedback!;
  return (
    <Section id="note" title="Note" words="feedback comment" open>
      <Part words="words text">
        <p className={notes.words}>{text}</p>
        <NoteMore note={note} fps={fps} />
      </Part>
      <Part words="answer reply"><Answer key={note.id} noteId={note.id} /></Part>
      <Part words="done open copilot">
        <div className={css.actions} style={{ marginTop: 6 }}>
          <Button size="sm" onClick={() => setDone([note.id], !done)}>{done ? 'Open it again' : 'Mark as done'}</Button>
          {!done && <Button size="sm" variant="aiSoft" icon={<Sparkles size={13} />} onClick={() => askAboutNotes(note)}>Let the copilot do it</Button>}
        </div>
      </Part>
    </Section>
  );
}
