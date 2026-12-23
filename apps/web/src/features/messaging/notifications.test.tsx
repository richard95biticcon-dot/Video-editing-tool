import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { BRAND } from '@guild/shared';
import type { Notification } from '@guild/shared/messaging';
import { RequireAuth } from '@/lib/auth.tsx';
import { realtime } from '@/lib/realtime.ts';
import { storage } from '@/lib/storage.ts';
import { type MockRoute, fail, makeUser, mockApi, ok, renderApp, requestsTo } from '@/test/utils.tsx';
import { MessagesBadge, NotificationsBadge } from './components/badges.tsx';
import { makeMember, makeMessage, makeNotification, pageOf } from './fixtures.ts';
import NotificationBell from './NotificationBell.tsx';
import NotificationsPage from './pages/NotificationsPage.tsx';

const me = makeUser({ id: 'u_me' });

function setup(ui: React.ReactElement, routes: Record<string, MockRoute>, path = '/home') {
  const fetchMock = mockApi({
    'GET /api/auth/me': ok(me),
    'GET /api/messaging/unread': ok({ conversations: 0, notifications: 0 }),
    ...routes,
  });
  const view = renderApp(<RequireAuth>{ui}</RequireAuth>, {
    path,
    routes: [
      { path: '/community/post/:postId', element: <p>the post</p> },
      { path: '/messages/:conversationId', element: <p>the conversation</p> },
    ],
  });
  return { fetchMock, ...view };
}

describe('NotificationBell', () => {
  it('shows the unread count and follows the realtime stream', async () => {
    setup(<NotificationBell />, { 'GET /api/messaging/unread': ok({ conversations: 1, notifications: 3 }) });

    // Phones get a link to the page, large screens a button that opens the panel.
    expect(await screen.findByRole('link', { name: 'Notifications, 3 unread' })).toHaveAttribute('href', '/notifications');
    expect(screen.getByRole('button', { name: 'Notifications, 3 unread' })).toHaveAttribute('aria-expanded', 'false');

    act(() => realtime.dispatch({ type: 'notification.new', data: { notification: makeNotification(), unreadCount: 4 } }));
    expect(await screen.findByRole('button', { name: 'Notifications, 4 unread' })).toBeInTheDocument();

    act(() => realtime.dispatch({ type: 'notification.read', data: { unreadCount: 0 } }));
    expect(await screen.findByRole('button', { name: 'Notifications' })).toBeInTheDocument();
  });

  it('opens a panel with the latest notifications, marks one read on open and closes with Escape', async () => {
    const user = userEvent.setup();
    const { fetchMock, router } = setup(<NotificationBell />, {
      'GET /api/messaging/unread': ok({ conversations: 0, notifications: 2 }),
      'GET /api/messaging/notifications': ok(
        pageOf([
          makeNotification({ id: 'n1' }),
          makeNotification({ id: 'n2', type: 'announcement', title: 'New track: Pricing', body: 'Twelve lessons are live.', actor: null, actorCount: 0, link: null }),
        ]),
      ),
      'POST /api/messaging/notifications/n1/read': ok(makeNotification({ id: 'n1', read: true })),
    });

    const trigger = await screen.findByRole('button', { name: 'Notifications, 2 unread' });
    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    const panel = await screen.findByRole('region', { name: 'Latest notifications' });
    expect(await within(panel).findByText('New track: Pricing')).toBeInTheDocument();
    expect(within(panel).getByText('Twelve lessons are live.')).toBeInTheDocument();
    expect(within(panel).getByRole('link', { name: 'See all notifications' })).toHaveAttribute('href', '/notifications');
    expect(requestsTo(fetchMock, 'GET /api/messaging/notifications')[0]?.url.searchParams.get('limit')).toBe('6');

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('region', { name: 'Latest notifications' })).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();

    await user.click(trigger);
    await user.click(await screen.findByRole('link', { name: /Grace Hopper commented on your post/ }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/community/post/p1'));
    expect(requestsTo(fetchMock, 'POST /api/messaging/notifications/n1/read')).toHaveLength(1);
  });

  it('marks everything read from the panel', async () => {
    const user = userEvent.setup();
    const { fetchMock } = setup(<NotificationBell />, {
      'GET /api/messaging/unread': ok({ conversations: 0, notifications: 2 }),
      'GET /api/messaging/notifications': ok(pageOf([makeNotification({ id: 'n1' }), makeNotification({ id: 'n2' })])),
      'POST /api/messaging/notifications/read-all': ok({ updated: 2, unreadCount: 0 }),
    });
    await user.click(await screen.findByRole('button', { name: 'Notifications, 2 unread' }));
    const panel = await screen.findByRole('region', { name: 'Latest notifications' });
    await within(panel).findAllByText('Unread');
    await user.click(within(panel).getByRole('button', { name: 'Mark all read' }));

    await waitFor(() => expect(requestsTo(fetchMock, 'POST /api/messaging/notifications/read-all')).toHaveLength(1));
    expect(await screen.findByRole('button', { name: 'Notifications' })).toBeInTheDocument();
    expect(within(panel).queryByText('Unread')).not.toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: 'Mark all read' })).toBeDisabled();
  });

  it('announces a new message with a toast that opens the conversation', async () => {
    const user = userEvent.setup();
    const { router } = setup(<NotificationBell />, {});
    await screen.findByRole('button', { name: 'Notifications' });

    act(() => {
      realtime.dispatch({ type: 'message.new', data: { conversationId: 'c1', message: makeMessage({ body: 'Are you joining on Thursday?' }) } });
      // The member's own message, echoed to their other tabs, is not news.
      realtime.dispatch({ type: 'message.new', data: { conversationId: 'c1', message: makeMessage({ id: 'm2', sender: makeMember({ id: me.id, name: 'Me' }) }) } });
    });
    expect(await screen.findByText('New message from Grace Hopper')).toBeInTheDocument();
    expect(screen.getByText('Are you joining on Thursday?')).toBeInTheDocument();
    expect(screen.queryByText('New message from Me')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Open' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/messages/c1'));
  });

  it('stays a plain bell when the count cannot be loaded', async () => {
    setup(<NotificationBell />, { 'GET /api/messaging/unread': fail(400, 'bad_request', 'Not available') });
    expect(await screen.findByRole('link', { name: 'Notifications' })).toBeInTheDocument();
  });
});

