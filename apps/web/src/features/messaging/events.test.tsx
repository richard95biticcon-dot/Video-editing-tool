import type { ReactElement } from 'react';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { Me } from '@guild/shared';
import type { CommunityEvent } from '@guild/shared/messaging';
import { RequireAuth } from '@/lib/auth.tsx';
import { type MockRoute, fail, makeUser, mockApi, ok, renderApp, requestsTo } from '@/test/utils.tsx';
import { makeEvent, makeMember, pageOf } from './fixtures.ts';
import { reminderNote, toLocalInputValue } from './format.tsx';
import EventEditorPage from './pages/EventEditorPage.tsx';
import EventPage from './pages/EventPage.tsx';
import EventsPage from './pages/EventsPage.tsx';
import UpcomingEvents from './widgets/UpcomingEvents.tsx';

const member = makeUser({ id: 'u_test' });
const moderator = makeUser({ id: 'u_mod', handle: 'maya', name: 'Maya Okafor', role: 'moderator' });
const HOUR = 60 * 60_000;

interface SetupOptions {
  path: string;
  route?: string;
  user?: Me;
  /** where the editor lands after saving: a stand-in for the event page */
  eventPage?: boolean;
}

function setup(ui: ReactElement, routes: Record<string, MockRoute>, { path, route, user = member, eventPage = false }: SetupOptions) {
  const fetchMock = mockApi({ 'GET /api/auth/me': ok(user), ...routes });
  const view = renderApp(<RequireAuth>{ui}</RequireAuth>, {
    path,
    route,
    routes: eventPage ? [{ path: '/events/:eventId', element: <p>the event page</p> }] : [],
  });
  return { fetchMock, ...view };
}

describe('EventsPage', () => {
  it('lists upcoming events and switches to past ones', async () => {
    const user = userEvent.setup();
    const { fetchMock } = setup(
      <EventsPage />,
      {
        'GET /api/messaging/events': ({ url }) =>
          url.searchParams.get('when') === 'past'
            ? ok(pageOf([makeEvent({ id: 'e9', title: 'Positioning workshop', startsAt: new Date(Date.now() - 50 * HOUR).toISOString(), endsAt: new Date(Date.now() - 49 * HOUR).toISOString(), attending: true })]))
            : ok(
                pageOf([
                  makeEvent({ id: 'e1', attending: true }),
                  makeEvent({ id: 'e2', title: 'Pricing roundtable', minTier: 'elite', canAttend: false, joinUrl: null, capacity: 12, spotsLeft: 3 }),
                  makeEvent({ id: 'e3', title: 'Called off', status: 'cancelled', attendeeCount: 0, attendeesPreview: [] }),
                ]),
              ),
      },
      { path: '/events' },
    );

    expect(await screen.findByRole('heading', { level: 1, name: 'Events' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'New event' })).not.toBeInTheDocument();
    const teardown = await screen.findByRole('link', { name: /Live offer teardown/ });
    expect(teardown).toHaveAttribute('href', '/events/e1');
    expect(within(teardown).getByText('You are going')).toBeInTheDocument();
    expect(within(teardown).getByText('Hosted by Maya Okafor')).toBeInTheDocument();
    expect(within(teardown).getByText('2 going')).toBeInTheDocument();
    const roundtable = screen.getByRole('link', { name: /Pricing roundtable/ });
    expect(within(roundtable).getByText('Elite only')).toBeInTheDocument();
    expect(within(roundtable).getByText('3 spots left')).toBeInTheDocument();
    expect(within(screen.getByRole('link', { name: /Called off/ })).getByText('Cancelled')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Past' }));
    const past = await screen.findByRole('link', { name: /Positioning workshop/ });
    expect(within(past).getByText('Ended')).toBeInTheDocument();
    expect(within(past).getByText('You went')).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'GET /api/messaging/events').map((request) => request.url.searchParams.get('when'))).toEqual(['upcoming', 'past']);
  });

  it('shows empty and error states, and gives moderators the way to schedule an event', async () => {
    const first = setup(<EventsPage />, { 'GET /api/messaging/events': ok(pageOf<CommunityEvent>([])) }, { path: '/events', user: moderator });
    expect(await screen.findByRole('heading', { name: 'Nothing scheduled yet' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'New event' })).toHaveAttribute('href', '/events/new');
    expect(screen.getByRole('link', { name: 'Schedule an event' })).toHaveAttribute('href', '/events/new');
    first.unmount();

    setup(<EventsPage />, { 'GET /api/messaging/events': fail(400, 'bad_request', 'Events are not available') }, { path: '/events?when=past' });
    expect(await screen.findByText('Events are not available')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Past' })).toHaveAttribute('aria-selected', 'true');
  });
});

