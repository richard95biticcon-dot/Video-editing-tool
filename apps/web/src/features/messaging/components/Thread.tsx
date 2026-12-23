import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Ban, BellOff, BellRing, Ellipsis, LogOut, MessageCircleOff, Pencil, Trash2, UserRound } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import type { Page } from '@guild/shared';
import {
  type Conversation,
  type ConversationUpdatedPayload,
  type Message,
  type MessageDeletedPayload,
  type MessageNewPayload,
  type MessageReadPayload,
  GROUP_TITLE_MAX_LENGTH,
} from '@guild/shared/messaging';
import { type ApiError, api, errorMessage, fieldErrors, isApiError } from '@/lib/api.ts';
import { useMe } from '@/lib/auth.tsx';
import { useRealtime, useRealtimeReconnect } from '@/lib/realtime.ts';
import { useDocumentTitle } from '@/lib/title.ts';
import {
  Alert,
  Avatar,
  Button,
  ConfirmDialog,
  Dialog,
  Divider,
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuSeparator,
  EmptyState,
  ErrorState,
  Field,
  IconButton,
  Input,
  Skeleton,
  SkeletonGroup,
  cn,
  formatDateTime,
  formatTime,
  useToast,
} from '@/ui';
import { addMessageToCache, markMessageDeleted, messagingApi, messagingKeys } from '../data.ts';
import { dayLabel, isSameDay, linkify } from '../format.tsx';
import { Composer } from './Composer.tsx';
import { ConversationAvatar } from './ConversationList.tsx';

/** Messages from the same member within this window are shown as one group. */
const GROUP_WINDOW_MS = 5 * 60_000;
/** Close enough to the bottom to follow new messages automatically. */
const STICKY_PX = 96;

