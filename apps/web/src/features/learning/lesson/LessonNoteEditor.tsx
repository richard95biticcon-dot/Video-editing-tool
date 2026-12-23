import { useEffect, useRef, useState, type RefObject } from 'react';
import { Trash2 } from 'lucide-react';
import { type LessonNote, NOTE_MAX_LENGTH } from '@guild/shared/learning';
import { errorMessage } from '@/lib/api.ts';
import { Button, ConfirmDialog, Field, RelativeTime, Textarea, formatNumber, useToast } from '@/ui';
import { useDeleteNote, useSaveNote } from '../api.ts';

const AUTOSAVE_MS = 1500;

export interface LessonNoteEditorProps {
  lessonId: string;
  note: LessonNote | null;
  textareaRef?: RefObject<HTMLTextAreaElement | null>;
}

/**
 * The member's private note on a lesson. It saves itself a moment after they stop typing, and once more when
 * they leave the page, so nothing typed is lost; an emptied note is only removed when they ask.
 */
export function LessonNoteEditor({ lessonId, note, textareaRef }: LessonNoteEditorProps) {
  const save = useSaveNote();
  const remove = useDeleteNote();
  const toast = useToast();
  const [text, setText] = useState(note?.body ?? '');
  // What the server holds, as far as this editor knows.
  const [saved, setSaved] = useState(note?.body ?? '');
  const [savedAt, setSavedAt] = useState<string | null>(note?.updatedAt ?? null);
  const [confirming, setConfirming] = useState(false);

  const trimmed = text.trim();
  const tooLong = trimmed.length > NOTE_MAX_LENGTH;
  const dirty = trimmed !== saved;
  const savable = dirty && trimmed !== '' && !tooLong;

  const { mutate } = save;
  const persist = (body: string) => {
    mutate(
      { lessonId, body },
      {
        onSuccess: (stored) => {
          setSaved(stored.body);
          setSavedAt(stored.updatedAt);
        },
      },
    );
  };

  // Autosave once typing pauses.
  const latestPersist = useRef(persist);
  useEffect(() => {
    latestPersist.current = persist;
  });
  useEffect(() => {
    if (!savable) return;
    const timer = setTimeout(() => latestPersist.current(trimmed), AUTOSAVE_MS);
    return () => clearTimeout(timer);
  }, [savable, trimmed]);

  // Leaving with unsaved words: send them on the way out.
  const pending = useRef({ savable, trimmed });
  useEffect(() => {
    pending.current = { savable, trimmed };
  });
  useEffect(
    () => () => {
      if (pending.current.savable) mutate({ lessonId, body: pending.current.trimmed });
    },
    [lessonId, mutate],
  );

  const deleteNote = async () => {
    try {
      await remove.mutateAsync({ lessonId });
      setText('');
      setSaved('');
      setSavedAt(null);
      toast.success('Note deleted');
    } catch (error) {
      toast.error('The note was not deleted', errorMessage(error));
    }
  };

  // One line of status under the editor. Errors are shown by the field itself, so they are not repeated here.
  const status = ((): string | null => {
    if (save.isPending) return 'Saving…';
    if (tooLong || (save.isError && dirty)) return null;
    if (dirty) return trimmed === '' ? 'Empty: the saved note is kept until you delete it' : 'Unsaved changes';
    return saved !== '' && savedAt ? 'Saved' : null;
  })();

  return (
    <div>
      <Field
        label="Your private note"
        hint="Only you can see this. It saves as you type."
        error={
          tooLong
            ? `Keep a note under ${formatNumber(NOTE_MAX_LENGTH)} characters (${formatNumber(trimmed.length)} now).`
            : save.isError && dirty
              ? `Not saved: ${errorMessage(save.error)}`
              : undefined
        }
      >
        <Textarea
          ref={textareaRef}
          rows={5}
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="What will you try? What surprised you? Write it down while it is fresh."
        />
      </Field>
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <Button size="sm" variant="secondary" onClick={() => persist(trimmed)} disabled={!savable} loading={save.isPending}>
          Save note
        </Button>
        {saved !== '' ? (
          <Button size="sm" variant="ghost" icon={Trash2} onClick={() => setConfirming(true)}>
            Delete
          </Button>
        ) : null}
        <p className="ml-auto text-caption text-muted" role="status">
          {status}
          {status === 'Saved' && savedAt ? (
            <>
              {' '}
              <RelativeTime date={savedAt} />
            </>
          ) : null}
        </p>
      </div>
      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title="Delete this note?"
        description="Your note on this lesson will be removed for good."
        confirmLabel="Delete note"
        tone="danger"
        onConfirm={deleteNote}
      />
    </div>
  );
}
