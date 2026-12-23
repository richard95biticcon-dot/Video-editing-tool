import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Ban, Ellipsis, MessagesSquare, SquarePen } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { HANDLE_RE } from '@guild/shared';
import type { MemberSearchResult } from '@guild/shared/messaging';
import { type ApiError, isApiError } from '@/lib/api.ts';
import { Button, DropdownMenu, DropdownMenuItem, EmptyState, IconButton, PageLoader, cn, useToast } from '@/ui';
import { messagingApi, messagingKeys } from '../data.ts';
import { BlockedMembersDialog } from './BlockedMembersDialog.tsx';
import { ConversationList } from './ConversationList.tsx';
import { NewMessageDialog } from './NewMessageDialog.tsx';
import { Thread } from './Thread.tsx';

type Overlay = { kind: 'compose'; recipient: MemberSearchResult | null } | { kind: 'blocked' } | null;

/**
 * /messages and /messages/:conversationId share this frame. Large screens show the inbox and the open
 * conversation side by side; phones show one at a time (the inbox, then the thread with a back button).
 * `?to=<handle>` opens the conversation with that member, or the new-message dialog addressed to them.
 */
export function MessagesLayout({ conversationId }: { conversationId: string | null }) {
  const navigate = useNavigate();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [overlay, setOverlay] = useState<Overlay>(null);

  const requested = (params.get('to') ?? '').trim().replace(/^@/, '').toLowerCase();
  const toHandle = HANDLE_RE.test(requested) ? requested : null;
  const lookup = useQuery<MemberSearchResult, ApiError>({
    queryKey: messagingKeys.member(toHandle ?? ''),
    queryFn: ({ signal }) => messagingApi.member(toHandle ?? '', signal),
    enabled: toHandle !== null,
    staleTime: 0,
  });

  const hasToParam = params.has('to');
  const found = toHandle !== null ? lookup.data : undefined;
  const failed = hasToParam && (toHandle === null || lookup.isError);
  const failure = lookup.error;
  useEffect(() => {
    if (!hasToParam) return;
    const clear = () =>
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          next.delete('to');
          return next;
        },
        { replace: true },
      );
    if (found) {
      if (found.conversationId) {
        void navigate(`/messages/${found.conversationId}`, { replace: true });
      } else {
        clear();
        setOverlay({ kind: 'compose', recipient: found });
      }
    } else if (failed) {
      clear();
      toast.error(
        'We could not open that conversation',
        failure && !isApiError(failure, 'not_found') ? failure.message : 'That member does not exist or cannot be messaged.',
      );
    }
  }, [hasToParam, found, failed, failure, navigate, setParams, toast]);

  const compose = () => setOverlay({ kind: 'compose', recipient: null });
  const InboxHeading = conversationId === null ? 'h1' : 'h2';

  return (
    <div className="lg:grid lg:h-(--shell-content-h) lg:grid-cols-[minmax(18rem,22rem)_minmax(0,1fr)]">
      <aside className={cn('min-w-0 border-line lg:flex lg:min-h-0 lg:flex-col lg:border-r', conversationId === null ? 'block' : 'hidden')}>
        <div className="flex shrink-0 items-center gap-2 px-(--page-gutter) pt-5 pb-3 lg:px-5 lg:pt-6">
          <InboxHeading className="min-w-0 flex-1 text-title text-fg lg:text-heading">Messages</InboxHeading>
          <DropdownMenu trigger={<IconButton icon={Ellipsis} label="Message settings" />} align="end">
            <DropdownMenuItem icon={Ban} onSelect={() => setOverlay({ kind: 'blocked' })}>
              Blocked members
            </DropdownMenuItem>
          </DropdownMenu>
          <Button icon={SquarePen} size="sm" onClick={compose}>
            New message
          </Button>
        </div>
        <div className="px-[calc(var(--page-gutter)-0.75rem)] pb-4 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:px-2">
          <ConversationList activeId={conversationId} onCompose={compose} />
        </div>
      </aside>

      <section
        aria-label={conversationId === null ? undefined : 'Conversation'}
        className={cn('min-w-0 lg:flex lg:min-h-0 lg:flex-col', conversationId === null ? 'hidden' : 'flex h-(--shell-content-h) flex-col lg:h-auto')}
      >
        {conversationId !== null ? (
          <Thread key={conversationId} conversationId={conversationId} />
        ) : hasToParam && !failed ? (
          <PageLoader label="Opening the conversation" />
        ) : (
          <div className="grid flex-1 place-items-center">
            <EmptyState
              icon={MessagesSquare}
              title="Pick a conversation"
              description="Choose one from the list, or start a new one."
              action={{ label: 'New message', onClick: compose, icon: SquarePen, variant: 'secondary' }}
            />
          </div>
        )}
      </section>

      {overlay?.kind === 'compose' ? <NewMessageDialog onClose={() => setOverlay(null)} initialRecipient={overlay.recipient} /> : null}
      {overlay?.kind === 'blocked' ? <BlockedMembersDialog onClose={() => setOverlay(null)} /> : null}
    </div>
  );
}