function useDocumentVisible(): boolean {
  const [visible, setVisible] = useState(() => document.visibilityState === 'visible');
  useEffect(() => {
    const update = () => setVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  return visible;
}

interface BubbleProps {
  message: Message;
  mine: boolean;
  /** first / last message of a run by the same member */
  groupStart: boolean;
  groupEnd: boolean;
  /** show who wrote it (group conversations) */
  showSender: boolean;
  onDelete: (message: Message) => void;
}

function Bubble({ message, mine, groupStart, groupEnd, showSender, onDelete }: BubbleProps) {
  return (
    <li className={cn('group/message flex items-end gap-2', mine ? 'flex-row-reverse' : 'flex-row', groupStart ? 'mt-3' : 'mt-0.5')}>
      {mine ? null : (
        // The avatar lines up with the bubble, not with the time under it.
        <span className="w-8 shrink-0 pb-[1.125rem]">
          {groupEnd ? <Avatar name={message.sender.name} src={message.sender.avatarUrl} seed={message.sender.id} size="sm" decorative /> : null}
        </span>
      )}
      <div className={cn('flex max-w-[82%] min-w-0 flex-col sm:max-w-[70%]', mine ? 'items-end' : 'items-start')}>
        {showSender && groupStart && !mine ? <span className="mb-0.5 px-1 text-xs font-semibold text-muted">{message.sender.name}</span> : null}
        <div
          className={cn(
            'rounded-2xl px-3.5 py-2 text-[0.9375rem] leading-relaxed break-words whitespace-pre-wrap [overflow-wrap:anywhere]',
            mine ? 'bg-brand text-on-brand' : 'bg-sunken text-fg',
            message.deleted && 'border border-line bg-transparent text-muted italic',
          )}
        >
          <span className="sr-only">
            {mine ? 'You' : message.sender.name}, {formatDateTime(message.createdAt)}:{' '}
          </span>
          {message.deleted ? 'Message deleted' : linkify(message.body)}
        </div>
        {groupEnd ? (
          <time dateTime={message.createdAt} title={formatDateTime(message.createdAt)} className="mt-0.5 px-1 text-[0.6875rem] text-faint">
            {formatTime(message.createdAt)}
          </time>
        ) : null}
      </div>
      {mine && !message.deleted ? (
        <IconButton
          icon={Trash2}
          label="Delete message"
          size="sm"
          onClick={() => onDelete(message)}
          className="mb-4 opacity-0 transition-opacity group-focus-within/message:opacity-100 group-hover/message:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-40"
        />
      ) : null}
    </li>
  );
}

function ThreadSkeleton() {
  return (
    <SkeletonGroup label="Loading the conversation" className="flex flex-1 flex-col justify-end gap-3 p-4">
      <Skeleton className="h-10 w-3/5 rounded-2xl" />
      <Skeleton className="h-10 w-2/5 self-end rounded-2xl" />
      <Skeleton className="h-16 w-1/2 rounded-2xl" />
      <Skeleton className="h-10 w-1/3 self-end rounded-2xl" />
    </SkeletonGroup>
  );
}

/** "Seen", or who has seen the member's latest message in a group. */
function seenLabel(conversation: Conversation, lastOwnId: string): string | null {
  const readers = conversation.participants.filter((participant) => participant.lastReadMessageId !== null && participant.lastReadMessageId >= lastOwnId);
  if (readers.length === 0) return null;
  if (conversation.kind === 'direct') return 'Seen';
  if (readers.length === conversation.participants.length) return 'Seen by everyone';
  if (readers.length <= 2) return `Seen by ${readers.map((reader) => reader.name.split(/\s+/)[0]).join(' and ')}`;
  return `Seen by ${readers.length}`;
}

type DialogState = { kind: 'rename' } | { kind: 'leave' } | { kind: 'block' } | { kind: 'delete'; message: Message } | null;

/** One conversation: header, the messages (kept live by the realtime stream), and the composer. */
export function Thread({ conversationId }: { conversationId: string }) {
  const me = useMe();
  const toast = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const visible = useDocumentVisible();
  const [dialog, setDialog] = useState<DialogState>(null);
  const [title, setTitle] = useState('');
  const [titleError, setTitleError] = useState<string | null>(null);
  const [renaming, setRenaming] = useState(false);

  const conversationQuery = useQuery<Conversation, ApiError>({
    queryKey: messagingKeys.conversation(conversationId),
    queryFn: ({ signal }) => messagingApi.conversation(conversationId, signal),
  });
  const messagesQuery = useInfiniteQuery<Page<Message>, ApiError, Message[], ReturnType<typeof messagingKeys.messages>, string | null>({
    queryKey: messagingKeys.messages(conversationId),
    queryFn: ({ pageParam, signal }) => messagingApi.messages(conversationId, pageParam, signal),
    initialPageParam: null,
    getNextPageParam: (last) => last.nextCursor,
    // Pages arrive newest first; the thread reads oldest to newest.
    select: (data) => data.pages.flatMap((page) => page.items).reverse(),
  });

  const conversation = conversationQuery.data;
  const messages = useMemo(() => messagesQuery.data ?? [], [messagesQuery.data]);
  useDocumentTitle(conversation?.title);

  const refreshLists = () => {
    void queryClient.invalidateQueries({ queryKey: messagingKeys.conversations });
    void queryClient.invalidateQueries({ queryKey: messagingKeys.unread });
  };
  const refreshConversation = () => void queryClient.invalidateQueries({ queryKey: messagingKeys.conversation(conversationId) });

  // --- live updates --------------------------------------------------------------------------------------------
  useRealtime<MessageNewPayload>('message.new', (payload) => {
    if (payload.conversationId !== conversationId) return;
    addMessageToCache(queryClient, payload.message);
    refreshConversation();
  });
  useRealtime<MessageReadPayload>('message.read', (payload) => {
    if (payload.conversationId !== conversationId) return;
    queryClient.setQueryData<Conversation>(messagingKeys.conversation(conversationId), (current) =>
      current
        ? {
            ...current,
            participants: current.participants.map((participant) =>
              participant.id === payload.userId ? { ...participant, lastReadMessageId: payload.lastReadMessageId } : participant,
            ),
          }
        : current,
    );
  });
  useRealtime<MessageDeletedPayload>('message.deleted', (payload) => {
    if (payload.conversationId === conversationId) markMessageDeleted(queryClient, conversationId, payload.messageId);
  });
  useRealtime<ConversationUpdatedPayload>('message.conversation', (payload) => {
    if (payload.conversationId === conversationId) refreshConversation();
  });
  useRealtimeReconnect(() => {
    refreshConversation();
    void queryClient.invalidateQueries({ queryKey: messagingKeys.messages(conversationId) });
  });

  // --- read state ----------------------------------------------------------------------------------------------
  const unread = conversation?.unreadCount ?? 0;
  const latestId = conversation?.lastMessage?.id ?? null;
  const markedRef = useRef<string | null>(null);
  useEffect(() => {
    // Only a thread that is actually on screen counts as read.
    if (unread === 0 || latestId === null || !visible || markedRef.current === latestId) return;
    markedRef.current = latestId;
    messagingApi
      .markRead(conversationId)
      .then((updated) => {
        queryClient.setQueryData(messagingKeys.conversation(conversationId), updated);
        void queryClient.invalidateQueries({ queryKey: messagingKeys.conversations });
        void queryClient.invalidateQueries({ queryKey: messagingKeys.unread });
      })
      .catch(() => {
        markedRef.current = null;
      });
  }, [unread, latestId, visible, conversationId, queryClient]);

  // --- scrolling -----------------------------------------------------------------------------------------------
  const scroller = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const restore = useRef<{ height: number; top: number } | null>(null);
  const newestId = messages.at(-1)?.id ?? null;
  const oldestId = messages[0]?.id ?? null;
  const newestIsMine = messages.at(-1)?.sender.id === me.id;

  useLayoutEffect(() => {
    const element = scroller.current;
    if (!element) return;
    if (restore.current) {
      // Older messages were added above: keep what the member was reading in place.
      element.scrollTop = element.scrollHeight - restore.current.height + restore.current.top;
      restore.current = null;
    }
  }, [oldestId]);

  useLayoutEffect(() => {
    const element = scroller.current;
    if (!element || newestId === null) return;
    if (stick.current || newestIsMine) element.scrollTop = element.scrollHeight;
  }, [newestId, newestIsMine]);

  const onScroll = () => {
    const element = scroller.current;
    if (element) stick.current = element.scrollHeight - element.scrollTop - element.clientHeight < STICKY_PX;
  };

  const loadOlder = () => {
    const element = scroller.current;
    if (element) restore.current = { height: element.scrollHeight, top: element.scrollTop };
    void messagesQuery.fetchNextPage();
  };

  // --- actions -------------------------------------------------------------------------------------------------
  const send = async (body: string) => {
    try {
      const message = await api.post<Message>(`/messaging/conversations/${conversationId}/messages`, { body });
      stick.current = true;
      addMessageToCache(queryClient, message);
      refreshConversation();
      refreshLists();
    } catch (error) {
      toast.error('Your message was not sent', errorMessage(error));
      if (isApiError(error, 'forbidden') || isApiError(error, 'not_found')) refreshConversation();
      throw error;
    }
  };

  const patchConversation = async (input: { muted?: boolean; title?: string }): Promise<Conversation> => {
    const updated = await api.patch<Conversation>(`/messaging/conversations/${conversationId}`, input);
    queryClient.setQueryData(messagingKeys.conversation(conversationId), updated);
    refreshLists();
    return updated;
  };

  const toggleMute = async () => {
    if (!conversation) return;
    try {
      const updated = await patchConversation({ muted: !conversation.muted });
      toast.success(updated.muted ? 'Conversation muted' : 'Conversation unmuted');
    } catch (error) {
      toast.error('Could not update the conversation', errorMessage(error));
    }
  };

  const rename = async () => {
    setRenaming(true);
    setTitleError(null);
    try {
      await patchConversation({ title: title.trim() });
      setDialog(null);
    } catch (error) {
      setTitleError(fieldErrors(error).title ?? errorMessage(error));
    } finally {
      setRenaming(false);
    }
  };

  const leave = async () => {
    try {
      await api.post(`/messaging/conversations/${conversationId}/leave`);
      refreshLists();
      toast.success('You left the conversation');
      void navigate('/messages', { replace: true });
    } catch (error) {
      toast.error('Could not leave the conversation', errorMessage(error));
    }
  };

  const other = conversation?.kind === 'direct' ? conversation.participants[0] : undefined;

  const block = async () => {
    if (!other) return;
    try {
      await api.post('/messaging/blocks', { handle: other.handle });
      void queryClient.invalidateQueries({ queryKey: messagingKeys.blocks });
      refreshConversation();
      toast.success(`You blocked ${other.name}`);
    } catch (error) {
      toast.error('Could not block this member', errorMessage(error));
    }
  };

  const unblock = async () => {
    if (!other) return;
    try {
      await api.delete(`/messaging/blocks/${other.id}`);
      void queryClient.invalidateQueries({ queryKey: messagingKeys.blocks });
      refreshConversation();
      toast.success(`You unblocked ${other.name}`);
    } catch (error) {
      toast.error('Could not unblock this member', errorMessage(error));
    }
  };

  const deleteMessage = async (message: Message) => {
    try {
      await api.delete(`/messaging/messages/${message.id}`);
      markMessageDeleted(queryClient, conversationId, message.id);
      refreshLists();
    } catch (error) {
      toast.error('Could not delete the message', errorMessage(error));
    }
  };

  // --- states --------------------------------------------------------------------------------------------------
  if (conversationQuery.isPending) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <ThreadSkeleton />
      </div>
    );
  }
  if (conversationQuery.isError || !conversation) {
    if (isApiError(conversationQuery.error, 'not_found')) {
      return (
        <div className="grid flex-1 place-items-center">
          <EmptyState
            icon={MessageCircleOff}
            headingLevel={1}
            title="This conversation is not available"
            description="It may have been removed, or you are no longer part of it."
            action={{ label: 'Back to messages', to: '/messages' }}
          />
        </div>
      );
    }
    return (
      <div className="grid flex-1 place-items-center">
        <ErrorState error={conversationQuery.error} onRetry={() => void conversationQuery.refetch()} />
      </div>
    );
  }

  // "Seen" belongs under the member's own message, so it only shows while that message is the latest one.
  const newest = messages.at(-1);
  const seen = newest && newest.sender.id === me.id && !newest.deleted ? seenLabel(conversation, newest.id) : null;
  const subtitle =
    conversation.kind === 'direct'
      ? other
        ? `@${other.handle}`
        : 'No longer a member'
      : `${conversation.participants.length + 1} members: You${conversation.participants.map((participant) => `, ${participant.name}`).join('')}`;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex shrink-0 items-center gap-2 border-b border-line px-2 py-2 sm:px-4">
        <Link
          to="/messages"
          aria-label="Back to messages"
          className="touch-target grid size-10 shrink-0 place-items-center rounded-full text-muted hover:bg-fg/7 hover:text-fg lg:hidden"
        >
          <ArrowLeft className="size-5" aria-hidden="true" />
        </Link>
        <ConversationAvatar conversation={conversation} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-subheading text-fg">{conversation.title}</h1>
          <p className="truncate text-xs text-muted">{subtitle}</p>
        </div>
        {conversation.muted ? <BellOff className="size-4 shrink-0 text-faint" aria-label="Muted" /> : null}
        <DropdownMenu trigger={<IconButton icon={Ellipsis} label="Conversation options" />} align="end">
          {other ? (
            <DropdownMenuItem icon={UserRound} to={`/u/${other.handle}`}>
              View profile
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem icon={conversation.muted ? BellRing : BellOff} onSelect={() => void toggleMute()}>
            {conversation.muted ? 'Unmute conversation' : 'Mute conversation'}
          </DropdownMenuItem>
          {conversation.kind === 'group' ? (
            <>
              <DropdownMenuItem
                icon={Pencil}
                onSelect={() => {
                  setTitle(conversation.customTitle);
                  setTitleError(null);
                  setDialog({ kind: 'rename' });
                }}
              >
                Rename group
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem icon={LogOut} danger onSelect={() => setDialog({ kind: 'leave' })}>
                Leave group
              </DropdownMenuItem>
            </>
          ) : null}
          {other ? (
            <>
              <DropdownMenuSeparator />
              {conversation.blockedByMe ? (
                <DropdownMenuItem icon={Ban} onSelect={() => void unblock()}>
                  Unblock {other.name}
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem icon={Ban} danger onSelect={() => setDialog({ kind: 'block' })}>
                  Block {other.name}
                </DropdownMenuItem>
              )}
            </>
          ) : null}
        </DropdownMenu>
      </header>

      <div ref={scroller} onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4 sm:px-5" tabIndex={0} role="log" aria-label="Messages">
        {messagesQuery.isPending ? (
          <ThreadSkeleton />
        ) : messagesQuery.isError ? (
          <ErrorState size="sm" error={messagesQuery.error} onRetry={() => void messagesQuery.refetch()} />
        ) : (
          <>
            {messagesQuery.hasNextPage ? (
              <div className="flex justify-center pb-2">
                <Button variant="secondary" size="sm" onClick={loadOlder} loading={messagesQuery.isFetchingNextPage}>
                  {messagesQuery.isFetchingNextPage ? 'Loading' : 'Load older messages'}
                </Button>
              </div>
            ) : messages.length > 0 ? (
              <p className="pb-2 text-center text-xs text-faint">This is the start of the conversation.</p>
            ) : null}
            {messages.length === 0 ? (
              <EmptyState size="sm" headingLevel={2} title="No messages yet" description="Say hello to get things started." />
            ) : (
              <ol className="flex flex-col">
                {messages.map((message, index) => {
                  const previous = messages[index - 1];
                  const next = messages[index + 1];
                  const newDay = !previous || !isSameDay(previous.createdAt, message.createdAt);
                  const joinsPrevious =
                    !newDay &&
                    previous !== undefined &&
                    previous.sender.id === message.sender.id &&
                    Date.parse(message.createdAt) - Date.parse(previous.createdAt) < GROUP_WINDOW_MS;
                  const joinsNext =
                    next !== undefined &&
                    next.sender.id === message.sender.id &&
                    isSameDay(next.createdAt, message.createdAt) &&
                    Date.parse(next.createdAt) - Date.parse(message.createdAt) < GROUP_WINDOW_MS;
                  return (
                    <Fragment key={message.id}>
                      {newDay ? (
                        <li className="my-3">
                          <Divider label={dayLabel(message.createdAt)} />
                        </li>
                      ) : null}
                      <Bubble
                        message={message}
                        mine={message.sender.id === me.id}
                        groupStart={!joinsPrevious}
                        groupEnd={!joinsNext}
                        showSender={conversation.kind === 'group'}
                        onDelete={(target) => setDialog({ kind: 'delete', message: target })}
                      />
                    </Fragment>
                  );
                })}
              </ol>
            )}
            {seen ? <p className="mt-1 pr-1 text-right text-[0.6875rem] font-medium text-faint">{seen}</p> : null}
          </>
        )}
      </div>

      <div className="shrink-0 border-t border-line bg-canvas px-3 pt-3 pb-[calc(var(--safe-bottom)+0.75rem)] sm:px-5">
        {conversation.canReply ? (
          <Composer draftKey={conversation.id} onSend={send} placeholder={other ? `Message ${other.name.split(/\s+/)[0]}` : 'Write a message'} />
        ) : conversation.blockedByMe && other ? (
          <Alert
            tone="neutral"
            title={`You blocked ${other.name}`}
            actions={
              <Button size="sm" variant="secondary" onClick={() => void unblock()}>
                Unblock
              </Button>
            }
          >
            Unblock them to send and receive messages here again.
          </Alert>
        ) : (
          <Alert tone="neutral" title="You cannot reply to this conversation">
            {conversation.replyBlockedReason === 'unavailable' ? 'This member is no longer available.' : 'Messages between you and this member are turned off.'}
          </Alert>
        )}
      </div>

      <Dialog
        open={dialog?.kind === 'rename'}
        onClose={() => setDialog(null)}
        title="Rename group"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            <Button onClick={() => void rename()} loading={renaming}>
              Save
            </Button>
          </>
        }
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void rename();
          }}
        >
          <Field label="Group name" hint="Leave it empty to show the members' names." error={titleError}>
            <Input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={GROUP_TITLE_MAX_LENGTH} data-autofocus="" />
          </Field>
        </form>
      </Dialog>
      <ConfirmDialog
        open={dialog?.kind === 'leave'}
        onClose={() => setDialog(null)}
        title="Leave this group?"
        description="You will stop receiving its messages and it will disappear from your inbox."
        confirmLabel="Leave group"
        tone="danger"
        onConfirm={leave}
      />
      <ConfirmDialog
        open={dialog?.kind === 'block'}
        onClose={() => setDialog(null)}
        title={other ? `Block ${other.name}?` : 'Block this member?'}
        description="Neither of you will be able to message the other, and you will stop getting notifications about them. They are not told."
        confirmLabel="Block"
        tone="danger"
        onConfirm={block}
      />
      <ConfirmDialog
        open={dialog?.kind === 'delete'}
        onClose={() => setDialog(null)}
        title="Delete this message?"
        description="It is removed for everyone in the conversation. This cannot be undone."
        confirmLabel="Delete"
        tone="danger"
        onConfirm={() => (dialog?.kind === 'delete' ? deleteMessage(dialog.message) : undefined)}
      />
    </div>
  );
}
