import { useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import {
  type MemberSearchResult,
  type StartConversationResult,
  GROUP_MAX_MEMBERS,
  GROUP_TITLE_MAX_LENGTH,
  MESSAGE_MAX_LENGTH,
  START_CONVERSATION_TIER,
  StartConversationSchema,
} from '@guild/shared/messaging';
import { type ApiError, api, errorMessage, fieldErrors, isApiError } from '@/lib/api.ts';
import { useAccess } from '@/lib/auth.tsx';
import { Alert, Avatar, Button, Dialog, Field, Input, Skeleton, SkeletonGroup, Tag, Textarea, UpgradePrompt, VisuallyHidden } from '@/ui';
import { messagingApi, messagingKeys, useDebounced } from '../data.ts';

export interface NewMessageDialogProps {
  onClose: () => void;
  /** a member to start with, e.g. from /messages?to=<handle> */
  initialRecipient?: MemberSearchResult | null;
}

type Errors = Partial<Record<'handles' | 'title' | 'body', string>>;

const MAX_RECIPIENTS = GROUP_MAX_MEMBERS - 1;

function MemberOption({ result, onPick }: { result: MemberSearchResult; onPick: (result: MemberSearchResult) => void }) {
  const { member } = result;
  return (
    <li>
      <button
        type="button"
        onClick={() => onPick(result)}
        className="flex min-h-13 w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left hover:bg-fg/7 focus-visible:bg-fg/7"
      >
        <Avatar name={member.name} src={member.avatarUrl} seed={member.id} size="sm" decorative />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-fg">{member.name}</span>
          <span className="block truncate text-xs text-muted">
            @{member.handle}
            {member.headline ? ` · ${member.headline}` : ''}
          </span>
        </span>
        {result.conversationId ? <span className="shrink-0 text-xs text-faint">In your inbox</span> : null}
      </button>
    </li>
  );
}

/**
 * Starts a conversation: pick one member for a direct message or several for a group, then write the first message.
 * Mount it only while it is open, so every opening starts clean.
 */
export function NewMessageDialog({ onClose, initialRecipient = null }: NewMessageDialogProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { hasTier, hasRole } = useAccess();
  const [recipients, setRecipients] = useState<MemberSearchResult[]>(initialRecipient ? [initialRecipient] : []);
  const [term, setTerm] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [upgradeNeeded, setUpgradeNeeded] = useState(false);
  const [sending, setSending] = useState(false);
  const searchInput = useRef<HTMLInputElement>(null);
  const messageInput = useRef<HTMLTextAreaElement>(null);
  const results = useRef<HTMLUListElement>(null);
  const formId = useId();

  const debouncedTerm = useDebounced(term.trim(), 200);
  const search = useQuery<MemberSearchResult[], ApiError>({
    queryKey: messagingKeys.memberSearch(debouncedTerm),
    queryFn: ({ signal }) => messagingApi.searchMembers(debouncedTerm, signal),
    staleTime: 15_000,
  });

  const chosen = new Set(recipients.map((recipient) => recipient.member.id));
  const options = (search.data ?? []).filter((result) => !chosen.has(result.member.id) && !result.blockedByMe);
  const full = recipients.length >= MAX_RECIPIENTS;
  const isGroup = recipients.length > 1;
  // Suggestions help with the first pick. After that the list only appears while searching, so the message stays in view.
  const showResults = !full && (recipients.length === 0 || term.trim() !== '');

  // Free members may continue a conversation they already have, but not open a new one.
  const mayStart = hasTier(START_CONVERSATION_TIER) || hasRole('moderator');
  const continuesExisting = recipients.length === 1 && recipients[0]?.conversationId != null;
  const locked = upgradeNeeded || (!mayStart && recipients.length > 0 && !continuesExisting);

  const pick = (result: MemberSearchResult) => {
    setRecipients((current) => (current.some((item) => item.member.id === result.member.id) ? current : [...current, result]));
    setTerm('');
    setErrors((current) => ({ ...current, handles: undefined }));
    setUpgradeNeeded(false);
    // One recipient is the common case: move on to the message. Stay in the search box when building a group.
    if (recipients.length === 0) messageInput.current?.focus();
    else searchInput.current?.focus();
  };

  const remove = (id: string) => {
    setRecipients((current) => current.filter((item) => item.member.id !== id));
    setUpgradeNeeded(false);
    searchInput.current?.focus();
  };

  const onSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      const first = options[0];
      if (first && term.trim() !== '') pick(first);
    } else if (event.key === 'ArrowDown') {
      const first = results.current?.querySelector<HTMLButtonElement>('button');
      if (first) {
        event.preventDefault();
        first.focus();
      }
    } else if (event.key === 'Backspace' && term === '' && recipients.length > 0) {
      const last = recipients.at(-1);
      if (last) remove(last.member.id);
    }
  };

  const onResultsKeyDown = (event: KeyboardEvent<HTMLUListElement>) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const buttons = [...(results.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])];
    const index = buttons.findIndex((button) => button === document.activeElement);
    if (index === -1) return;
    event.preventDefault();
    if (event.key === 'ArrowUp' && index === 0) searchInput.current?.focus();
    else buttons[event.key === 'ArrowDown' ? Math.min(index + 1, buttons.length - 1) : index - 1]?.focus();
  };

  const submit = async (event?: FormEvent) => {
    event?.preventDefault();
    if (sending) return;
    const input = { handles: recipients.map((recipient) => recipient.member.handle), title: isGroup && title.trim() !== '' ? title.trim() : undefined, body };
    const parsed = StartConversationSchema.safeParse(input);
    if (!parsed.success) {
      const next: Errors = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if ((field === 'handles' || field === 'title' || field === 'body') && !next[field]) next[field] = issue.message;
      }
      setErrors(next);
      if (next.handles) searchInput.current?.focus();
      else if (next.body) messageInput.current?.focus();
      return;
    }

    setSending(true);
    setErrors({});
    setFormError(null);
    try {
      const result = await api.post<StartConversationResult>('/messaging/conversations', parsed.data);
      queryClient.setQueryData(messagingKeys.conversation(result.conversation.id), result.conversation);
      void queryClient.invalidateQueries({ queryKey: messagingKeys.conversations });
      void queryClient.invalidateQueries({ queryKey: messagingKeys.messages(result.conversation.id) });
      void queryClient.invalidateQueries({ queryKey: messagingKeys.memberSearch('') });
      onClose();
      void navigate(`/messages/${result.conversation.id}`);
    } catch (error) {
      if (isApiError(error, 'upgrade_required')) {
        setUpgradeNeeded(true);
      } else {
        const reported = fieldErrors(error);
        const fields: Errors = { handles: reported.handles, title: reported.title, body: reported.body };
        if (fields.handles || fields.title || fields.body) setErrors(fields);
        else setFormError(errorMessage(error));
      }
      setSending(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title="New message"
      description="Message one member, or add a few to start a group."
      initialFocusRef={initialRecipient ? messageInput : searchInput}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={sending} disabled={locked}>
            Send
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={(event) => void submit(event)} className="flex flex-col gap-4" noValidate>
        {formError ? <Alert tone="danger">{formError}</Alert> : null}

        <Field
          label="To"
          error={errors.handles}
          hint={full ? `A group can have up to ${GROUP_MAX_MEMBERS} members, you included.` : 'Search by name or @handle.'}
        >
          <Input
            ref={searchInput}
            type="search"
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            onKeyDown={onSearchKeyDown}
            placeholder={recipients.length === 0 ? 'Find a member' : 'Add another member'}
            leading={<Search aria-hidden="true" />}
            autoComplete="off"
            disabled={full}
          />
        </Field>

        {recipients.length > 0 ? (
          <ul aria-label="Recipients" className="-mt-1 flex flex-wrap gap-2">
            {recipients.map(({ member }) => (
              <li key={member.id} className="max-w-full">
                <Tag onRemove={() => remove(member.id)} removeLabel={`Remove ${member.name}`}>
                  {member.name}
                </Tag>
              </li>
            ))}
          </ul>
        ) : null}

        {showResults ? (
          <div aria-live="polite">
            {search.isPending ? (
              <SkeletonGroup label="Searching members" className="flex flex-col gap-2 px-2.5">
                {Array.from({ length: 3 }, (_, index) => (
                  <div key={index} className="flex items-center gap-3 py-1.5">
                    <Skeleton circle className="size-8" />
                    <Skeleton className="h-3.5 w-1/2" />
                  </div>
                ))}
              </SkeletonGroup>
            ) : search.isError ? (
              <Alert tone="danger">{errorMessage(search.error, 'The member search is not available right now.')}</Alert>
            ) : options.length === 0 ? (
              <p className="px-1 text-sm text-muted">{debouncedTerm === '' ? 'Start typing to find a member.' : `No members match "${debouncedTerm}".`}</p>
            ) : (
              <>
                <VisuallyHidden>
                  {options.length} {options.length === 1 ? 'member' : 'members'} found
                </VisuallyHidden>
                <p className="mb-1 px-1 text-eyebrow text-faint">{debouncedTerm === '' ? 'Suggested' : 'Members'}</p>
                <ul ref={results} aria-label={debouncedTerm === '' ? 'Suggested members' : 'Matching members'} onKeyDown={onResultsKeyDown} className="flex flex-col">
                  {options.map((result) => (
                    <MemberOption key={result.member.id} result={result} onPick={pick} />
                  ))}
                </ul>
              </>
            )}
          </div>
        ) : null}

        {isGroup ? (
          <Field label="Group name" optional error={errors.title}>
            <Input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={GROUP_TITLE_MAX_LENGTH} placeholder="Offers study group" />
          </Field>
        ) : null}

        {locked ? (
          <div className="flex flex-col gap-2">
            <UpgradePrompt tier={START_CONVERSATION_TIER} feature="Starting a conversation" compact />
            <p className="px-1 text-caption text-muted">You can always reply to members who message you first.</p>
          </div>
        ) : (
          <Field label="Message" error={errors.body} hint={continuesExisting ? 'You already have a conversation with this member. Your message is added to it.' : undefined}>
            <Textarea ref={messageInput} value={body} onChange={(event) => setBody(event.target.value)} rows={3} maxLength={MESSAGE_MAX_LENGTH} placeholder="Say hello" />
          </Field>
        )}
      </form>
    </Dialog>
  );
}
