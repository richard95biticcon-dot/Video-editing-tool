import { useEffect, useLayoutEffect, useRef } from 'react';
import { CircleSlash, Scissors, ShieldAlert, Sparkles } from 'lucide-react';
import { Avatar, CopyButton, Markdown, Spinner, VisuallyHidden, cn } from '@/ui';
import { useMe } from '@/lib/auth.tsx';
import type { ThreadMessage } from '../coachStore.ts';
import { unit } from './format.ts';

export interface ChatThreadProps {
  messages: ReadonlyArray<ThreadMessage>;
  /** Tighter spacing and smaller type, for the coach docked under a lesson. */
  compact?: boolean;
  className?: string;
}

function ReplyFooter({ message }: { message: ThreadMessage }) {
  const notes: { icon: typeof Scissors; text: string }[] = [];
  if (message.status === 'stopped') notes.push({ icon: CircleSlash, text: 'You stopped this reply.' });
  if (message.status === 'truncated') {
    notes.push({
      icon: Scissors,
      text:
        message.truncatedBy === 'credits'
          ? 'Cut short: your credit balance could not cover a longer reply.'
          : 'This reply reached its length limit. Ask the coach to continue.',
    });
  }
  const showCost = message.credits > 0;
  if (notes.length === 0 && !showCost && message.content === '') return null;
  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-muted">
      {notes.map(({ icon: Icon, text }) => (
        <span key={text} className="inline-flex items-center gap-1.5">
          <Icon className="size-3.5 shrink-0" aria-hidden="true" />
          {text}
        </span>
      ))}
      {showCost ? (
        <span className="tabular-nums">
          {message.credits} {unit(message.credits, 'credit')}
        </span>
      ) : null}
      {message.content !== '' && message.status !== 'streaming' ? <CopyButton text={message.content} label="Copy reply" /> : null}
    </div>
  );
}

function Reply({ message, compact }: { message: ThreadMessage; compact: boolean }) {
  if (message.status === 'refused') {
    return (
      <div className="flex items-start gap-2.5 rounded-lg border border-line bg-wash p-3 text-[0.9375rem] text-muted">
        <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <p>The coach could not answer this one. An automated safety check stopped the reply. Try asking in a different way.</p>
      </div>
    );
  }
  const waiting = message.status === 'streaming' && message.content === '';
  return (
    <>
      {waiting ? (
        <p className="flex items-center gap-2 py-1 text-[0.9375rem] text-muted">
          <Spinner size="sm" label={null} />
          Thinking…
        </p>
      ) : message.content === '' ? null : (
        <Markdown compact={compact} className="min-w-0">
          {message.content}
        </Markdown>
      )}
      {message.status === 'streaming' ? null : <ReplyFooter message={message} />}
    </>
  );
}

/**
 * The conversation. Member messages sit on the right, the coach's replies on the left as Markdown. The list
 * keeps itself scrolled to the newest text while a reply streams, unless the member has scrolled up to read.
 */
export function ChatThread({ messages, compact = false, className }: ChatThreadProps) {
  const me = useMe();
  const scroller = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  const last = messages.at(-1);
  const streaming = last?.status === 'streaming';

  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    const onScroll = (): void => {
      pinned.current = element.scrollHeight - element.scrollTop - element.clientHeight < 80;
    };
    element.addEventListener('scroll', onScroll, { passive: true });
    return () => element.removeEventListener('scroll', onScroll);
  }, []);

  // A message the member just sent always scrolls into view; streamed text only when they are at the bottom.
  const lastUserId = [...messages].reverse().find((message) => message.role === 'user')?.id;
  useLayoutEffect(() => {
    pinned.current = true;
  }, [lastUserId]);
  useLayoutEffect(() => {
    const element = scroller.current;
    if (element && pinned.current) element.scrollTop = element.scrollHeight;
  }, [messages.length, last?.content, last?.status]);

  return (
    <div ref={scroller} className={cn('min-h-0 overflow-y-auto overscroll-contain', className)} tabIndex={0} role="log" aria-label="Conversation with the coach" aria-live="off">
      <ol className={cn('mx-auto flex w-full max-w-3xl flex-col', compact ? 'gap-4 p-3' : 'gap-6 px-(--page-gutter) py-6')}>
        {messages.map((message) =>
          message.role === 'user' ? (
            <li key={message.id} className="flex justify-end gap-2.5">
              <div className="max-w-[85%] rounded-2xl rounded-br-md bg-brand-soft px-4 py-2.5 text-[0.9375rem] text-fg">
                <VisuallyHidden>You said: </VisuallyHidden>
                <p className="whitespace-pre-wrap wrap-break-word">{message.content}</p>
              </div>
              {compact ? null : (
                <span className="mt-0.5 hidden shrink-0 sm:block">
                  <Avatar name={me.name} src={me.avatarUrl} seed={me.id} size="sm" decorative />
                </span>
              )}
            </li>
          ) : (
            <li key={message.id} className="flex gap-2.5">
              <span aria-hidden="true" className={cn('mt-0.5 grid shrink-0 place-items-center rounded-full bg-inverse text-on-inverse', compact ? 'size-6' : 'size-8')}>
                <Sparkles className={compact ? 'size-3.5' : 'size-4'} />
              </span>
              <div className="min-w-0 flex-1">
                <VisuallyHidden>The coach said: </VisuallyHidden>
                <Reply message={message} compact={compact} />
              </div>
            </li>
          ),
        )}
      </ol>
      {/* One short announcement per reply instead of reading every streamed word aloud. */}
      <p className="sr-only" role="status" aria-live="polite">
        {streaming ? 'The coach is replying.' : last?.role === 'assistant' ? 'The coach has replied.' : ''}
      </p>
    </div>
  );
}
