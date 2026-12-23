import { useEffect, useRef, type FormEvent, type KeyboardEvent, type Ref } from 'react';
import { ArrowUp, Square } from 'lucide-react';
import { COACH_MESSAGE_MAX } from '@guild/shared/ai';
import { CONTROL_CLASSES, IconButton, cn, formatNumber } from '@/ui';

export interface ChatComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSend: (message: string) => void;
  onStop: () => void;
  /** A reply is on its way: the send button becomes a stop button. */
  busy: boolean;
  /** Sending is not possible right now (nothing connected, no credits). The reason is shown elsewhere. */
  disabled?: boolean;
  placeholder?: string;
  /** Accessible name of the text box. */
  label?: string;
  compact?: boolean;
  autoFocus?: boolean;
  textareaRef?: Ref<HTMLTextAreaElement>;
  className?: string;
}

const MAX_HEIGHT_PX = 200;

/** The message box: grows with its text, Enter sends, Shift+Enter starts a new line, and stop replaces send while a reply streams. */
export function ChatComposer({ value, onChange, onSend, onStop, busy, disabled = false, placeholder = 'Ask the coach…', label = 'Message the coach', compact = false, autoFocus = false, textareaRef, className }: ChatComposerProps) {
  const inner = useRef<HTMLTextAreaElement | null>(null);
  const trimmed = value.trim();
  const tooLong = trimmed.length > COACH_MESSAGE_MAX;
  const canSend = !busy && !disabled && trimmed !== '' && !tooLong;

  // Grow with the text up to a limit, then scroll inside.
  useEffect(() => {
    const element = inner.current;
    if (!element) return;
    element.style.height = 'auto';
    element.style.height = `${Math.min(element.scrollHeight, MAX_HEIGHT_PX)}px`;
  }, [value]);

  const submit = (): void => {
    if (canSend) onSend(trimmed);
  };
  const onSubmit = (event: FormEvent): void => {
    event.preventDefault();
    submit();
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    // Enter sends, unless the member is composing (IME) or asked for a new line.
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  };
  const setRef = (element: HTMLTextAreaElement | null): void => {
    inner.current = element;
    if (typeof textareaRef === 'function') textareaRef(element);
    else if (textareaRef) textareaRef.current = element;
  };

  const nearLimit = trimmed.length > COACH_MESSAGE_MAX * 0.9;
  return (
    <form onSubmit={onSubmit} className={cn('w-full', className)}>
      <div className="flex items-end gap-2">
        <textarea
          ref={setRef}
          rows={1}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          aria-label={label}
          aria-invalid={tooLong || undefined}
          disabled={disabled}
          autoFocus={autoFocus}
          enterKeyHint="send"
          className={cn(CONTROL_CLASSES, 'max-h-52 min-h-11 flex-1 resize-none px-3.5 py-2.5 leading-relaxed', compact ? 'text-[0.9375rem]' : '')}
        />
        {busy ? (
          <IconButton type="button" icon={Square} label="Stop the reply" variant="secondary" size="lg" onClick={onStop} />
        ) : (
          <IconButton type="submit" icon={ArrowUp} label="Send message" variant="primary" size="lg" disabled={!canSend} />
        )}
      </div>
      {nearLimit ? (
        <p className={cn('mt-1 text-right text-caption tabular-nums', tooLong ? 'text-danger-text' : 'text-muted')} role={tooLong ? 'alert' : undefined}>
          {formatNumber(trimmed.length)} / {formatNumber(COACH_MESSAGE_MAX)}
          {tooLong ? ' — shorten your message to send it' : ''}
        </p>
      ) : null}
    </form>
  );
}
