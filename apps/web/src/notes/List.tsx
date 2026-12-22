/** The notes on the open timeline, one below the other: beside the picture and in the inspector it is the same list. */
import { exactFps, remarksOf, type Marker } from '@cutroom/core';
import { CircleAlert, CircleCheck, MapPin, MoreHorizontal } from 'lucide-react';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { ago, clock } from '../lib/format';
import { useProject, useProjectStore, useSequence } from '../state/project';
import { Button, IconButton, Menu, TextArea } from '../ui';
import { noteEntries } from './entries';
import css from './notes.module.css';
import { answerNote, goToNote, setDone, useNotes } from './store';
import { changedSince, placeOf, strayed, writerOf } from './words';

/** Who approved the video and who did not. */
export function Verdicts() {
  const seq = useSequence((s) => s);
  const pages = useProject((p) => p.pages);
  if (!seq.verdicts?.length) return null;
  return (
    <ul className={css.verdicts}>
      {seq.verdicts.map((v) => (
        <li key={v.reader} data-ok={v.ok}>
          {v.ok ? <CircleCheck size={14} /> : <CircleAlert size={14} />}
          <p><b>{v.by || 'Somebody'}</b> {v.ok ? 'approved this' : 'asks for changes'}<small>{ago(v.at)}{v.ok && changedSince({ ...(pages ? { pages } : {}) }, seq, v) ? '. The cut has changed since then.' : ''}</small></p>
        </li>
      ))}
    </ul>
  );
}

export function NoteList() {
  const markers = useSequence((s) => s.markers);
  const fps = useSequence((s) => s.fps);
  const all = useNotes((s) => s.all);
  const focus = useProjectStore((s) => (s.focus?.type === 'marker' ? s.focus.id : null));
  const notes = useMemo(() => remarksOf({ markers }), [markers]);
  const shown = notes.filter((m) => all || !m.feedback!.done || m.id === focus);
  const done = notes.filter((m) => m.feedback!.done).length;
  return (
    <>
      {shown.length > 0 && <ol className={css.list}>{shown.map((m) => <li key={m.id}><NoteCard note={m} on={m.id === focus} fps={fps} /></li>)}</ol>}
      {done > 0 && <button type="button" className={css.more} onClick={() => useNotes.setState({ all: !all })}>{all ? 'Hide those that are done' : shown.length ? `Show ${done} more that ${done === 1 ? 'is' : 'are'} done` : `All done. Show ${done === 1 ? 'it' : `all ${done}`}`}</button>}
    </>
  );
}

const isControl = (target: EventTarget): boolean => (target as Element).closest('button, textarea') !== null;

const NoteCard = memo(function NoteCard({ note, on, fps }: { note: Marker; on: boolean; fps: number }) {
  const root = useRef<HTMLElement>(null);
  const { text, by, ai, x, done } = note.feedback!;
  useEffect(() => {
    if (on) root.current?.scrollIntoView({ block: 'nearest' });
  }, [on]);
  return (
    <article ref={root} className={css.card} data-on={on || undefined} data-done={done || undefined} onClick={(e) => !isControl(e.target) && !getSelection()?.toString() && goToNote(note)}>
      <header>
        <button type="button" title="Go to this moment" aria-expanded={on} onClick={() => goToNote(note)}>
          <time>{placeOf(note, fps)}</time>
          <b data-ai={(!by && ai) || undefined}>{writerOf(note.feedback!)}</b>
          {x !== undefined && <MapPin size={11} aria-label="Points at a spot in the picture" />}
        </button>
        <IconButton size="sm" label={done ? 'Open it again' : 'Mark as done'} icon={<CircleCheck size={14} />} on={!!done} onClick={() => setDone([note.id], !done)} />
        <Menu align="end" entries={() => noteEntries(note)} trigger={<IconButton size="sm" label="More about this note" icon={<MoreHorizontal size={14} />} />} />
      </header>
      <p>{text}</p>
      <NoteMore note={note} fps={fps} />
      {on && <Answer key={note.id} noteId={note.id} />}
    </article>
  );
});

/** Where it stands when that needs a word, and what was answered. */
export function NoteMore({ note, fps }: { note: Marker; fps: number }) {
  const stray = strayed(note, fps);
  return (
    <>
      {stray && <small className={css.stray} data-gone={note.feedback!.gone}>{stray}</small>}
      {note.feedback!.answers?.map((a) => <p key={`${a.at} ${a.text}`} className={css.answer} title={ago(a.at)}><b data-ai={a.ai}>{writerOf(a)}:</b> {a.text}</p>)}
    </>
  );
}

/** Answers that were begun, so that a look at another note does not take them away. */
const begun = new Map<string, string>();

export function Answer({ noteId }: { noteId: string }) {
  const [text, setText] = useState(begun.get(noteId) ?? '');
  const change = (next: string) => {
    begun.set(noteId, next);
    setText(next);
  };
  const keep = () => {
    if (text.trim() && answerNote(noteId, text.trim())) change('');
  };
  return (
    <div className={css.reply}>
      <TextArea
        rows={1} maxLength={2000} aria-label="Answer to this note" placeholder="What you did about it" title="Enter keeps it. It stays in this project." value={text} onChange={(e) => change(e.target.value)} onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Escape') e.currentTarget.blur();
          if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
          e.preventDefault();
          keep();
        }}
      />
      {text.trim() && <Button size="sm" variant="outline" onClick={keep}>Answer</Button>}
    </div>
  );
}

/** How long ago and by whom, for the head of a single note. */
export const byLine = (note: Marker, fps: number): string => `${note.feedback!.done ? 'Done' : 'Open'}, at ${clock(note.at / exactFps(fps))}${note.duration ? ` to ${clock((note.at + note.duration) / exactFps(fps))}` : ''}`;
