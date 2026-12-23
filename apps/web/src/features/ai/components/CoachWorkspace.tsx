import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, BookOpen, Ellipsis, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import type { CoachConversation, CoachConversationDetail } from '@guild/shared/ai';
import { api, errorMessage, fieldErrors } from '@/lib/api.ts';
import { useMe } from '@/lib/auth.tsx';
import { useDocumentTitle } from '@/lib/title.ts';
import {
  Badge,
  Button,
  ConfirmDialog,
  Dialog,
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuSeparator,
  ErrorState,
  Field,
  IconButton,
  Input,
  Skeleton,
  SkeletonGroup,
  SkeletonText,
  cn,
  preloadMarkdown,
  useToast,
} from '@/ui';
import { aiKeys, useAiStatus, useConversation } from '../api.ts';
import { NEW_CONVERSATION_SLOT, conversationSlot, threadMessages, useCoachTurn } from '../coachStore.ts';
import { AiNotice, standingProblem } from './AiNotice.tsx';
import { ChatComposer } from './ChatComposer.tsx';
import { ChatThread } from './ChatThread.tsx';
import { ConversationList } from './ConversationList.tsx';
import { CreditMeter } from './CreditMeter.tsx';

/** Router state that asks /coach to send a question straight away (set by the dashboard widget). */
export interface CoachLocationState {
  ask?: string;
}

const SUGGESTED_PROMPTS = [
  { label: 'Find the weak spot in my offer', prompt: 'Look at my offer and tell me the weakest part of it, and what you would change first.' },
  { label: 'Plan this week', prompt: 'Given my business and goals, what is the one marketing task I should focus on this week, and how will I know it worked?' },
  { label: 'Sharpen my headline', prompt: 'Help me write a clearer headline for my main page. Ask me what you need to know first.' },
  { label: 'Pick a metric', prompt: 'Which one number should I be watching at my stage, and how do I start measuring it?' },
];

/** Location states that were already acted on, so a re-render or a remount never sends the question twice. */
const handledAsks = new Set<string>();

function NewConversation() {
  const me = useMe();
  const navigate = useNavigate();
  const location = useLocation();
  const { data: status } = useAiStatus();
  const { turn, busy, send, stop, dismiss, moveTo } = useCoachTurn(NEW_CONVERSATION_SLOT);
  const [draft, setDraft] = useState('');
  const blocked = standingProblem(status, me.aiCredits) !== null;
  const profileEmpty = !me.business.businessName && !me.business.offer && !me.business.audience;

  // As soon as the server has created the conversation it gets its own URL; the reply keeps streaming there.
  const createdId = turn && turn.phase !== 'error' ? turn.conversationId : null;
  useEffect(() => {
    if (!createdId) return;
    moveTo(conversationSlot(createdId));
    void navigate(`/coach/${createdId}`);
  }, [createdId, moveTo, navigate]);

  // A question handed over by the dashboard widget is sent once.
  const ask = (location.state as CoachLocationState | null)?.ask;
  useEffect(() => {
    // Wait for the status: a question that cannot be sent goes into the box instead.
    if (!ask || status === undefined || handledAsks.has(location.key)) return;
    handledAsks.add(location.key);
    if (blocked) setDraft(ask);
    else send({ message: ask });
    void navigate('.', { replace: true, state: null });
  }, [ask, location.key, status, blocked, send, navigate]);

  // A failed first message goes back into the box, ready to be sent again.
  const failed = turn?.phase === 'error' ? turn : null;
  useEffect(() => {
    if (failed) setDraft((current) => (current === '' ? failed.userText : current));
  }, [failed]);

  const submit = (message: string): void => {
    setDraft('');
    send({ message });
  };

  return (
    <div className="flex flex-1 flex-col px-(--page-gutter) py-6 lg:min-h-0 lg:overflow-y-auto lg:py-10">
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col lg:justify-center">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="mb-2 flex items-center gap-1.5 text-eyebrow text-accent-text">
              <Sparkles className="size-3.5" aria-hidden="true" />
              Coach
            </p>
            <h1 className="text-title text-fg">What are you working on{me.name ? `, ${me.name.split(/\s+/)[0]}` : ''}?</h1>
          </div>
          <CreditMeter />
        </div>
        <p className="mt-2 max-w-xl text-body text-muted">
          Bring an offer, a page, a campaign or a plain question. The coach answers from the same standards as the library: credited ideas, no invented numbers, a concrete next step.
        </p>

        <div className="mt-6 flex flex-col gap-3">
          {failed ? <AiNotice error={failed.error} status={status} onRetry={() => submit(draft || failed.userText)} onDismiss={dismiss} /> : <AiNotice status={status} />}
          <ChatComposer value={draft} onChange={setDraft} onSend={submit} onStop={stop} busy={busy} disabled={blocked} autoFocus={!blocked} placeholder="Ask the coach anything about your marketing…" />
        </div>

        <section aria-labelledby="coach-suggestions" className="mt-6">
          <h2 id="coach-suggestions" className="text-eyebrow text-faint">
            Or start from one of these
          </h2>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {SUGGESTED_PROMPTS.map((suggestion) => (
              <li key={suggestion.label}>
                <button
                  type="button"
                  disabled={blocked || busy}
                  onClick={() => submit(suggestion.prompt)}
                  className="flex min-h-11 w-full flex-col gap-0.5 rounded-lg border border-line bg-surface px-4 py-3 text-left shadow-xs transition-colors duration-(--duration-fast) hover:border-fg/30 hover:bg-wash disabled:pointer-events-none disabled:opacity-50"
                >
                  <span className="text-sm font-semibold text-fg">{suggestion.label}</span>
                  <span className="line-clamp-2 text-caption text-muted">{suggestion.prompt}</span>
                </button>
              </li>
            ))}
          </ul>
          {profileEmpty ? (
            <p className="mt-4 text-caption text-muted">
              The coach tailors its advice to your business profile, and yours is empty.{' '}
              <Link to="/settings/profile" className="font-medium text-brand-text underline underline-offset-4">
                Fill it in
              </Link>
            </p>
          ) : null}
        </section>
      </div>
    </div>
  );
}

