import { useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { SendHorizontal } from 'lucide-react';
import { MESSAGE_MAX_LENGTH } from '@guild/shared/messaging';
import { getPlatformInfo } from '@/lib/platform.ts';
import { CONTROL_CLASSES, IconButton, cn } from '@/ui';

export interface ComposerProps {
  /** Sends the text. Rejecting keeps the draft so nothing typed is lost. */
  onSend: (body: string) => Promise<void>;
  /** Remembers the draft per conversation while the page is open. */
  draftKey: string;
  placeholder?: string;
}

const MAX_HEIGHT_PX = 168;
/** Show the counter only when the limit is in sight. */
const COUNTER_FROM = MESSAGE_MAX_LENGTH - 200;

const drafts = new Map<string, string>();

/** The message box of a thread: grows with the text, Enter sends (Shift+Enter for a new line; on touch screens Enter is a new line). */
export function Composer({ onSend, draftKey, placeholder = 'Write a message' }: ComposerProps) {
  const [text, setText] = useState(() => drafts.get(draftKey) ?? '');
  const [sending, setSending] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const { isTouch } = getPlatformInfo();

  // Grow with the content up to a few lines, then scroll inside.
  useLayoutEffect(() => {
    const element = area.current;
    if (!element) return;
    element.style.height = 'auto';
    element.style.height = `${Math.min(element.scrollHeight, MAX_HEIGHT_PX)}px`;
  }, [text]);

  const latest = useRef(text);
  const update = (value: string) => {
    latest.current = value;
    setText(value);
    if (value === '') drafts.delete(draftKey);
    else drafts.set(draftKey, value);
  };

  const body = text.trim();
  const tooLong = body.length > MESSAGE_MAX_LENGTH;
  const canSend = body !== '' && !tooLong && !sending;

  const submit = async () => {
    if (!canSend) return;
    const sent = body;
    setSending(true);
    // The box empties at once, so the member can keep typing while the message is on its way.
    update('');
    try {
      await onSend(sent);
    } catch {
      // The caller has already said what went wrong. Put the text back for another try, unless something new was typed.
      if (latest.current === '') update(sent);
    } finally {
      setSending(false);
      area.current?.focus();
    }
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void submit();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing || isTouch) return;
    event.preventDefault();
    void submit();
  };

  return (
    <form onSubmit={onSubmit} className="flex items-end gap-2">
      <div className="min-w-0 flex-1">
        <label htmlFor={`composer-${draftKey}`} className="sr-only">
          Message
        </label>
        <textarea
          ref={area}
          id={`composer-${draftKey}`}
          rows={1}
          value={text}
          onChange={(event) => update(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          aria-invalid={tooLong || undefined}
          aria-describedby={text.length >= COUNTER_FROM ? `composer-${draftKey}-count` : undefined}
          enterKeyHint={isTouch ? 'enter' : 'send'}
          className={cn(CONTROL_CLASSES, 'max-h-42 min-h-11 resize-none px-3.5 py-2.5 leading-normal')}
        />
        {text.length >= COUNTER_FROM ? (
          <p id={`composer-${draftKey}-count`} className={cn('mt-1 text-right text-xs tabular-nums', tooLong ? 'font-semibold text-danger-text' : 'text-faint')}>
            {body.length.toLocaleString()} / {MESSAGE_MAX_LENGTH.toLocaleString()}
          </p>
        ) : null}
      </div>
      <IconButton type="submit" variant="primary" size="lg" icon={SendHorizontal} label="Send message" loading={sending} disabled={!canSend} />
    </form>
  );
}
