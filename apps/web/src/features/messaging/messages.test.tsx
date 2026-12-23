import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { Me } from '@guild/shared';
import type { Conversation, Message } from '@guild/shared/messaging';
import { RequireAuth } from '@/lib/auth.tsx';
import { realtime } from '@/lib/realtime.ts';
import { type MockRoute, fail, makeUser, mockApi, ok, renderApp, requestsTo } from '@/test/utils.tsx';
import { makeConversation, makeMember, makeMessage, pageOf } from './fixtures.ts';
import ConversationPage from './pages/ConversationPage.tsx';
import MessagesPage from './pages/MessagesPage.tsx';

const me = makeUser({ id: 'u_me', handle: 'ada', name: 'Ada Lovelace', tier: 'pro' });
const grace = makeMember();
const mine = (overrides: Partial<Message> = {}): Message =>
  makeMessage({ sender: makeMember({ id: me.id, handle: me.handle, name: me.name }), ...overrides });

function setup(routes: Record<string, MockRoute>, { path = '/messages', user = me }: { path?: string; user?: Me } = {}) {
  const fetchMock = mockApi({
    'GET /api/auth/me': ok(user),
    'GET /api/messaging/conversations': ok(pageOf<Conversation>([])),
    'GET /api/messaging/members': ok([]),
    ...routes,
  });
  const view = renderApp(
    <RequireAuth>
      <MessagesPage />
    </RequireAuth>,
    {
      path,
      route: '/messages',
      routes: [
        {
          path: '/messages/:conversationId',
          element: (
            <RequireAuth>
              <ConversationPage />
            </RequireAuth>
          ),
        },
        { path: '/u/:handle', element: <p>profile page</p> },
      ],
    },
  );
  return { fetchMock, ...view };
}

describe('the inbox', () => {
  it('lists conversations with previews, unread counts and a link to each thread', async () => {
    setup({
      'GET /api/messaging/conversations': ok(
        pageOf([
          makeConversation({ id: 'c1', unreadCount: 2, lastMessage: makeMessage({ body: 'Are you joining on Thursday?' }) }),
          makeConversation({
            id: 'c2',
            kind: 'group',
            title: 'Offers study group',
            muted: true,
            participants: [
              { ...grace, lastReadMessageId: null },
              { ...makeMember({ id: 'u_joan', name: 'Joan Clarke', handle: 'joan' }), lastReadMessageId: null },
            ],
            lastMessage: mine({ id: 'm9', conversationId: 'c2', body: 'See you all there' }),
          }),
        ]),
      ),
    });

    expect(await screen.findByRole('heading', { level: 1, name: 'Messages' })).toBeInTheDocument();
    const list = await screen.findByRole('navigation', { name: 'Conversations' });
    const links = within(list).getAllByRole('link');
    expect(links).toHaveLength(2);
    expect(links[0]).toHaveAttribute('href', '/messages/c1');
    expect(links[0]).toHaveTextContent('Grace Hopper');
    expect(links[0]).toHaveTextContent('Are you joining on Thursday?');
    expect(within(links[0] as HTMLElement).getByLabelText('2 unread messages')).toBeInTheDocument();
    expect(links[1]).toHaveTextContent('Offers study group');
    expect(links[1]).toHaveTextContent('You: See you all there');
    expect(within(links[1] as HTMLElement).getByLabelText('Muted')).toBeInTheDocument();
  });

  it('shows an empty state that opens the new-message dialog, and an error state that can retry', async () => {
    const user = userEvent.setup();
    setup({});
    expect(await screen.findByRole('heading', { name: 'No conversations yet' })).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'New message' })[0] as HTMLElement);
    expect(await screen.findByRole('dialog', { name: 'New message' })).toBeInTheDocument();
  });

  it('reports a failed load and retries', async () => {
    const user = userEvent.setup();
    let calls = 0;
    setup({
      'GET /api/messaging/conversations': () => {
        calls += 1;
        return calls === 1 ? fail(400, 'bad_request', 'The inbox is not available') : ok(pageOf([makeConversation()]));
      },
    });
    expect(await screen.findByText('The inbox is not available')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('link', { name: /Grace Hopper/ })).toBeInTheDocument();
  });

  it('reloads when a realtime message arrives', async () => {
    let conversations = [makeConversation({ lastMessage: makeMessage({ body: 'First' }) })];
    setup({ 'GET /api/messaging/conversations': () => ok(pageOf(conversations)) });
    expect(await screen.findByText('First')).toBeInTheDocument();

    conversations = [makeConversation({ unreadCount: 1, lastMessage: makeMessage({ id: 'm2', body: 'Second, just now' }) })];
    act(() => realtime.dispatch({ type: 'message.new', data: { conversationId: 'c1', message: conversations[0]?.lastMessage } }));
    expect(await screen.findByText('Second, just now')).toBeInTheDocument();
  });
});