describe('navigation badges', () => {
  it('show the unread counts and nothing at zero', async () => {
    setup(
      <>
        <MessagesBadge />
        <NotificationsBadge />
      </>,
      { 'GET /api/messaging/unread': ok({ conversations: 2, notifications: 0 }) },
    );
    expect(await screen.findByLabelText('2 unread conversations')).toHaveTextContent('2');
    expect(screen.queryByLabelText(/unread notification/)).not.toBeInTheDocument();
  });
});

describe('NotificationsPage', () => {
  const items: Notification[] = [
    makeNotification({ id: 'n3', type: 'follow', title: 'Joan Clarke started following you', link: '/u/joan', actor: makeMember({ id: 'u_joan', name: 'Joan Clarke', handle: 'joan' }) }),
    makeNotification({ id: 'n2', type: 'announcement', title: 'Maintenance tonight', body: 'Expect a short interruption.', link: 'https://status.example.com', actor: null, actorCount: 0 }),
    makeNotification({ id: 'n1', type: 'badge', title: 'You earned the First Lesson badge', link: '/achievements', actor: null, actorCount: 0, read: true }),
  ];

  it('lists notifications, filters unread ones and marks everything read', async () => {
    const user = userEvent.setup();
    const { fetchMock } = setup(
      <NotificationsPage />,
      {
        'GET /api/messaging/unread': ok({ conversations: 0, notifications: 2 }),
        'GET /api/messaging/notifications': ({ url }) => ok(pageOf(url.searchParams.get('filter') === 'unread' ? items.filter((item) => !item.read) : items)),
        'POST /api/messaging/notifications/read-all': ok({ updated: 2, unreadCount: 0 }),
      },
      '/notifications',
    );

    expect(await screen.findByRole('heading', { level: 1, name: 'Notifications' })).toBeInTheDocument();
    expect(await screen.findByText('You have 2 unread notifications.')).toBeInTheDocument();
    const rows = await screen.findAllByRole('listitem');
    expect(rows.map((row) => within(row).getByText(/following you|Maintenance|First Lesson/).textContent)).toEqual([
      'Joan Clarke started following you',
      'Maintenance tonight',
      'You earned the First Lesson badge',
    ]);
    // An in-app link goes through the router; an outside one opens in a new tab.
    expect(screen.getByRole('link', { name: /Joan Clarke started following you/ })).toHaveAttribute('href', '/u/joan');
    const outside = screen.getByRole('link', { name: /Maintenance tonight/ });
    expect(outside).toHaveAttribute('href', 'https://status.example.com');
    expect(outside).toHaveAttribute('target', '_blank');
    expect(screen.getAllByText('Unread')).toHaveLength(3); // two rows and the filter option

    await user.click(screen.getByRole('radio', { name: 'Unread' }));
    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(2));
    expect(requestsTo(fetchMock, 'GET /api/messaging/notifications').at(-1)?.url.searchParams.get('filter')).toBe('unread');

    await user.click(screen.getByRole('radio', { name: 'All' }));
    await user.click(screen.getByRole('button', { name: 'Mark all read' }));
    await waitFor(() => expect(requestsTo(fetchMock, 'POST /api/messaging/notifications/read-all')).toHaveLength(1));
    await waitFor(() => expect(screen.getAllByText('Unread')).toHaveLength(1));
    expect(screen.getByRole('button', { name: 'Mark all read' })).toBeDisabled();
  });

  it('shows an empty state, and an error state that can retry', async () => {
    const user = userEvent.setup();
    let calls = 0;
    setup(
      <NotificationsPage />,
      {
        'GET /api/messaging/notifications': () => {
          calls += 1;
          return calls === 1 ? fail(400, 'bad_request', 'Notifications are not available') : ok(pageOf<Notification>([]));
        },
      },
      '/notifications',
    );
    expect(await screen.findByText('Notifications are not available')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'No notifications yet' })).toBeInTheDocument();
  });

  it('loads more with the cursor and reloads when a notification arrives', async () => {
    const user = userEvent.setup();
    let latest = [makeNotification({ id: 'n2', title: 'Second' })];
    const { fetchMock } = setup(
      <NotificationsPage />,
      {
        'GET /api/messaging/notifications': ({ url }) =>
          url.searchParams.get('cursor') === 'next' ? ok(pageOf([makeNotification({ id: 'n1', title: 'First of all' })])) : ok(pageOf(latest, 'next')),
      },
      '/notifications',
    );
    await user.click(await screen.findByRole('button', { name: 'Load more' }));
    expect(await screen.findByText('First of all')).toBeInTheDocument();

    latest = [makeNotification({ id: 'n3', title: 'Third, just in' }), ...latest];
    act(() => realtime.dispatch({ type: 'notification.new', data: { notification: latest[0], unreadCount: 3 } }));
    expect(await screen.findByText('Third, just in')).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'GET /api/messaging/notifications').length).toBeGreaterThanOrEqual(3);
  });

  it('saves notification preferences as the switches change', async () => {
    const user = userEvent.setup();
    const { fetchMock } = setup(
      <NotificationsPage />,
      {
        'GET /api/messaging/notifications': ok(pageOf<Notification>([])),
        'GET /api/messaging/notifications/preferences': ok({ muted: ['follow'] }),
        'PUT /api/messaging/notifications/preferences': ({ body }) => ok(body),
      },
      '/notifications',
    );
    await user.click(await screen.findByRole('button', { name: 'Preferences' }));
    const dialog = await screen.findByRole('dialog', { name: 'Notification preferences' });

    const followers = await within(dialog).findByRole('switch', { name: /New followers/ });
    expect(followers).not.toBeChecked();
    expect(within(dialog).getByRole('switch', { name: /Comments/ })).toBeChecked();
    // Notices everyone must receive cannot be turned off.
    expect(within(dialog).getByRole('switch', { name: /Announcements/ })).toBeDisabled();
    expect(within(dialog).getByRole('switch', { name: /Announcements/ })).toBeChecked();

    await user.click(within(dialog).getByRole('switch', { name: /Reactions/ }));
    await waitFor(() => expect(requestsTo(fetchMock, 'PUT /api/messaging/notifications/preferences')[0]?.body).toEqual({ muted: ['follow', 'reaction'] }));
    await user.click(followers);
    await waitFor(() => expect(requestsTo(fetchMock, 'PUT /api/messaging/notifications/preferences')[1]?.body).toEqual({ muted: ['reaction'] }));
    expect(followers).toBeChecked();
  });

  it('puts a switch back when saving fails', async () => {
    const user = userEvent.setup();
    setup(
      <NotificationsPage />,
      {
        'GET /api/messaging/notifications': ok(pageOf<Notification>([])),
        'GET /api/messaging/notifications/preferences': ok({ muted: [] }),
        'PUT /api/messaging/notifications/preferences': fail(400, 'bad_request', 'That did not work'),
      },
      '/notifications',
    );
    await user.click(await screen.findByRole('button', { name: 'Preferences' }));
    const mentions = await screen.findByRole('switch', { name: /Mentions/ });
    await user.click(mentions);
    expect(await screen.findByText('Your preference was not saved')).toBeInTheDocument();
    expect(mentions).toBeChecked();
  });
});