function RenameDialog({ conversation, open, onClose }: { conversation: CoachConversation; open: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [title, setTitle] = useState(conversation.title);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setTitle(conversation.title);
      setError(null);
    }
  }, [open, conversation.title]);

  const save = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const updated = await api.patch<CoachConversation>(`/ai/conversations/${conversation.id}`, { title });
      queryClient.setQueryData<CoachConversationDetail>(aiKeys.conversation(conversation.id), (current) => (current ? { ...current, conversation: updated } : current));
      void queryClient.invalidateQueries({ queryKey: aiKeys.conversations });
      toast.success('Conversation renamed');
      onClose();
    } catch (failure) {
      setError(fieldErrors(failure).title ?? errorMessage(failure));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Rename conversation"
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="rename-conversation" loading={saving}>
            Save
          </Button>
        </>
      }
    >
      <form id="rename-conversation" onSubmit={(event) => void save(event)}>
        <Field label="Title" error={error}>
          <Input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} data-autofocus="" />
        </Field>
      </form>
    </Dialog>
  );
}

function Conversation({ id }: { id: string }) {
  const me = useMe();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { data: status } = useAiStatus();
  const query = useConversation(id);
  const { turn, busy, send, stop, dismiss, moveTo } = useCoachTurn(conversationSlot(id));
  const [draft, setDraft] = useState('');
  const [renaming, setRenaming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const composer = useRef<HTMLTextAreaElement>(null);

  const conversation = query.data?.conversation ?? turn?.done?.conversation ?? null;
  useDocumentTitle(conversation?.title);

  const failed = turn?.phase === 'error' ? turn : null;
  useEffect(() => {
    if (failed) setDraft((current) => (current === '' ? failed.userText : current));
  }, [failed]);

  // The very first message of a conversation failed: the server did not keep the conversation, so the
  // failure and the unsent message go back to the "new conversation" screen.
  const gone = query.error?.code === 'not_found';
  useEffect(() => {
    if (!failed || !gone) return;
    moveTo(NEW_CONVERSATION_SLOT);
    void navigate('/coach', { replace: true });
  }, [failed, gone, moveTo, navigate]);

  const submit = (message: string): void => {
    setDraft('');
    send({ conversationId: id, message });
  };

  const remove = async (): Promise<void> => {
    try {
      await api.delete(`/ai/conversations/${id}`);
      dismiss();
      queryClient.removeQueries({ queryKey: aiKeys.conversation(id) });
      void queryClient.invalidateQueries({ queryKey: aiKeys.conversations });
      toast.success('Conversation deleted');
      void navigate('/coach', { replace: true });
    } catch (failure) {
      toast.error('Could not delete the conversation', errorMessage(failure));
    }
  };

  const messages = threadMessages(query.data?.messages ?? [], turn);
  const blocked = standingProblem(status, me.aiCredits) !== null;
  // A conversation that was only just created is shown from its live turn while the first fetch is under way.
  const showThread = query.data !== undefined || turn !== null;

  return (
    <div className="flex h-(--shell-content-h) min-w-0 flex-1 flex-col">
      <header className="flex items-center gap-2 border-b border-line px-(--page-gutter) py-2.5 lg:px-6">
        <IconButton icon={ArrowLeft} label="All conversations" className="-ml-2 lg:hidden" onClick={() => void navigate('/coach')} />
        <div className="min-w-0 flex-1">
          {conversation ? (
            <h1 className="truncate text-subheading text-fg">{conversation.title}</h1>
          ) : (
            <h1 className="text-subheading text-fg">{query.isError ? 'Conversation' : <Skeleton className="h-5 w-48" />}</h1>
          )}
          {conversation?.lessonId && conversation.lessonTitle ? (
            <Link to={`/learn/${conversation.lessonId}`} className="mt-0.5 flex min-h-6 items-center gap-1.5 text-caption text-brand-text hover:underline">
              <BookOpen className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{conversation.lessonTitle}</span>
            </Link>
          ) : null}
        </div>
        {conversation?.demo ? <Badge tone="neutral">Demo</Badge> : null}
        <CreditMeter className="hidden sm:inline-flex" />
        {conversation ? (
          <DropdownMenu trigger={<IconButton icon={Ellipsis} label="Conversation actions" />} align="end">
            <DropdownMenuItem icon={Plus} to="/coach">
              New conversation
            </DropdownMenuItem>
            <DropdownMenuItem icon={Pencil} onSelect={() => setRenaming(true)}>
              Rename
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem icon={Trash2} danger disabled={busy} onSelect={() => setDeleting(true)}>
              Delete
            </DropdownMenuItem>
          </DropdownMenu>
        ) : null}
      </header>

      {query.isError && !turn ? (
        <div className="flex-1 overflow-y-auto">
          <ErrorState error={query.error} onRetry={query.error.code === 'not_found' ? undefined : () => void query.refetch()} description={query.error.code === 'not_found' ? 'This conversation does not exist, or it was deleted.' : undefined} />
          <div className="flex justify-center">
            <Button to="/coach" variant="secondary">
              Back to the coach
            </Button>
          </div>
        </div>
      ) : !showThread ? (
        <SkeletonGroup label="Loading the conversation" className="mx-auto w-full max-w-3xl flex-1 px-(--page-gutter) py-6">
          <Skeleton className="ml-auto h-10 w-2/3 rounded-2xl" />
          <SkeletonText lines={5} className="mt-6" />
        </SkeletonGroup>
      ) : (
        <>
          <ChatThread messages={messages} className="flex-1" />
          <div className="border-t border-line bg-canvas px-(--page-gutter) pt-3 pb-[max(0.75rem,var(--safe-bottom))] lg:px-6">
            <div className="mx-auto flex w-full max-w-3xl flex-col gap-2">
              {failed ? (
                <AiNotice error={failed.error} status={status} onRetry={() => submit(draft || failed.userText)} onDismiss={dismiss} />
              ) : (
                <AiNotice status={status} />
              )}
              <ChatComposer textareaRef={composer} value={draft} onChange={setDraft} onSend={submit} onStop={stop} busy={busy} disabled={blocked} placeholder="Reply to the coach…" />
              <div className="flex justify-center sm:hidden">
                <CreditMeter />
              </div>
            </div>
          </div>
        </>
      )}

      {conversation ? <RenameDialog conversation={conversation} open={renaming} onClose={() => setRenaming(false)} /> : null}
      <ConfirmDialog
        open={deleting}
        onClose={() => setDeleting(false)}
        title="Delete this conversation?"
        description="The messages are removed for good. Credits already spent are not refunded."
        confirmLabel="Delete"
        tone="danger"
        onConfirm={remove}
      />
    </div>
  );
}

/**
 * The coach: the conversation list beside the open conversation on large screens, one at a time on phones.
 * Both coach routes render it, so moving between them keeps the same frame.
 */
export function CoachWorkspace({ conversationId }: { conversationId: string | null }) {
  useEffect(() => {
    preloadMarkdown();
  }, []);

  return (
    <div className="flex flex-col lg:h-(--shell-content-h) lg:flex-row">
      <aside
        aria-label="Your conversations"
        className={cn('order-2 border-line lg:order-1 lg:flex lg:w-80 lg:shrink-0 lg:flex-col lg:border-r', conversationId ? 'hidden' : 'border-t lg:border-t-0')}
      >
        <div className="flex items-center justify-between gap-2 px-(--page-gutter) pt-5 pb-1 lg:px-4 lg:pt-4">
          <h2 className="text-subheading text-fg">Conversations</h2>
          {conversationId ? (
            <Button to="/coach" size="sm" variant="secondary" icon={Plus}>
              New
            </Button>
          ) : null}
        </div>
        <ConversationList className="px-(--page-gutter) pb-6 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:px-0 lg:pb-0" />
      </aside>
      <div className="order-1 flex min-w-0 flex-1 flex-col lg:order-2">{conversationId ? <Conversation key={conversationId} id={conversationId} /> : <NewConversation />}</div>
    </div>
  );
}