describe('starting a conversation', () => {
  it('searches members, sends the first message and opens the new thread', async () => {
    const user = userEvent.setup();
    const created = makeConversation({ id: 'c_new', lastMessage: mine({ conversationId: 'c_new', body: 'Hi Grace' }) });
    const { fetchMock, router } = setup({
      'GET /api/messaging/members': ({ url }) => ok(url.searchParams.get('q') === 'gra' ? [{ member: grace, conversationId: null, blockedByMe: false }] : []),
      'POST /api/messaging/conversations': ok({ conversation: created, message: created.lastMessage, created: true }),
      'GET /api/messaging/conversations/c_new': ok(created),
      'GET /api/messaging/conversations/c_new/messages': ok(pageOf([created.lastMessage])),
    });

    await user.click((await screen.findAllByRole('button', { name: 'New message' }))[0] as HTMLElement);
    const dialog = await screen.findByRole('dialog', { name: 'New message' });

    // Sending without a recipient or a message explains what is missing.
    await user.click(within(dialog).getByRole('button', { name: 'Send' }));
    expect(await within(dialog).findByText('Choose who to message')).toBeInTheDocument();
    expect(within(dialog).getByText('Write a message first')).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'POST /api/messaging/conversations')).toHaveLength(0);

    await user.type(within(dialog).getByLabelText('To'), 'gra');
    await user.click(await within(dialog).findByRole('button', { name: /Grace Hopper/ }));
    expect(within(within(dialog).getByRole('list', { name: 'Recipients' })).getByText('Grace Hopper')).toBeInTheDocument();

    await user.type(within(dialog).getByLabelText('Message'), 'Hi Grace');
    await user.click(within(dialog).getByRole('button', { name: 'Send' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/messages/c_new'));
    expect(requestsTo(fetchMock, 'POST /api/messaging/conversations')[0]?.body).toEqual({ handles: ['grace'], body: 'Hi Grace' });
    expect(await screen.findByRole('heading', { level: 1, name: 'Grace Hopper' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('offers a group name once several members are chosen', async () => {
    const user = userEvent.setup();
    const joan = makeMember({ id: 'u_joan', name: 'Joan Clarke', handle: 'joan' });
    const group = makeConversation({ id: 'c_group', kind: 'group', title: 'Compiler club' });
    const { fetchMock } = setup({
      'GET /api/messaging/members': ok([
        { member: grace, conversationId: null, blockedByMe: false },
        { member: joan, conversationId: null, blockedByMe: false },
      ]),
      'POST /api/messaging/conversations': ok({ conversation: group, message: group.lastMessage, created: true }),
      'GET /api/messaging/conversations/c_group': ok(group),
      'GET /api/messaging/conversations/c_group/messages': ok(pageOf([])),
    });

    await user.click((await screen.findAllByRole('button', { name: 'New message' }))[0] as HTMLElement);
    const dialog = await screen.findByRole('dialog', { name: 'New message' });
    await user.click(await within(dialog).findByRole('button', { name: /Grace Hopper/ }));
    expect(within(dialog).queryByLabelText(/Group name/)).not.toBeInTheDocument();
    // With someone chosen the suggestions step aside; searching brings the list back.
    expect(within(dialog).queryByRole('button', { name: /Joan Clarke/ })).not.toBeInTheDocument();
    await user.type(within(dialog).getByLabelText('To'), 'joan');
    await user.click(await within(dialog).findByRole('button', { name: /Joan Clarke/ }));

    await user.type(within(dialog).getByLabelText(/Group name/), 'Compiler club');
    await user.type(within(dialog).getByLabelText('Message'), 'Welcome both');
    await user.click(within(dialog).getByRole('button', { name: 'Send' }));
    await waitFor(() =>
      expect(requestsTo(fetchMock, 'POST /api/messaging/conversations')[0]?.body).toEqual({ handles: ['grace', 'joan'], title: 'Compiler club', body: 'Welcome both' }),
    );
  });

  it('tells free members that starting a conversation needs Pro, but lets them continue an existing one', async () => {
    const user = userEvent.setup();
    const joan = makeMember({ id: 'u_joan', name: 'Joan Clarke', handle: 'joan' });
    setup(
      {
        'GET /api/messaging/members': ok([
          { member: grace, conversationId: null, blockedByMe: false },
          { member: joan, conversationId: 'c_joan', blockedByMe: false },
        ]),
      },
      { user: makeUser({ id: 'u_me', tier: 'free' }) },
    );

    await user.click((await screen.findAllByRole('button', { name: 'New message' }))[0] as HTMLElement);
    const dialog = await screen.findByRole('dialog', { name: 'New message' });
    await user.click(await within(dialog).findByRole('button', { name: /Grace Hopper/ }));
    expect(await within(dialog).findByText('Starting a conversation is part of Pro')).toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: 'See plans' })).toHaveAttribute('href', '/upgrade?plan=pro');
    expect(within(dialog).getByRole('button', { name: 'Send' })).toBeDisabled();

    await user.click(within(dialog).getByRole('button', { name: 'Remove Grace Hopper' }));
    await user.click(await within(dialog).findByRole('button', { name: /Joan Clarke/ }));
    expect(within(dialog).getByText(/You already have a conversation with this member/)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Send' })).toBeEnabled();
  });

  it('honours /messages?to=<handle>: an existing conversation opens, a new one starts in the dialog', async () => {
    const existing = makeConversation({ id: 'c7' });
    const first = setup(
      {
        'GET /api/messaging/members/grace': ok({ member: grace, conversationId: 'c7', blockedByMe: false }),
        'GET /api/messaging/conversations/c7': ok(existing),
        'GET /api/messaging/conversations/c7/messages': ok(pageOf([makeMessage({ conversationId: 'c7' })])),
      },
      { path: '/messages?to=Grace' },
    );
    await waitFor(() => expect(first.router.state.location.pathname).toBe('/messages/c7'));
    first.unmount();

    const second = setup({ 'GET /api/messaging/members/grace': ok({ member: grace, conversationId: null, blockedByMe: false }) }, { path: '/messages?to=grace' });
    const dialog = await screen.findByRole('dialog', { name: 'New message' });
    expect(within(within(dialog).getByRole('list', { name: 'Recipients' })).getByText('Grace Hopper')).toBeInTheDocument();
    await waitFor(() => expect(second.router.state.location.search).toBe(''));
    second.unmount();

    setup({}, { path: '/messages?to=nobody_here' });
    expect(await screen.findByText('We could not open that conversation')).toBeInTheDocument();
  });
});

describe('a conversation', () => {
  const thread = (overrides: Partial<Conversation> = {}) => makeConversation({ id: 'c1', ...overrides });
  const history = [
    mine({ id: 'm3', body: 'Thursday works for me' }),
    makeMessage({ id: 'm2', body: 'Are you joining on Thursday?', createdAt: '2026-03-04T10:00:30.000Z' }),
    makeMessage({ id: 'm1', body: 'Hello Ada', createdAt: '2026-03-03T09:00:00.000Z' }),
  ];

  it('shows the messages oldest first, marks them read and says when the reply was seen', async () => {
    const { fetchMock } = setup(
      {
        'GET /api/messaging/conversations/c1': ok(thread({ unreadCount: 2, lastMessage: history[0], participants: [{ ...grace, lastReadMessageId: 'm3' }] })),
        'GET /api/messaging/conversations/c1/messages': ok(pageOf(history)),
        'POST /api/messaging/conversations/c1/read': ok(thread({ unreadCount: 0, lastMessage: history[0], participants: [{ ...grace, lastReadMessageId: 'm3' }] })),
      },
      { path: '/messages/c1' },
    );

    expect(await screen.findByRole('heading', { level: 1, name: 'Grace Hopper' })).toBeInTheDocument();
    const log = screen.getByRole('log', { name: 'Messages' });
    await within(log).findByText('Hello Ada');
    const bodies = within(log)
      .getAllByRole('listitem')
      .map((item) => item.textContent ?? '');
    const order = ['Hello Ada', 'Are you joining on Thursday?', 'Thursday works for me'].map((text) => bodies.findIndex((body) => body.includes(text)));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(order.every((index) => index >= 0)).toBe(true);
    expect(within(log).getByText('Seen')).toBeInTheDocument();
    expect(within(log).getByText('This is the start of the conversation.')).toBeInTheDocument();
    await waitFor(() => expect(requestsTo(fetchMock, 'POST /api/messaging/conversations/c1/read')).toHaveLength(1));
    // On phones the header leads back to the inbox.
    expect(screen.getByRole('link', { name: 'Back to messages' })).toHaveAttribute('href', '/messages');
  });

  it('does not claim "Seen" once someone else has written after the member', async () => {
    const newer = makeMessage({ id: 'm4', body: 'Great, see you then', createdAt: '2026-03-04T10:05:00.000Z' });
    setup(
      {
        'GET /api/messaging/conversations/c1': ok(thread({ lastMessage: newer, lastReadMessageId: 'm4', participants: [{ ...grace, lastReadMessageId: 'm4' }] })),
        'GET /api/messaging/conversations/c1/messages': ok(pageOf([newer, ...history])),
      },
      { path: '/messages/c1' },
    );
    const log = await screen.findByRole('log', { name: 'Messages' });
    await within(log).findByText('Great, see you then');
    expect(within(log).queryByText('Seen')).not.toBeInTheDocument();
  });

  it('sends a message with Enter and adds it to the thread', async () => {
    const user = userEvent.setup();
    const { fetchMock } = setup(
      {
        'GET /api/messaging/conversations/c1': ok(thread()),
        'GET /api/messaging/conversations/c1/messages': ok(pageOf(history)),
        'POST /api/messaging/conversations/c1/messages': ({ body }) => ok(mine({ id: 'm4', body: (body as { body: string }).body, createdAt: new Date().toISOString() })),
      },
      { path: '/messages/c1' },
    );

    const box = await screen.findByLabelText('Message');
    await user.type(box, 'Line one{Shift>}{Enter}{/Shift}line two{Enter}');
    expect(await within(screen.getByRole('log')).findByText(/Line one\s+line two/)).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'POST /api/messaging/conversations/c1/messages')[0]?.body).toEqual({ body: 'Line one\nline two' });
    expect(box).toHaveValue('');
  });

  it('keeps the draft and explains when sending fails', async () => {
    const user = userEvent.setup();
    setup(
      {
        'GET /api/messaging/conversations/c1': ok(thread()),
        'GET /api/messaging/conversations/c1/messages': ok(pageOf(history)),
        'POST /api/messaging/conversations/c1/messages': fail(429, 'rate_limited', 'You are sending messages very quickly. Give it a moment.'),
      },
      { path: '/messages/c1' },
    );
    const box = await screen.findByLabelText('Message');
    await user.type(box, 'Too fast');
    await user.click(screen.getByRole('button', { name: 'Send message' }));
    expect(await screen.findByText('Your message was not sent')).toBeInTheDocument();
    expect(screen.getByText('You are sending messages very quickly. Give it a moment.')).toBeInTheDocument();
    expect(box).toHaveValue('Too fast');
  });

  it('adds messages that arrive over the realtime stream', async () => {
    setup(
      {
        'GET /api/messaging/conversations/c1': ok(thread()),
        'GET /api/messaging/conversations/c1/messages': ok(pageOf(history)),
      },
      { path: '/messages/c1' },
    );
    const log = await screen.findByRole('log');
    await within(log).findByText('Hello Ada');

    act(() => {
      realtime.dispatch({ type: 'message.new', data: { conversationId: 'c1', message: makeMessage({ id: 'm5', body: 'One more thing', createdAt: new Date().toISOString() }) } });
      // A message for another conversation does not belong in this thread.
      realtime.dispatch({ type: 'message.new', data: { conversationId: 'c2', message: makeMessage({ id: 'm6', conversationId: 'c2', body: 'Wrong thread' }) } });
    });
    expect(await within(log).findByText('One more thing')).toBeInTheDocument();
    expect(within(log).queryByText('Wrong thread')).not.toBeInTheDocument();

    act(() => realtime.dispatch({ type: 'message.deleted', data: { conversationId: 'c1', messageId: 'm5' } }));
    await waitFor(() => expect(within(log).queryByText('One more thing')).not.toBeInTheDocument());
    expect(within(log).getByText('Message deleted')).toBeInTheDocument();
  });

  it('loads older messages on demand', async () => {
    const user = userEvent.setup();
    const { fetchMock } = setup(
      {
        'GET /api/messaging/conversations/c1': ok(thread()),
        'GET /api/messaging/conversations/c1/messages': ({ url }) =>
          url.searchParams.get('cursor') === 'older'
            ? ok(pageOf([makeMessage({ id: 'm0', body: 'The very first message', createdAt: '2026-03-01T09:00:00.000Z' })]))
            : ok(pageOf(history, 'older')),
      },
      { path: '/messages/c1' },
    );
    await user.click(await screen.findByRole('button', { name: 'Load older messages' }));
    expect(await screen.findByText('The very first message')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Load older messages' })).not.toBeInTheDocument();
    expect(requestsTo(fetchMock, 'GET /api/messaging/conversations/c1/messages')).toHaveLength(2);
  });

  it('lets the member delete their own message after confirming', async () => {
    const user = userEvent.setup();
    const { fetchMock } = setup(
      {
        'GET /api/messaging/conversations/c1': ok(thread()),
        'GET /api/messaging/conversations/c1/messages': ok(pageOf(history)),
        'DELETE /api/messaging/messages/m3': ok({}),
      },
      { path: '/messages/c1' },
    );
    const log = await screen.findByRole('log');
    await within(log).findByText('Thursday works for me');
    // Only the member's own message can be deleted.
    expect(within(log).getAllByRole('button', { name: 'Delete message' })).toHaveLength(1);
    await user.click(within(log).getByRole('button', { name: 'Delete message' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Delete this message?' })).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(requestsTo(fetchMock, 'DELETE /api/messaging/messages/m3')).toHaveLength(1));
    expect(await within(log).findByText('Message deleted')).toBeInTheDocument();
  });

  it('blocks a member from the conversation menu and replaces the composer', async () => {
    const user = userEvent.setup();
    let blocked = false;
    const { fetchMock } = setup(
      {
        'GET /api/messaging/conversations/c1': () =>
          ok(blocked ? thread({ canReply: false, replyBlockedReason: 'blocked', blockedByMe: true }) : thread()),
        'GET /api/messaging/conversations/c1/messages': ok(pageOf(history)),
        'POST /api/messaging/blocks': () => {
          blocked = true;
          return ok({ member: grace, blockedAt: new Date().toISOString() });
        },
      },
      { path: '/messages/c1' },
    );
    await user.click(await screen.findByRole('button', { name: 'Conversation options' }));
    expect(screen.getByRole('menuitem', { name: 'View profile' })).toHaveAttribute('href', '/u/grace');
    await user.click(screen.getByRole('menuitem', { name: 'Block Grace Hopper' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Block Grace Hopper?' })).getByRole('button', { name: 'Block' }));

    await waitFor(() => expect(requestsTo(fetchMock, 'POST /api/messaging/blocks')[0]?.body).toEqual({ handle: 'grace' }));
    // The composer gives way to a notice with a way back.
    expect(await screen.findByRole('button', { name: 'Unblock' })).toBeInTheDocument();
    expect(screen.getByText('Unblock them to send and receive messages here again.')).toBeInTheDocument();
    expect(screen.queryByLabelText('Message')).not.toBeInTheDocument();
  });

  it('explains a conversation that is gone', async () => {
    setup({ 'GET /api/messaging/conversations/c404': fail(404, 'not_found', 'Conversation not found') }, { path: '/messages/c404' });
    expect(await screen.findByRole('heading', { level: 1, name: 'This conversation is not available' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to messages' })).toHaveAttribute('href', '/messages');
  });
});