describe('EventPage', () => {
  const route = '/events/:eventId';

  it('shows the details, the join link and the calendar file, and saves a spot', async () => {
    const user = userEvent.setup();
    const event = makeEvent();
    const { fetchMock } = setup(
      <EventPage />,
      {
        'GET /api/messaging/events/e1': ok(event),
        'GET /api/messaging/events/e1/attendees': ok(pageOf([makeMember(), makeMember({ id: 'u_joan', handle: 'joan', name: 'Joan Clarke', headline: '' })])),
        'POST /api/messaging/events/e1/rsvp': ok({ ...event, attending: true, attendeeCount: 3 }),
        'DELETE /api/messaging/events/e1/rsvp': ok({ ...event, attending: false, attendeeCount: 2 }),
      },
      { path: '/events/e1', route },
    );

    expect(await screen.findByRole('heading', { level: 1, name: 'Live offer teardown' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'All events' })).toHaveAttribute('href', '/events');
    expect(screen.getByRole('link', { name: 'Maya Okafor' })).toHaveAttribute('href', '/u/maya');
    expect(screen.getByText('Every member')).toBeInTheDocument();
    expect(screen.getByText('No limit')).toBeInTheDocument();
    // The description is Markdown.
    expect((await screen.findByText('offer')).tagName).toBe('STRONG');

    const join = screen.getByRole('link', { name: /Open the join link/ });
    expect(join).toHaveAttribute('href', 'https://meet.example.com/teardown');
    expect(join).toHaveAttribute('target', '_blank');
    const calendar = screen.getByRole('link', { name: 'Add to calendar' });
    expect(calendar).toHaveAttribute('href', '/api/messaging/events/e1/calendar.ics?member=u_test&sig=abc');
    expect(calendar).toHaveAttribute('download');

    const attendees = screen.getByRole('region', { name: 'Attendees' });
    expect(await within(attendees).findByRole('link', { name: /Joan Clarke/ })).toHaveAttribute('href', '/u/joan');
    // Members and visitors do not see the editor's actions.
    expect(screen.queryByRole('link', { name: 'Edit' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Save my spot' }));
    expect(await screen.findByText('You are going', { selector: 'p' })).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'POST /api/messaging/events/e1/rsvp')).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: 'Release my spot' }));
    expect(await screen.findByRole('button', { name: 'Save my spot' })).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'DELETE /api/messaging/events/e1/rsvp')).toHaveLength(1);
  });

  it('keeps the join link away from members whose plan does not include the event', async () => {
    setup(
      <EventPage />,
      {
        'GET /api/messaging/events/e1': ok(makeEvent({ minTier: 'pro', canAttend: false, joinUrl: null, calendarPath: null })),
        'GET /api/messaging/events/e1/attendees': ok(pageOf([])),
      },
      { path: '/events/e1', route },
    );
    expect(await screen.findByText('This event is part of Pro')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See plans' })).toHaveAttribute('href', '/upgrade?plan=pro');
    expect(screen.queryByRole('button', { name: 'Save my spot' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Join link' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Add to calendar' })).not.toBeInTheDocument();
    expect(document.body.textContent).not.toContain('meet.example.com');
  });

  it('explains a limited event: the link is for members with a spot, and a full event cannot be joined', async () => {
    const first = setup(
      <EventPage />,
      {
        'GET /api/messaging/events/e1': ok(makeEvent({ capacity: 10, spotsLeft: 4, joinUrl: null, hasJoinUrl: true })),
        'GET /api/messaging/events/e1/attendees': ok(pageOf([])),
      },
      { path: '/events/e1', route },
    );
    expect(await screen.findByText(/the link is shown to members with a spot/)).toBeInTheDocument();
    expect(screen.getByText('10 in total, 4 spots left')).toBeInTheDocument();
    first.unmount();

    setup(
      <EventPage />,
      {
        'GET /api/messaging/events/e1': ok(makeEvent({ capacity: 2, spotsLeft: 0, joinUrl: null })),
        'GET /api/messaging/events/e1/attendees': ok(pageOf([])),
      },
      { path: '/events/e1', route },
    );
    expect(await screen.findByRole('button', { name: 'This event is full' })).toBeDisabled();
  });

  it('reports a failed RSVP', async () => {
    const user = userEvent.setup();
    setup(
      <EventPage />,
      {
        'GET /api/messaging/events/e1': ok(makeEvent()),
        'GET /api/messaging/events/e1/attendees': ok(pageOf([])),
        'POST /api/messaging/events/e1/rsvp': fail(409, 'conflict', 'This event is full.'),
      },
      { path: '/events/e1', route },
    );
    await user.click(await screen.findByRole('button', { name: 'Save my spot' }));
    expect(await screen.findByText('Could not save your spot')).toBeInTheDocument();
    expect(screen.getByText('This event is full.')).toBeInTheDocument();
  });

  it('lets a moderator edit and cancel the event', async () => {
    const user = userEvent.setup();
    const event = makeEvent({ canManage: true, attending: true });
    const { fetchMock } = setup(
      <EventPage />,
      {
        'GET /api/messaging/events/e1': ok(event),
        'GET /api/messaging/events/e1/attendees': ok(pageOf([makeMember()])),
        'POST /api/messaging/events/e1/cancel': ok({ ...event, status: 'cancelled', attending: false, attendeeCount: 0, joinUrl: null, calendarPath: null, attendeesPreview: [] }),
      },
      { path: '/events/e1', route, user: moderator },
    );
    expect(await screen.findByRole('link', { name: 'Edit' })).toHaveAttribute('href', '/events/e1/edit');
    await user.click(screen.getByRole('button', { name: 'Cancel event' }));
    const dialog = await screen.findByRole('dialog', { name: 'Cancel this event?' });
    // The notice lives in the app: the dialog does not promise an email that is never sent.
    expect(within(dialog).getByText(/2 members with a spot will get a notice in the app, which they see the next time they open it. No email is sent/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Cancel event' }));

    await waitFor(() => expect(requestsTo(fetchMock, 'POST /api/messaging/events/e1/cancel')).toHaveLength(1));
    expect(await screen.findByText('This event was cancelled')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Release my spot' })).not.toBeInTheDocument();
  });

  it('tells a member with a spot where the reminder will appear, and never promises an email', async () => {
    const soon = new Date(Date.now() + 5 * HOUR).toISOString();
    const routes = {
      'GET /api/messaging/events/e1': ok(makeEvent({ attending: true, startsAt: soon, endsAt: new Date(Date.parse(soon) + HOUR).toISOString() })),
      'GET /api/messaging/events/e1/attendees': ok(pageOf([makeMember()])),
    };
    const first = setup(<EventPage />, { ...routes, 'GET /api/messaging/notifications/preferences': ok({ muted: [] }) }, { path: '/events/e1', route });
    expect(await screen.findByText(/A reminder appears in your notifications in the app about an hour before the start. No email is sent/)).toBeInTheDocument();
    expect(screen.queryByText(/We will remind you/)).not.toBeInTheDocument();
    first.unmount();

    // A member who switched event reminders off is not promised one.
    setup(<EventPage />, { ...routes, 'GET /api/messaging/notifications/preferences': ok({ muted: ['event'] }) }, { path: '/events/e1', route });
    expect(await screen.findByText(/Event reminders are switched off in your notification preferences/)).toBeInTheDocument();
  });

  it('words the reminder by how far away the start is', () => {
    const now = Date.parse('2026-03-01T10:00:00.000Z');
    const startsIn = (ms: number) => ({ startsAt: new Date(now + ms).toISOString() });
    expect(reminderNote(startsIn(72 * HOUR), false, now)).toMatch(/the day before and about an hour before the start/);
    expect(reminderNote(startsIn(5 * HOUR), false, now)).toMatch(/in the app about an hour before the start/);
    expect(reminderNote(startsIn(HOUR / 2), false, now)).toBe('It starts within the hour, so there is no reminder left to come.');
    expect(reminderNote(startsIn(72 * HOUR), true, now)).toMatch(/switched off/);
  });

  it('says so when the event does not exist', async () => {
    setup(<EventPage />, { 'GET /api/messaging/events/nope': fail(404, 'not_found', 'Event not found') }, { path: '/events/nope', route });
    expect(await screen.findByRole('heading', { level: 1, name: 'We could not find that event' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See all events' })).toHaveAttribute('href', '/events');
  });
});

describe('EventEditorPage', () => {
  it('is closed to members', async () => {
    setup(<EventEditorPage />, {}, { path: '/events/new' });
    expect(await screen.findByRole('heading', { level: 1, name: 'This area is for the team' })).toBeInTheDocument();
    expect(screen.queryByLabelText(/Title/)).not.toBeInTheDocument();
  });

  it('validates the form, then publishes the event and opens it', async () => {
    const user = userEvent.setup();
    const { fetchMock, router } = setup(
      <EventEditorPage />,
      { 'POST /api/messaging/events': ({ body }) => ok(makeEvent({ id: 'e_new', ...(body as Partial<CommunityEvent>) })) },
      { path: '/events/new', route: '/events/new', user: moderator, eventPage: true },
    );

    expect(await screen.findByRole('heading', { level: 1, name: 'New event' })).toBeInTheDocument();
    // The host defaults to whoever is creating the event.
    expect(screen.getByLabelText('Host')).toHaveValue('maya');

    await user.type(screen.getByLabelText(/Join link/), 'meet.example.com');
    await user.type(screen.getByLabelText(/Seats/), '0');
    await user.click(screen.getByRole('button', { name: 'Publish event' }));
    expect(await screen.findByText('Give the event a title of at least 3 characters')).toBeInTheDocument();
    expect(screen.getByText('Use a link that starts with https://')).toBeInTheDocument();
    expect(screen.getByText('Enter a whole number, or leave it empty for no limit')).toBeInTheDocument();
    expect(screen.getByLabelText(/Title/)).toHaveFocus();
    expect(requestsTo(fetchMock, 'POST /api/messaging/events')).toHaveLength(0);

    await user.type(screen.getByLabelText(/Title/), 'Welcome sequence clinic');
    await user.type(screen.getByLabelText(/Description/), 'Bring your first five emails.');
    await user.clear(screen.getByLabelText(/Join link/));
    await user.type(screen.getByLabelText(/Join link/), 'https://meet.example.com/clinic');
    await user.clear(screen.getByLabelText(/Seats/));
    await user.type(screen.getByLabelText(/Seats/), '25');
    await user.selectOptions(screen.getByLabelText('Open to'), 'pro');
    await user.click(screen.getByRole('button', { name: 'Publish event' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/events/e_new'));
    const sent = requestsTo(fetchMock, 'POST /api/messaging/events')[0]?.body as Record<string, unknown>;
    expect(sent).toMatchObject({
      title: 'Welcome sequence clinic',
      description: 'Bring your first five emails.',
      joinUrl: 'https://meet.example.com/clinic',
      hostHandle: 'maya',
      minTier: 'pro',
      capacity: 25,
    });
    // One hour long by default, sent as UTC timestamps.
    expect(Date.parse(sent.endsAt as string) - Date.parse(sent.startsAt as string)).toBe(HOUR);
    expect(sent.startsAt).toMatch(/Z$/);
  });

  it('shows the server\'s field errors next to the fields', async () => {
    const user = userEvent.setup();
    setup(
      <EventEditorPage />,
      {
        'POST /api/messaging/events': fail(400, 'bad_request', 'hostHandle: @nobody is not a member', [
          { path: ['hostHandle'], message: '@nobody is not a member', code: 'custom' },
        ]),
      },
      { path: '/events/new', user: moderator },
    );
    await user.type(await screen.findByLabelText(/Title/), 'Welcome sequence clinic');
    await user.clear(screen.getByLabelText('Host'));
    await user.type(screen.getByLabelText('Host'), 'nobody');
    await user.click(screen.getByRole('button', { name: 'Publish event' }));
    expect(await screen.findByText('@nobody is not a member')).toBeInTheDocument();
    expect(screen.getByLabelText('Host')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('button', { name: 'Publish event' })).toBeEnabled();
  });

  it('loads an event for editing and saves the changes', async () => {
    const user = userEvent.setup();
    const event = makeEvent({ canManage: true, capacity: 20, spotsLeft: 18, minTier: 'pro' });
    const { fetchMock, router } = setup(
      <EventEditorPage />,
      {
        'GET /api/messaging/events/e1': ok(event),
        'PATCH /api/messaging/events/e1': ({ body }) => ok({ ...event, ...(body as Partial<CommunityEvent>) }),
      },
      { path: '/events/e1/edit', route: '/events/:eventId/edit', user: moderator, eventPage: true },
    );

    const title = await screen.findByLabelText(/Title/);
    expect(title).toHaveValue('Live offer teardown');
    expect(screen.getByLabelText(/Starts/)).toHaveValue(toLocalInputValue(event.startsAt));
    expect(screen.getByLabelText(/Seats/)).toHaveValue(20);
    expect(screen.getByLabelText('Open to')).toHaveValue('pro');
    expect(screen.getByLabelText(/Join link/)).toHaveValue('https://meet.example.com/teardown');

    // The preview renders the Markdown.
    await user.click(screen.getByRole('radio', { name: 'Preview' }));
    expect((await screen.findByText('offer')).tagName).toBe('STRONG');
    await user.click(screen.getByRole('radio', { name: 'Write' }));

    await user.clear(title);
    await user.type(title, 'Offer teardown, live');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/events/e1'));
    expect(await screen.findByText('the event page')).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'PATCH /api/messaging/events/e1')[0]?.body).toMatchObject({ title: 'Offer teardown, live', capacity: 20, hostHandle: 'maya' });
  });

  it('does not offer the form for a cancelled event', async () => {
    setup(
      <EventEditorPage />,
      { 'GET /api/messaging/events/e1': ok(makeEvent({ status: 'cancelled', canManage: true })) },
      { path: '/events/e1/edit', route: '/events/:eventId/edit', user: moderator },
    );
    expect(await screen.findByText('This event was cancelled')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
  });
});

describe('UpcomingEvents (home dashboard slot)', () => {
  it('lists the next events', async () => {
    const { fetchMock } = setup(
      <UpcomingEvents />,
      { 'GET /api/messaging/events': ok(pageOf([makeEvent({ attending: true }), makeEvent({ id: 'e2', title: 'Pricing roundtable' })])) },
      { path: '/home' },
    );
    expect(await screen.findByRole('heading', { name: 'Upcoming events' })).toBeInTheDocument();
    const first = await screen.findByRole('link', { name: /Live offer teardown/ });
    expect(first).toHaveAttribute('href', '/events/e1');
    expect(within(first).getByText('Going')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Pricing roundtable/ })).toHaveAttribute('href', '/events/e2');
    expect(screen.getByRole('link', { name: 'See all' })).toHaveAttribute('href', '/events');
    const request = requestsTo(fetchMock, 'GET /api/messaging/events')[0];
    expect(request?.url.searchParams.get('when')).toBe('upcoming');
    expect(request?.url.searchParams.get('limit')).toBe('3');
  });

  it('keeps its heading in the empty and error states', async () => {
    const first = setup(<UpcomingEvents />, { 'GET /api/messaging/events': ok(pageOf<CommunityEvent>([])) }, { path: '/home' });
    expect(await screen.findByRole('heading', { name: 'Nothing scheduled yet' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Upcoming events' })).toBeInTheDocument();
    first.unmount();

    setup(<UpcomingEvents />, { 'GET /api/messaging/events': fail(400, 'bad_request', 'Events are not available') }, { path: '/home' });
    expect(await screen.findByText('Events could not load')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Upcoming events' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
