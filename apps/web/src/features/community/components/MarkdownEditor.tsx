import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { Page } from '@guild/shared';
import type { MemberSummary } from '@guild/shared/community';
import { api, type ApiError } from '@/lib/api.ts';
import { cn } from '@/lib/cn.ts';
import { Avatar, Field, Markdown, Textarea, formatNumber } from '@/ui';
import { useDebounced } from '../hooks.ts';

/** The `@handle` being typed just before the caret, if any. */
const MENTION_AT_CARET = /(?:^|[^a-z0-9_@./\\[-])@([a-z0-9_]{1,24})$/i;

export interface MarkdownEditorProps {
  label: string;
  hideLabel?: boolean;
  value: string;
  onChange: (value: string) => void;
  maxLength: number;
  error?: ReactNode;
  placeholder?: string;
  rows?: number;
  /** Called on Ctrl+Enter / Cmd+Enter. */
  onSubmit?: () => void;
  disabled?: boolean;
  /** Take focus when the surrounding dialog opens. */
  autoFocus?: boolean;
  /** Take focus as soon as the editor appears, with the caret after the text (inline reply and edit boxes). */
  focusOnMount?: boolean;
  className?: string;
}

/**
 * The writing box for posts and comments: a textarea with a preview of the rendered Markdown, a character
 * count near the limit, and member suggestions while an @handle is being typed.
 */
export function MarkdownEditor({
  label,
  hideLabel = false,
  value,
  onChange,
  maxLength,
  error,
  placeholder,
  rows = 5,
  onSubmit,
  disabled = false,
  autoFocus = false,
  focusOnMount = false,
  className,
}: MarkdownEditorProps) {
  const [preview, setPreview] = useState(false);
  const [caret, setCaret] = useState(0);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const inner = useRef<HTMLTextAreaElement | null>(null);
  const listId = useId();

  useEffect(() => {
    const node = inner.current;
    if (!focusOnMount || !node) return;
    node.focus();
    node.setSelectionRange(node.value.length, node.value.length);
    // Only when the editor first appears: later renders must not move the caret.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const typed = preview ? null : (MENTION_AT_CARET.exec(value.slice(0, caret))?.[1]?.toLowerCase() ?? null);
  const term = useDebounced(typed, 150);
  const lookup = typed !== null && term !== null && term === typed && dismissed !== typed;
  const suggestions = useQuery<Page<MemberSummary>, ApiError>({
    queryKey: ['community', 'mention', term],
    queryFn: ({ signal }) => api.get<Page<MemberSummary>>('/members', { query: { q: term, limit: 5 }, signal }),
    enabled: lookup,
    staleTime: 60_000,
  });
  const options = lookup ? (suggestions.data?.items ?? []) : [];
  const open = options.length > 0;
  const activeIndex = Math.min(active, Math.max(0, options.length - 1));

  const choose = (member: MemberSummary) => {
    if (typed === null) return;
    const start = caret - typed.length;
    const next = `${value.slice(0, start)}${member.handle} ${value.slice(caret)}`;
    const position = start + member.handle.length + 1;
    onChange(next);
    setCaret(position);
    requestAnimationFrame(() => {
      inner.current?.focus();
      inner.current?.setSelectionRange(position, position);
    });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (open) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        setActive((activeIndex + (event.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length);
        return;
      }
      const chosen = options[activeIndex];
      if ((event.key === 'Enter' || event.key === 'Tab') && !event.shiftKey && !event.metaKey && !event.ctrlKey && chosen) {
        event.preventDefault();
        choose(chosen);
        return;
      }
      if (event.key === 'Escape') {
        // Close the suggestions only; the surrounding dialog stays open.
        event.preventDefault();
        event.stopPropagation();
        setDismissed(typed);
        return;
      }
    }
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey) && onSubmit) {
      event.preventDefault();
      onSubmit();
    }
  };

  // The suggestions sit in the flow under the box, so no scrolling container can clip them: bring them into view.
  const list = useRef<HTMLUListElement | null>(null);
  useEffect(() => {
    if (open) list.current?.scrollIntoView({ block: 'nearest' });
  }, [open]);

  const remaining = maxLength - value.length;
  const nearLimit = remaining <= Math.max(50, Math.round(maxLength * 0.1));

  return (
    <Field
      label={label}
      hideLabel={hideLabel}
      error={error}
      className={className}
      labelAction={
        <button
          type="button"
          onClick={() => setPreview((shown) => !shown)}
          aria-pressed={preview}
          disabled={value.trim() === '' && !preview}
          className="touch-target rounded-sm font-semibold text-brand-text hover:underline disabled:text-faint disabled:no-underline"
        >
          {preview ? 'Keep writing' : 'Preview'}
        </button>
      }
      hint={
        <span className="flex flex-wrap justify-between gap-x-4">
          <span>Markdown works here. Type @ to mention a member.</span>
          {nearLimit ? (
            <span className={cn('tabular-nums', remaining < 0 && 'font-semibold text-danger-text')}>
              {remaining < 0 ? `${formatNumber(-remaining)} over the limit` : `${formatNumber(remaining)} left`}
            </span>
          ) : null}
        </span>
      }
    >
      <div>
        <Textarea
          ref={inner}
          value={value}
          rows={rows}
          placeholder={placeholder}
          disabled={disabled}
          hidden={preview}
          data-autofocus={autoFocus ? '' : undefined}
          aria-autocomplete="list"
          aria-controls={open ? listId : undefined}
          aria-activedescendant={open ? `${listId}-${activeIndex}` : undefined}
          onChange={(event) => {
            onChange(event.target.value);
            setCaret(event.target.selectionStart);
            setActive(0);
          }}
          onSelect={(event) => setCaret(event.currentTarget.selectionStart)}
          onKeyDown={onKeyDown}
          onBlur={() => setDismissed(typed)}
          onFocus={() => setDismissed(null)}
        />
        {preview ? (
          <div className="min-h-24 rounded-lg border border-line bg-sunken/60 px-3.5 py-2.5" aria-label="Preview">
            <Markdown compact>{value}</Markdown>
          </div>
        ) : null}
        {open ? (
          <ul
            ref={list}
            id={listId}
            role="listbox"
            aria-label="Members to mention"
            className="mt-1 max-h-60 animate-fade-in overflow-y-auto rounded-lg border border-line bg-raised p-1 shadow-md"
          >
            {options.map((member, index) => (
              <li
                key={member.id}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === activeIndex}
                // Keep focus in the textarea: choose on pointer down, before the blur.
                onPointerDown={(event) => {
                  event.preventDefault();
                  choose(member);
                }}
                onPointerEnter={() => setActive(index)}
                className={cn('flex min-h-11 cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-1.5', index === activeIndex && 'bg-fg/8')}
              >
                <Avatar name={member.name} src={member.avatarUrl} seed={member.id} size="sm" decorative />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-fg">{member.name}</span>
                  <span className="block truncate text-caption text-muted">@{member.handle}</span>
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <span className="sr-only" role="status">
        {open ? `${options.length} ${options.length === 1 ? 'member matches' : 'members match'}. Use the arrow keys and Enter to mention one.` : ''}
      </span>
    </Field>
  );
}
