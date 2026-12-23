/** The part of the brand kit that lists what the brand has learned. */
import { LESSON_LENGTH, refusesLesson, type Lesson } from '@cutroom/core';
import { Check, Plus, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ago } from '../lib/format';
import { showError, toast } from '../state/app';
import { useProject, useProjectStore } from '../state/project';
import { Button, IconButton, Input, TextArea } from '../ui';
import css from './brandkit.module.css';
import { forget, lessonsNow, putBack, refuses, reword, teach, type Keeper } from './lessons';

export function Learned() {
  const client = useProjectStore((s) => s.client);
  const inKit = useProject((p) => p.brand.learned) ?? [];
  const [agreed, waiting] = [inKit.filter((l) => !l.unasked), inKit.filter((l) => l.unasked)];
  return (
    <>
      {waiting.length > 0 && (
        <div className={css.waiting}>
          <p>This came with the file you opened. The AI does not follow it until you say so.</p>
          <ul className={css.lessons}>{waiting.map((l) => <Waiting key={l.id} lesson={l} />)}</ul>
        </div>
      )}
      <Rows keeper={client ? 'client' : 'kit'} list={client ? (client.learned ?? []) : agreed} />
      <Add />
      <p className={css.kept}>{client ? `Kept for ${client.name}: it holds in every project for them.` : 'Kept in the brand kit of this project. When you save the kit, projects that start with it know this too.'}</p>
      {client && agreed.length > 0 && (
        <>
          <h4>Only in this project</h4>
          <Rows keeper="kit" list={agreed} />
        </>
      )}
    </>
  );
}

const remove = (keeper: Keeper, lesson: Lesson, index: number): void => void forget(keeper, lesson.id).then(
  () => toast(keeper === 'client' ? 'Removed for every project of this client.' : 'Removed from this project.', { detail: lesson.text, action: { label: 'Undo', run: () => void putBack(keeper, lesson, index).catch(showError) } }),
  showError,
);

const Rows = ({ keeper, list }: { keeper: Keeper; list: readonly Lesson[] }) => (list.length ? <ul className={css.lessons}>{list.map((l, i) => <Row key={l.id} keeper={keeper} lesson={l} index={i} />)}</ul> : null);

function Row({ keeper, lesson, index }: { keeper: Keeper; lesson: Lesson; index: number }) {
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? lesson.text;
  const changed = text.trim() !== lesson.text;
  const wrong = changed ? refusesLesson(lessonsNow(), text, lesson.id) : null;
  const done = () => {
    if (changed && !wrong) reword(keeper, lesson, text).catch(showError);
    setDraft(null);
  };
  return (
    <li>
      <TextArea
        rows={1} value={text} maxLength={LESSON_LENGTH} invalid={wrong !== null} title={`Written ${ago(lesson.at)}`} aria-label={`Rule ${index + 1}`}
        onChange={(e) => setDraft(e.target.value.replace(/\n/g, ' '))} onBlur={done}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' && e.key !== 'Escape') return;
          e.preventDefault();
          // Escape belongs to the field here, not to the window.
          e.stopPropagation();
          if (e.key === 'Escape') setDraft(null);
          requestAnimationFrame(() => (e.target as HTMLElement).blur());
        }}
      />
      <IconButton size="sm" label="Remove this rule" icon={<X size={13} />} onClick={() => remove(keeper, lesson, index)} />
      {wrong && <p role="alert">{wrong}</p>}
    </li>
  );
}

function Waiting({ lesson }: { lesson: Lesson }) {
  return (
    <li>
      <span>{lesson.text}</span>
      <Button size="sm" icon={<Check size={13} />} onClick={() => void reword('kit', lesson, lesson.text).catch(showError)}>Follow it</Button>
      <IconButton size="sm" label="Remove this rule" icon={<X size={13} />} onClick={() => void forget('kit', lesson.id).catch(showError)} />
    </li>
  );
}

function Add() {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const refused = text.trim() ? refuses(text) : null;
  const add = (event: FormEvent) => {
    event.preventDefault();
    if (!text.trim() || refused) return;
    setBusy(true);
    teach(text).then(() => setText(''), showError).finally(() => setBusy(false));
  };
  return (
    <form className={css.teach} onSubmit={add}>
      <Input value={text} maxLength={LESSON_LENGTH} invalid={refused !== null} placeholder="Never say cheap. Captions always at the bottom…" aria-label="A new rule for this brand" onChange={(e) => setText(e.target.value)} />
      <Button type="submit" icon={<Plus size={13} />} busy={busy} disabled={!text.trim() || refused !== null} title={refused ?? (text.trim() ? undefined : 'Write down what should hold first')}>Add</Button>
      {refused && <p role="alert">{refused}</p>}
    </form>
  );
}