/** A stand-in for the browser's Notification API, which jsdom does not have. */
function stubNotificationApi(permission: NotificationPermission, { refuses = false, throws = false } = {}) {
  const shown: Array<{ title: string; options: NotificationOptions; onclick: (() => void) | null; close: () => void }> = [];
  class FakeNotification {
    static permission = permission;
    static requestPermission = vi.fn(async () => {
      FakeNotification.permission = refuses ? 'denied' : 'granted';
      return FakeNotification.permission;
    });
    onclick: (() => void) | null = null;
    close = vi.fn();
    constructor(
      public title: string,
      public options: NotificationOptions = {},
    ) {
      if (throws) throw new TypeError('Illegal constructor');
      shown.push(this);
    }
  }
  vi.stubGlobal('Notification', FakeNotification);
  return { shown, api: FakeNotification };
}

const inBackground = (hidden: boolean) => {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(hidden ? 'hidden' : 'visible');
  vi.spyOn(document, 'hasFocus').mockReturnValue(!hidden);
};

describe('system notifications', () => {
  const preferences = {
    'GET /api/messaging/notifications': ok(pageOf<Notification>([])),
    'GET /api/messaging/notifications/preferences': ok({ muted: [] }),
    'POST /api/messaging/notifications/n7/read': ok(makeNotification({ id: 'n7', read: true })),
  };
  const openPreferences = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(await screen.findByRole('button', { name: 'Preferences' }));
    return screen.findByRole('dialog', { name: 'Notification preferences' });
  };

  it('says plainly what is and is not sent, on the page and in the preferences', async () => {
    const user = userEvent.setup();
    setup(<NotificationsPage />, preferences, '/notifications');

    expect(await screen.findByText(new RegExp(`${BRAND.name} does not send email or push notifications, so nothing reaches you while the app is closed`))).toBeInTheDocument();
    expect(screen.getByText(/Read notifications are kept for\s+90 days, unread ones for 180/)).toBeInTheDocument();

    const dialog = await openPreferences(user);
    expect(within(dialog).getByText(new RegExp(`${BRAND.name} does not send email or push notifications. While the app is closed nothing reaches you`))).toBeInTheDocument();
    // jsdom has no Notification API, like the mobile shells: the switch says so instead of pretending.
    const device = within(dialog).getByRole('switch', { name: /System notifications/ });
    expect(device).toBeDisabled();
    expect(device).not.toBeChecked();
    expect(within(dialog).getByText('This browser or app cannot show system notifications.')).toBeInTheDocument();
  });

  it('is off until the member switches it on, asks the browser, and then announces what arrives in the background', async () => {
    const user = userEvent.setup();
    const { shown, api } = stubNotificationApi('default');
    const { fetchMock, router } = setup(
      <>
        <NotificationBell />
        <NotificationsPage />
      </>,
      preferences,
      '/notifications',
    );
    const incoming = makeNotification({ id: 'n7', title: 'Joan Clarke replied to your comment', body: '', link: '/community/post/p9' });

    // Not switched on: nothing is shown, even in the background.
    inBackground(true);
    act(() => realtime.dispatch({ type: 'notification.new', data: { notification: incoming, unreadCount: 1 } }));
    expect(shown).toHaveLength(0);
    expect(api.requestPermission).not.toHaveBeenCalled();

    inBackground(false);
    const dialog = await openPreferences(user);
    const device = within(dialog).getByRole('switch', { name: /System notifications/ });
    expect(device).toBeEnabled();
    await user.click(device);
    await waitFor(() => expect(device).toBeChecked());
    expect(api.requestPermission).toHaveBeenCalledTimes(1);
    expect(shown.map((item) => item.title)).toEqual([`${BRAND.name} notifications are on`]);
    expect(storage.get('messaging.systemNotifications', false)).toBe(true);
    await user.click(within(dialog).getByRole('button', { name: 'Done' }));

    // In front of the member the app itself shows what arrived.
    act(() => realtime.dispatch({ type: 'notification.new', data: { notification: incoming, unreadCount: 1 } }));
    expect(shown).toHaveLength(1);

    inBackground(true);
    act(() => {
      realtime.dispatch({ type: 'notification.new', data: { notification: incoming, unreadCount: 1 } });
      realtime.dispatch({ type: 'message.new', data: { conversationId: 'c1', message: makeMessage({ body: 'Are you joining on Thursday?' }) } });
    });
    expect(shown.slice(1).map((item) => [item.title, item.options.body, item.options.tag])).toEqual([
      ['Joan Clarke replied to your comment', undefined, 'guild.notification.n7'],
      ['New message from Grace Hopper', 'Are you joining on Thursday?', 'guild.conversation.c1'],
    ]);
    // The system notification stands in for the toast.
    expect(screen.queryByText('New message from Grace Hopper')).not.toBeInTheDocument();

    // Clicking it brings the app to the front, opens what it is about and marks it read.
    const focus = vi.spyOn(window, 'focus').mockImplementation(() => undefined);
    act(() => shown[1]?.onclick?.());
    expect(focus).toHaveBeenCalled();
    await waitFor(() => expect(router.state.location.pathname).toBe('/community/post/p9'));
    expect(shown[1]?.close).toHaveBeenCalled();
    await waitFor(() => expect(requestsTo(fetchMock, 'POST /api/messaging/notifications/n7/read')).toHaveLength(1));
  });

  it('can be switched off again', async () => {
    const user = userEvent.setup();
    const { shown } = stubNotificationApi('granted');
    storage.set('messaging.systemNotifications', true);
    setup(
      <>
        <NotificationBell />
        <NotificationsPage />
      </>,
      preferences,
      '/notifications',
    );
    const dialog = await openPreferences(user);
    const device = within(dialog).getByRole('switch', { name: /System notifications/ });
    expect(device).toBeChecked();
    await user.click(device);
    expect(device).not.toBeChecked();

    inBackground(true);
    act(() => realtime.dispatch({ type: 'notification.new', data: { notification: makeNotification({ id: 'n8' }), unreadCount: 1 } }));
    expect(shown).toHaveLength(0);
  });

  it('stays off and explains why when the browser blocks notifications', async () => {
    const user = userEvent.setup();
    const { shown } = stubNotificationApi('default', { refuses: true });
    setup(<NotificationsPage />, preferences, '/notifications');
    const dialog = await openPreferences(user);
    const device = within(dialog).getByRole('switch', { name: /System notifications/ });

    await user.click(device);
    expect(await screen.findByText('Notifications are blocked')).toBeInTheDocument();
    expect(device).not.toBeChecked();
    expect(device).toBeDisabled();
    expect(within(dialog).getByText(/Notifications from this site are blocked in your browser settings/)).toBeInTheDocument();
    expect(shown).toHaveLength(0);
    expect(storage.get('messaging.systemNotifications', false)).toBe(false);
  });

  it('stays off in a browser that has the API but cannot show a notification from a page', async () => {
    const user = userEvent.setup();
    stubNotificationApi('granted', { throws: true });
    setup(<NotificationsPage />, preferences, '/notifications');
    const dialog = await openPreferences(user);
    const device = within(dialog).getByRole('switch', { name: /System notifications/ });

    await user.click(device);
    expect(await screen.findByText('This device cannot show them')).toBeInTheDocument();
    expect(device).not.toBeChecked();
    expect(device).toBeDisabled();
    expect(storage.get('messaging.systemNotifications', false)).toBe(false);
  });
});
