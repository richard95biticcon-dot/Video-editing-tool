import { useState, type ReactElement } from 'react';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import type { Page } from '@guild/shared';
import type {
  AiAdminConnection,
  AiStatus,
  AiToolRun,
  AiToolRunResult,
  AiUsageSummary,
  CoachConversation,
  CoachConversationDetail,
  CoachDoneEvent,
  CoachMessage,
  CoachStartEvent,
  CreditLedgerEntry,
  OfferGraderOutput,
} from '@guild/shared/ai';
import { AI_CREDITS_RULE } from '@guild/shared/ai';
import { ApiError } from '@/lib/api.ts';
import { RequireAuth, useAuth } from '@/lib/auth.tsx';
import { eventStream, fail, makeConfig, makeUser, mockApi, ok, renderApp, requestsTo } from '@/test/utils.tsx';
import LessonCoach from './LessonCoach.tsx';
import { aiProblemOf, balanceAfterFailure } from './api.ts';
import { coachStore, threadMessages, type LiveTurn } from './coachStore.ts';
import { CreditMeter } from './components/CreditMeter.tsx';
import AiSettingsPage from './pages/AiSettingsPage.tsx';
import CoachConversationPage from './pages/CoachConversationPage.tsx';
import CoachPage from './pages/CoachPage.tsx';
import ToolPage from './pages/ToolPage.tsx';
import ToolsPage from './pages/ToolsPage.tsx';
import CoachPrompt from './widgets/CoachPrompt.tsx';

afterEach(() => {
  coachStore.reset();
});

/** Feature pages and slots always render inside the authenticated shell. */
const authed = (ui: ReactElement): ReactElement => <RequireAuth>{ui}</RequireAuth>;

const makeStatus = (overrides: Partial<AiStatus> = {}): AiStatus => ({
  connection: 'platform',
  platformConnected: true,
  model: 'claude-opus-5-6',
  ownKey: null,
  credits: { balance: 600, monthlyAllowance: 600, nextTopUpAt: '2027-01-01T00:00:00.000Z' },
  toolsAccess: true,
  tier: 'pro',
  ...overrides,
});

/** The status as the server answers it for a balance: the mocks below move it when a request is charged. */
const statusWith = (balance: number, overrides: Partial<AiStatus> = {}): AiStatus => makeStatus({ credits: { balance, monthlyAllowance: 600, nextTopUpAt: '2027-01-01T00:00:00.000Z' }, ...overrides });

const conversation = (overrides: Partial<CoachConversation> = {}): CoachConversation => ({
  id: 'c1',
  title: 'How do I write a better headline?',
  lessonId: null,
  lessonTitle: null,
  messageCount: 2,
  preview: 'Lead with the result.',
  demo: false,
  createdAt: '2026-12-20T10:00:00.000Z',
  updatedAt: '2026-12-20T10:00:05.000Z',
  ...overrides,
});

const message = (overrides: Partial<CoachMessage>): CoachMessage => ({ id: 'm1', role: 'user', content: '', status: 'complete', credits: 0, createdAt: '2026-12-20T10:00:00.000Z', ...overrides });

const sse = (event: string, data: unknown): string => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;

const emptyPage = <T,>(): Page<T> => ({ items: [], nextCursor: null });

const userMessage = message({ id: 'm-user', role: 'user', content: 'How do I write a better headline?' });
const reply = message({ id: 'm-reply', role: 'assistant', content: 'Lead with the result.', credits: 2 });

const startEvent: CoachStartEvent = { conversation: conversation({ messageCount: 1, preview: '' }), userMessage, assistantMessageId: 'm-reply', created: true, connection: 'platform', model: 'claude-opus-5-6' };
const doneEvent: CoachDoneEvent = {
  conversation: conversation(),
  message: reply,
  stopReason: 'end_turn',
  truncatedBy: null,
  usage: { inputTokens: 1000, outputTokens: 500, cacheReadTokens: 0, cacheWriteTokens: 0 },
  credits: { charged: 2, balance: 598 },
  connection: 'platform',
  model: 'claude-opus-5-6',
};

const coachRoutes = [{ path: '/coach/:conversationId', element: authed(<CoachConversationPage />) }];

describe('threadMessages', () => {
  const turn = (overrides: Partial<LiveTurn>): LiveTurn => ({
    phase: 'streaming',
    userText: 'Hello',
    conversationId: 'c1',
    userMessage: null,
    assistantMessageId: null,
    text: '',
    connection: null,
    done: null,
    error: null,
    ...overrides,
  });

  it('shows the message being sent and the reply being written', () => {
    const list = threadMessages([], turn({ text: 'Lead with' }));
    expect(list.map((item) => [item.role, item.content, item.status])).toEqual([
      ['user', 'Hello', 'complete'],
      ['assistant', 'Lead with', 'streaming'],
    ]);
  });

  it('never shows a stored message twice', () => {
    const stored = [userMessage, reply];
    const list = threadMessages(stored, turn({ phase: 'done', userMessage, assistantMessageId: reply.id, done: doneEvent }));
    expect(list.map((item) => item.id)).toEqual(['m-user', 'm-reply']);
  });

  it('leaves a failed turn out, and keeps the text of a stopped one', () => {
    expect(threadMessages([], turn({ phase: 'error' }))).toEqual([]);
    const stopped = threadMessages([userMessage], turn({ phase: 'stopped', userMessage, assistantMessageId: 'm-reply', text: 'Half an answ' }));
    expect(stopped.map((item) => [item.id, item.status, item.content])).toEqual([
      ['m-user', 'complete', 'How do I write a better headline?'],
      ['m-reply', 'stopped', 'Half an answ'],
    ]);
  });
});

describe('the coach', () => {
  it('streams a reply, gives the new conversation its own page and updates the balance', async () => {
    const user = userEvent.setup();
    let stored: CoachMessage[] = [userMessage];
    let balance = 600;
    const fetchMock = mockApi({
      'GET /api/auth/me': ok(makeUser({ tier: 'pro', aiCredits: 600 })),
      'GET /api/ai/status': () => ok(statusWith(balance)),
      'GET /api/ai/conversations': ok(emptyPage<CoachConversation>()),
      'GET /api/ai/conversations/c1': () => ok<CoachConversationDetail>({ conversation: conversation(), messages: stored }),
      'POST /api/ai/chat': () => {
        stored = [userMessage, reply];
        balance = 598;
        return eventStream([sse('start', startEvent), sse('delta', { text: 'Lead with ' }), sse('delta', { text: 'the result.' }), sse('done', doneEvent)]);
      },
    });
    const { router } = renderApp(authed(<CoachPage />), { path: '/coach', route: '/coach', routes: coachRoutes });

    const box = await screen.findByRole('textbox', { name: 'Message the coach' });
    await waitFor(() => expect(box).toBeEnabled());
    await user.type(box, 'How do I write a better headline?{Enter}');

    expect(await screen.findByText('Lead with the result.')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/coach/c1');
    expect(screen.getByRole('heading', { level: 1, name: 'How do I write a better headline?' })).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'POST /api/ai/chat')[0]?.body).toEqual({ message: 'How do I write a better headline?' });
    // The member's message appears once, and the reply shows what it cost.
    expect(screen.getAllByText('How do I write a better headline?', { selector: 'p' })).toHaveLength(1);
    expect(screen.getByText('2 credits')).toBeInTheDocument();
    // The meter follows the balance from the final event.
    expect((await screen.findAllByRole('link', { name: /598 AI credits left of 600/ })).length).toBeGreaterThan(0);
  });

  it('shows a stop button while the coach replies, and keeps the partial reply when stopped', async () => {
    const user = userEvent.setup();
    const encoder = new TextEncoder();
    let cancelled = false;
    mockApi({
      'GET /api/auth/me': ok(makeUser({ tier: 'pro', aiCredits: 600 })),
      'GET /api/ai/status': ok(makeStatus()),
      'GET /api/ai/conversations': ok(emptyPage<CoachConversation>()),
      'GET /api/ai/conversations/c1': ok<CoachConversationDetail>({ conversation: conversation(), messages: [userMessage] }),
      'POST /api/ai/chat': ({ init }) => {
        // A stream that stays open until the request is aborted, like a long reply.
        const body = new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(encoder.encode(sse('start', { ...startEvent, created: false }) + sse('delta', { text: 'Half an answer' })));
            init.signal?.addEventListener('abort', () => {
              cancelled = true;
              controller.error(new DOMException('Aborted', 'AbortError'));
            });
          },
        });
        return new Response(body, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
      },
    });
    renderApp(authed(<CoachConversationPage />), { path: '/coach/c1', route: '/coach/:conversationId' });

    const box = await screen.findByRole('textbox', { name: 'Message the coach' });
    await waitFor(() => expect(box).toBeEnabled());
    await user.type(box, 'Tell me more{Enter}');
    expect(await screen.findByText('Half an answer')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Send message' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Stop the reply' }));
    expect(await screen.findByText('You stopped this reply.')).toBeInTheDocument();
    expect(cancelled).toBe(true);
    expect(screen.getByText('Half an answer')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send message' })).toBeInTheDocument();
  });

  it('explains that AI is not set up and blocks the composer', async () => {
    mockApi({
      'GET /api/auth/me': ok(makeUser()),
      'GET /api/ai/status': ok(makeStatus({ connection: null, platformConnected: false, toolsAccess: false, tier: 'free' })),
      'GET /api/ai/conversations': ok(emptyPage<CoachConversation>()),
    });
    renderApp(authed(<CoachPage />), { path: '/coach', route: '/coach' });
    expect(await screen.findByText('AI is not set up yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Connect your key' })).toHaveAttribute('href', '/settings/ai');
    expect(screen.getByRole('textbox', { name: 'Message the coach' })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Find the weak spot/ })).toBeDisabled();
    expect(screen.getByText('No conversations yet')).toBeInTheDocument();
  });

  it('explains an empty balance and offers the ways out', async () => {
    mockApi({
      'GET /api/auth/me': ok(makeUser({ aiCredits: 0 })),
      'GET /api/ai/status': ok(makeStatus({ tier: 'free', toolsAccess: false, credits: { balance: 0, monthlyAllowance: 25, nextTopUpAt: '2027-01-01T00:00:00.000Z' } })),
      'GET /api/ai/conversations': ok(emptyPage<CoachConversation>()),
    });
    renderApp(authed(<CoachPage />), { path: '/coach', route: '/coach' });
    expect(await screen.findByText('You are out of AI credits')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Connect your own key' })).toHaveAttribute('href', '/settings/ai');
    expect(screen.getByRole('link', { name: 'See plans' })).toHaveAttribute('href', '/upgrade?plan=pro');
    expect(screen.getByRole('textbox', { name: 'Message the coach' })).toBeDisabled();
  });

  it('shows a rejected key as its own state', async () => {
    mockApi({
      'GET /api/auth/me': ok(makeUser()),
      'GET /api/ai/status': ok(makeStatus({ connection: 'own', ownKey: { maskedKey: 'sk-ant-…OWNK', status: 'invalid', model: null, savedAt: '2026-12-01T00:00:00.000Z', lastUsedAt: null } })),
      'GET /api/ai/conversations': ok(emptyPage<CoachConversation>()),
    });
    renderApp(authed(<CoachPage />), { path: '/coach', route: '/coach' });
    expect(await screen.findByText('Your API key was rejected')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Your API key was rejected\. Open AI settings/ })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Message the coach' })).toBeDisabled();
  });

  it('does not blame the member when the key of the community was rejected', async () => {
    const user = userEvent.setup();
    const rejected = {
      code: 'ai_not_configured',
      message: 'The AI connection of this community was rejected by Anthropic. An admin needs to update the API key.',
      details: { reason: 'invalid_key', connection: 'platform' },
    };
    mockApi({
      'GET /api/auth/me': ok(makeUser({ tier: 'pro', aiCredits: 600 })),
      'GET /api/ai/status': ok(statusWith(600)),
      'GET /api/ai/conversations': ok(emptyPage<CoachConversation>()),
      'POST /api/ai/chat': () => eventStream([sse('start', startEvent), sse('error', rejected)]),
    });
    renderApp(authed(<CoachPage />), { path: '/coach', route: '/coach', routes: coachRoutes });
    const box = await screen.findByRole('textbox', { name: 'Message the coach' });
    await waitFor(() => expect(box).toBeEnabled());
    await user.type(box, 'How do I write a better headline?{Enter}');

    // The member never connected a key: nothing here may say that theirs was rejected.
    expect(await screen.findByText("The community's AI connection is not working")).toBeInTheDocument();
    expect(screen.getByText(/An admin needs to update the API key\. Until then, the coach works with your own Anthropic API key\./)).toBeInTheDocument();
    expect(screen.queryByText('Your API key was rejected')).not.toBeInTheDocument();
    expect(screen.queryByText(/the key you connected/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Connect your own key' })).toHaveAttribute('href', '/settings/ai');
  });

  it('sorts failures by who can do something about them', () => {
    const notConfigured = (details: unknown): ApiError => new ApiError('ai_not_configured', 'x', { status: 503, details });
    expect(aiProblemOf(notConfigured({ reason: 'invalid_key', connection: 'own' }))).toBe('invalid_key');
    expect(aiProblemOf(notConfigured({ reason: 'invalid_key', connection: 'platform' }))).toBe('community_key_rejected');
    expect(aiProblemOf(notConfigured({ reason: 'not_connected', connection: null }))).toBe('not_set_up');
    // Credits set aside for another request that is still running: wait, do not send the member to buy more.
    expect(aiProblemOf(new ApiError('conflict', 'x', { status: 409, details: { balance: 25, reserved: 25, required: 3 } }))).toBe('busy');
    expect(aiProblemOf(new ApiError('insufficient_credits', 'x', { status: 402 }))).toBe('out_of_credits');

    expect(balanceAfterFailure(new ApiError('ai_error', 'x', { details: { reason: 'refused', connection: 'platform', charged: 2, balance: 598 } }))).toBe(598);
    expect(balanceAfterFailure(new ApiError('ai_error', 'x', { details: { reason: 'refused', connection: 'own', charged: 0, balance: 12 } }))).toBeNull();
    expect(balanceAfterFailure(new ApiError('ai_error', 'x', { details: { reason: 'provider', connection: 'platform' } }))).toBeNull();
    expect(balanceAfterFailure(new Error('x'))).toBeNull();
  });

  it('trusts the balance the status just reported over an older one, so a missed top-up does not block the coach', async () => {
    // The month turned: the member was at 0, and asking for the status topped them up. The realtime event
    // that would have told the page was sent before the page was listening.
    mockApi({
      'GET /api/auth/me': ok(makeUser({ tier: 'pro', aiCredits: 0 })),
      'GET /api/ai/status': ok(statusWith(600)),
      'GET /api/ai/conversations': ok(emptyPage<CoachConversation>()),
    });
    renderApp(authed(<CoachPage />), { path: '/coach', route: '/coach' });
    const box = await screen.findByRole('textbox', { name: 'Message the coach' });
    expect((await screen.findAllByRole('link', { name: /600 AI credits left of 600/ })).length).toBeGreaterThan(0);
    expect(screen.queryByText('You are out of AI credits')).not.toBeInTheDocument();
    expect(box).toBeEnabled();
  });

  it('does not let a status it already had overwrite a newer balance', async () => {
    const user = userEvent.setup();
    function Harness() {
      const { patchUser } = useAuth();
      const [second, setSecond] = useState(false);
      return (
        <>
          <CreditMeter />
          <button type="button" onClick={() => patchUser({ aiCredits: 590 })}>
            a reply was charged
          </button>
          <button type="button" onClick={() => setSecond(true)}>
            open another screen
          </button>
          {second ? <CreditMeter className="second" /> : null}
        </>
      );
    }
    const fetchMock = mockApi({ 'GET /api/auth/me': ok(makeUser({ tier: 'pro', aiCredits: 600 })), 'GET /api/ai/status': ok(statusWith(600)) });
    renderApp(authed(<Harness />));
    expect(await screen.findByRole('link', { name: /600 AI credits left of 600/ })).toBeInTheDocument();

    // The balance moved (a charge arrived over the realtime stream); the status in the cache still says 600.
    await user.click(screen.getByRole('button', { name: 'a reply was charged' }));
    expect(await screen.findByRole('link', { name: /590 AI credits left of 600/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'open another screen' }));
    expect(await screen.findAllByRole('link', { name: /590 AI credits left of 600/ })).toHaveLength(2);
    expect(screen.queryByRole('link', { name: /600 AI credits left of 600/ })).not.toBeInTheDocument();
    expect(requestsTo(fetchMock, 'GET /api/ai/status')).toHaveLength(1);
  });

  it('shows what an empty reply cost and takes it off the balance', async () => {
    const user = userEvent.setup();
    let balance = 600;
    mockApi({
      'GET /api/auth/me': ok(makeUser({ tier: 'pro', aiCredits: 600 })),
      'GET /api/ai/status': () => ok(statusWith(balance)),
      'GET /api/ai/conversations': ok(emptyPage<CoachConversation>()),
      'POST /api/ai/chat': () => {
        balance = 598;
        return eventStream([
          sse('start', startEvent),
          sse('error', {
            code: 'ai_error',
            message: 'The coach came back with an empty reply. The attempt used 2 AI credits. Please try again.',
            details: { reason: 'provider', connection: 'platform', charged: 2, balance: 598 },
          }),
        ]);
      },
    });
    renderApp(authed(<CoachPage />), { path: '/coach', route: '/coach', routes: coachRoutes });
    const box = await screen.findByRole('textbox', { name: 'Message the coach' });
    await waitFor(() => expect(box).toBeEnabled());
    await user.type(box, 'Hello?{Enter}');
    expect(await screen.findByText('The coach came back with an empty reply. The attempt used 2 AI credits. Please try again.')).toBeInTheDocument();
    expect((await screen.findAllByRole('link', { name: /598 AI credits left of 600/ })).length).toBeGreaterThan(0);
  });

  it('puts the message back when the server refuses it, with the reason', async () => {
    const user = userEvent.setup();
    mockApi({
      'GET /api/auth/me': ok(makeUser({ aiCredits: 3 })),
      'GET /api/ai/status': ok(makeStatus({ credits: { balance: 3, monthlyAllowance: 25, nextTopUpAt: '2027-01-01T00:00:00.000Z' } })),
      'GET /api/ai/conversations': ok(emptyPage<CoachConversation>()),
      'POST /api/ai/chat': fail(402, 'insufficient_credits', 'This needs about 4 AI credits and you have 3.', { balance: 3, required: 4 }),
    });
    const { router } = renderApp(authed(<CoachPage />), { path: '/coach', route: '/coach', routes: coachRoutes });
    const box = await screen.findByRole('textbox', { name: 'Message the coach' });
    await waitFor(() => expect(box).toBeEnabled());
    await user.type(box, 'A long question{Enter}');

    expect(await screen.findByText('You are out of AI credits')).toBeInTheDocument();
    expect(screen.getByText('This needs about 4 AI credits and you have 3.')).toBeInTheDocument();
    expect(box).toHaveValue('A long question');
    expect(router.state.location.pathname).toBe('/coach');
  });

  it('discards the streamed text of a refused reply', async () => {
    const user = userEvent.setup();
    const refused = message({ id: 'm-reply', role: 'assistant', content: '', status: 'refused', credits: 1 });
    mockApi({
      'GET /api/auth/me': ok(makeUser({ tier: 'pro', aiCredits: 600 })),
      'GET /api/ai/status': ok(makeStatus()),
      'GET /api/ai/conversations': ok(emptyPage<CoachConversation>()),
      'GET /api/ai/conversations/c1': ok<CoachConversationDetail>({ conversation: conversation(), messages: [userMessage, refused] }),
      'POST /api/ai/chat': eventStream([sse('start', startEvent), sse('delta', { text: 'Partial text' }), sse('done', { ...doneEvent, stopReason: 'refusal', message: refused })]),
    });
    renderApp(authed(<CoachPage />), { path: '/coach', route: '/coach', routes: coachRoutes });
    const box = await screen.findByRole('textbox', { name: 'Message the coach' });
    await waitFor(() => expect(box).toBeEnabled());
    await user.type(box, 'How do I write a better headline?{Enter}');

    expect(await screen.findByText(/The coach could not answer this one/)).toBeInTheDocument();
    expect(screen.queryByText('Partial text')).not.toBeInTheDocument();
  });

  it('lists conversations and opens one with its messages', async () => {
    mockApi({
      'GET /api/auth/me': ok(makeUser({ tier: 'pro' })),
      'GET /api/ai/status': ok(makeStatus()),
      'GET /api/ai/conversations': ok<Page<CoachConversation>>({ items: [conversation({ lessonId: 'offers/offer-statement-basics', lessonTitle: 'Offer statements', demo: true })], nextCursor: null }),
      'GET /api/ai/conversations/c1': ok<CoachConversationDetail>({
        conversation: conversation({ lessonId: 'offers/offer-statement-basics', lessonTitle: 'Offer statements' }),
        messages: [userMessage, message({ id: 'm-cut', role: 'assistant', content: 'A long answer', status: 'truncated', credits: 4 })],
      }),
    });
    renderApp(authed(<CoachConversationPage />), { path: '/coach/c1', route: '/coach/:conversationId' });

    expect(await screen.findByText('A long answer')).toBeInTheDocument();
    expect(screen.getByText(/reached its length limit/)).toBeInTheDocument();
    const list = screen.getByRole('complementary', { name: 'Your conversations' });
    const link = await within(list).findByRole('link', { name: /How do I write a better headline/ });
    expect(link).toHaveAttribute('href', '/coach/c1');
    expect(within(list).getByText('Demo')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Offer statements/ })[0]).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Conversation actions' })).toBeInTheDocument();
  });

  it('says so when a conversation does not exist', async () => {
    mockApi({
      'GET /api/auth/me': ok(makeUser()),
      'GET /api/ai/status': ok(makeStatus()),
      'GET /api/ai/conversations': ok(emptyPage<CoachConversation>()),
      'GET /api/ai/conversations/nope': fail(404, 'not_found', 'Conversation not found'),
    });
    renderApp(authed(<CoachConversationPage />), { path: '/coach/nope', route: '/coach/:conversationId' });
    expect(await screen.findByText('This conversation does not exist, or it was deleted.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to the coach' })).toHaveAttribute('href', '/coach');
  });
});

describe('the lesson coach', () => {
  it('sends a quick action grounded in the lesson and shows the reply in place', async () => {
    const user = userEvent.setup();
    const lessonConversation = conversation({ id: 'c9', lessonId: 'offers/offer-statement-basics', lessonTitle: 'Offer statements' });
    const asked = message({ id: 'm-q', role: 'user', content: 'Explain the main idea of this lesson in plain language, as if I were new to marketing. Keep it short.' });
    const answer = message({ id: 'm-a', role: 'assistant', content: 'Say one clear thing.', credits: 1 });
    let finished = false;
    const fetchMock = mockApi({
      'GET /api/auth/me': ok(makeUser({ aiCredits: 25 })),
      'GET /api/ai/status': ok(makeStatus({ tier: 'free', toolsAccess: false, credits: { balance: 25, monthlyAllowance: 25, nextTopUpAt: '2027-01-01T00:00:00.000Z' } })),
      'GET /api/ai/conversations': () => ok<Page<CoachConversation>>({ items: finished ? [lessonConversation] : [], nextCursor: null }),
      'GET /api/ai/conversations/c9': ok<CoachConversationDetail>({ conversation: lessonConversation, messages: [asked, answer] }),
      'POST /api/ai/chat': () => {
        finished = true;
        return eventStream([
          sse('start', { ...startEvent, conversation: lessonConversation, userMessage: asked, assistantMessageId: 'm-a' }),
          sse('delta', { text: 'Say one clear thing.' }),
          sse('done', { ...doneEvent, conversation: lessonConversation, message: answer, credits: { charged: 1, balance: 24 } }),
        ]);
      },
    });
    renderApp(authed(<LessonCoach lessonId="offers/offer-statement-basics" lessonTitle="Offer statements" />));

    await user.click(await screen.findByRole('button', { name: 'Explain it simply' }));
    expect(await screen.findByText('Say one clear thing.')).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'POST /api/ai/chat')[0]?.body).toEqual({ message: asked.content, lessonId: 'offers/offer-statement-basics' });
    expect(requestsTo(fetchMock, 'GET /api/ai/conversations')[0]?.url.searchParams.get('lessonId')).toBe('offers/offer-statement-basics');
    for (const name of ['Apply it to my business', 'Give me an example in my industry', 'Quiz me']) expect(screen.getByRole('button', { name })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Open in the coach' })).toHaveAttribute('href', '/coach/c9');
    expect(screen.getByRole('link', { name: 'Turn this lesson into a plan' })).toHaveAttribute('href', '/tools/lesson-action-plan?lesson=offers%2Foffer-statement-basics');
  });
});

describe('the dashboard widget', () => {
  it('hands the question to the coach', async () => {
    const user = userEvent.setup();
    mockApi({ 'GET /api/auth/me': ok(makeUser()), 'GET /api/ai/status': ok(makeStatus()) });
    const { router } = renderApp(authed(<CoachPrompt />), { routes: [{ path: '/coach', element: <p>coach page</p> }] });
    await user.type(await screen.findByRole('textbox', { name: 'Your question for the coach' }), 'Is my price too low?');
    await user.click(screen.getByRole('button', { name: 'Ask' }));
    expect(await screen.findByText('coach page')).toBeInTheDocument();
    expect(router.state.location.state).toEqual({ ask: 'Is my price too low?' });
  });

  it('shows the set-up notice instead of the box when AI is not connected', async () => {
    mockApi({ 'GET /api/auth/me': ok(makeUser()), 'GET /api/ai/status': ok(makeStatus({ connection: null, platformConnected: false })) });
    renderApp(authed(<CoachPrompt />));
    expect(await screen.findByText('AI is not set up yet')).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });
});

const usage: AiUsageSummary = {
  days: Array.from({ length: 30 }, (_, index) => ({ date: `2026-12-${String(index + 1).padStart(2, '0')}`, requests: index === 29 ? 3 : 0, credits: index === 29 ? 7 : 0, inputTokens: index === 29 ? 4000 : 0, outputTokens: index === 29 ? 1500 : 0 })),
  totals: { requests: 3, credits: 7, inputTokens: 4000, outputTokens: 1500, ownKeyRequests: 0 },
  byFeature: [{ feature: 'coach', requests: 2, credits: 4 }, { feature: 'offer-grader', requests: 1, credits: 3 }],
};

const ledger: Page<CreditLedgerEntry> = {
  items: [
    { id: 'l2', kind: 'usage', delta: -2, balanceAfter: 593, note: 'Coach reply', createdAt: '2026-12-20T10:00:00.000Z' },
    { id: 'l1', kind: 'monthly_topup', delta: 560, balanceAfter: 600, note: 'Monthly top-up to 600 (Pro)', createdAt: '2026-12-01T08:00:00.000Z' },
  ],
  nextCursor: null,
};

describe('AI settings', () => {
  const baseRoutes = { 'GET /api/ai/usage': ok(usage), 'GET /api/ai/credits/ledger': ok(ledger) };

  it('shows the balance, how credits work, usage and history', async () => {
    const user = userEvent.setup();
    mockApi({ ...baseRoutes, 'GET /api/auth/me': ok(makeUser({ tier: 'pro', aiCredits: 593 })), 'GET /api/ai/status': ok(statusWith(593)) });
    renderApp(authed(<AiSettingsPage />), { path: '/settings/ai' });

    expect(await screen.findByText('593')).toBeInTheDocument();
    expect(screen.getByText(/Your Pro plan includes 600 credits a month\. Next top-up:/)).toBeInTheDocument();
    // When credits come back is said in the one sentence every screen shares.
    expect(screen.getByText((text) => text.includes(AI_CREDITS_RULE))).toBeInTheDocument();
    expect(AI_CREDITS_RULE).toMatch(/start of every calendar month \(UTC\).*higher plan.*not been given yet that month/);
    expect(screen.getByText('How credits and keys work')).toBeInTheDocument();
    expect(screen.getByText(/One credit is one US cent/)).toBeInTheDocument();
    // The settings frame owns the page heading: this page adds none.
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();

    expect(await screen.findByRole('img', { name: /Credits spent per day over the last 30 days. Total 7/ })).toBeInTheDocument();
    expect(screen.getByText('Offer Grader')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Show as a table' }));
    const table = screen.getByRole('table');
    expect(within(table).getAllByRole('row')).toHaveLength(2);

    expect(await screen.findByText('Monthly top-up to 600 (Pro)')).toBeInTheDocument();
    expect(screen.getByText('+560')).toBeInTheDocument();
    expect(screen.getByText('−2')).toBeInTheDocument();
    // Members do not see the community connection.
    expect(screen.queryByText('Community connection')).not.toBeInTheDocument();
  });

  it('connects an own key: checks it, shows it masked and clears the field', async () => {
    const user = userEvent.setup();
    const connected = makeStatus({ connection: 'own', ownKey: { maskedKey: 'sk-ant-…OWNK', status: 'active', model: null, savedAt: '2026-12-20T00:00:00.000Z', lastUsedAt: null } });
    let saved = false;
    const fetchMock = mockApi({
      ...baseRoutes,
      'GET /api/auth/me': ok(makeUser({ aiCredits: 25 })),
      'GET /api/ai/status': () => ok(saved ? connected : makeStatus({ tier: 'free', toolsAccess: false })),
      'PUT /api/ai/key': ({ body }) => {
        if ((body as { apiKey: string }).apiKey.endsWith('BADK')) return fail(400, 'bad_request', 'Anthropic rejected this key.', [{ path: ['apiKey'], message: 'Anthropic rejected this key.', code: 'custom' }]);
        saved = true;
        return ok(connected);
      },
      'POST /api/ai/key/test': ok({ ok: true, message: 'Connected. Claude Opus 5.6 answered in 0.8 s.', model: 'claude-opus-5-6', latencyMs: 800 }),
    });
    renderApp(authed(<AiSettingsPage />), { path: '/settings/ai' });

    const field = await screen.findByLabelText('Anthropic API key');
    await user.type(field, 'not-a-key');
    await user.click(screen.getByRole('button', { name: 'Connect key' }));
    expect(await screen.findByText(/does not look like an Anthropic API key/)).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'PUT /api/ai/key')).toHaveLength(0);

    await user.clear(field);
    await user.type(field, 'sk-ant-api03-revoked-key-000000000000000000BADK');
    await user.click(screen.getByRole('button', { name: 'Connect key' }));
    expect(await screen.findByText('Anthropic rejected this key.')).toBeInTheDocument();

    await user.clear(field);
    await user.type(field, 'sk-ant-api03-member-key-00000000000000000000OWNK');
    await user.click(screen.getByRole('button', { name: 'Connect key' }));
    expect(await screen.findByText('sk-ant-…OWNK')).toBeInTheDocument();
    expect(screen.getByText('Active')).toBeInTheDocument();
    // The key is nowhere on the page any more.
    expect(document.body.innerHTML).not.toContain('00000000000000000000OWNK');
    expect(screen.getByText(/Using your own key: credits are not spent/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Test the key' }));
    expect(await screen.findByText('The connection works')).toBeInTheDocument();
  });

  it('shows admins the community connection, the model choice with prices and credit grants', async () => {
    const user = userEvent.setup();
    const connection: AiAdminConnection = { connected: true, source: 'environment', maskedKey: 'sk-ant-…PLAT', savedKey: null, environmentKey: true, model: 'claude-opus-5-6', ownKeys: 2 };
    const fetchMock = mockApi({
      ...baseRoutes,
      'GET /api/auth/me': ok(makeUser({ role: 'admin', tier: 'elite', aiCredits: 3000 })),
      'GET /api/config': ok(makeConfig({ features: { ai: true, billing: false } })),
      'GET /api/ai/status': ok(makeStatus({ tier: 'elite', credits: { balance: 3000, monthlyAllowance: 3000, nextTopUpAt: '2027-01-01T00:00:00.000Z' } })),
      'GET /api/ai/admin/connection': ok(connection),
      'PUT /api/ai/admin/model': ({ body }) => ok({ ...connection, model: (body as { model: string }).model }),
      'POST /api/ai/admin/credits': ok({ handle: 'leo_brandt', name: 'Leo Brandt', granted: 50, balance: 650 }),
    });
    renderApp(authed(<AiSettingsPage />), { path: '/settings/ai' });

    expect(await screen.findByText('Community connection')).toBeInTheDocument();
    expect(await screen.findByText('sk-ant-…PLAT')).toBeInTheDocument();
    expect(screen.getByText(/Key from the server environment/)).toBeInTheDocument();
    const models = screen.getByRole('group', { name: 'Model' });
    expect(within(models).getAllByRole('radio')).toHaveLength(4);
    expect(within(models).getByText(/\$4 in · \$20 out, per million tokens/)).toBeInTheDocument();
    expect(within(models).getByText(/\$0\.10 in · \$0\.50 out, per million tokens/)).toBeInTheDocument();

    await user.click(within(models).getByRole('radio', { name: /Claude Sonnet 5\.6/ }));
    await waitFor(() => expect(requestsTo(fetchMock, 'PUT /api/ai/admin/model')[0]?.body).toEqual({ model: 'claude-sonnet-5-6' }));

    await user.type(screen.getByLabelText('Member'), '@leo_brandt');
    await user.click(screen.getByRole('button', { name: 'Grant credits' }));
    expect(await screen.findByText('Grant at least 1 credit')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Credits'), '50');
    await user.click(screen.getByRole('button', { name: 'Grant credits' }));
    expect(await screen.findByText(/50 credits granted to Leo Brandt/)).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'POST /api/ai/admin/credits')[0]?.body).toEqual({ member: '@leo_brandt', amount: 50, note: '' });
  });
});

const offerOutput: OfferGraderOutput = {
  summary: 'Clear, but nothing shows it works.',
  levers: [
    { lever: 'dream_outcome', score: 6, assessment: 'The result is named.', evidence: 'fresher beans' },
    { lever: 'perceived_likelihood', score: 3, assessment: 'No proof is offered.', evidence: '' },
    { lever: 'time_delay', score: 5, assessment: 'Monthly delivery.', evidence: 'every month' },
    { lever: 'effort_sacrifice', score: 8, assessment: 'Easy to leave.', evidence: 'cancel any time' },
  ],
  bottleneck: { lever: 'perceived_likelihood', why: 'Buyers cannot tell whether it will deliver.' },
  fixes: [{ title: 'Show the roast date', lever: 'perceived_likelihood', change: 'Print it on the bag.', example: 'Roasted within [N] days.', effort: 'low' }],
  rewrittenOffer: 'A fresher bag every month, roast date on the label.',
  caveats: ['No price was given.'],
};

const offerRun: AiToolRun<'offer-grader'> = {
  id: 'r1',
  toolId: 'offer-grader',
  input: { offer: 'A monthly coffee subscription with freshly roasted beans, cancel any time.', audience: '', price: '' },
  output: offerOutput,
  subject: '',
  credits: 3,
  demo: false,
  createdAt: '2026-12-20T10:00:00.000Z',
};

describe('tools', () => {
  it('lists the four tools', async () => {
    mockApi({ 'GET /api/auth/me': ok(makeUser({ tier: 'pro' })), 'GET /api/ai/status': ok(makeStatus()) });
    renderApp(authed(<ToolsPage />), { path: '/tools' });
    expect(await screen.findByRole('heading', { level: 2, name: 'Offer Grader' })).toBeInTheDocument();
    for (const name of ['Hook Lab', 'Copy Critique', 'Lesson Action Plan']) expect(screen.getByRole('heading', { level: 2, name })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Offer Grader/ })).toHaveAttribute('href', '/tools/offer-grader');
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it('offers the plan and the own-key route to members without access', async () => {
    mockApi({ 'GET /api/auth/me': ok(makeUser()), 'GET /api/ai/status': ok(makeStatus({ tier: 'free', toolsAccess: false })) });
    renderApp(authed(<ToolPage />), { path: '/tools/offer-grader', route: '/tools/:toolId' });
    expect(await screen.findByText('Offer Grader is part of Pro')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Connect it' })).toHaveAttribute('href', '/settings/ai');
    expect(screen.queryByLabelText(/Your offer/)).not.toBeInTheDocument();
  });

  it('runs the offer grader and renders the result as an interface', async () => {
    const user = userEvent.setup();
    const result: AiToolRunResult<'offer-grader'> = { run: offerRun, usage: { inputTokens: 2000, outputTokens: 1000, cacheReadTokens: 0, cacheWriteTokens: 0 }, credits: { charged: 3, balance: 597 }, connection: 'platform', model: 'claude-opus-5-6' };
    let balance = 600;
    const fetchMock = mockApi({
      'GET /api/auth/me': ok(makeUser({ tier: 'pro', aiCredits: 600 })),
      'GET /api/ai/status': () => ok(statusWith(balance)),
      'GET /api/ai/tools/offer-grader/runs': ok(emptyPage<AiToolRun>()),
      // A run answers as a stream: a start event, keep-alive comments while the model works, then the result.
      'POST /api/ai/tools/offer-grader/run': () => {
        balance = 597;
        return eventStream([sse('start', { toolId: 'offer-grader', connection: 'platform', model: 'claude-opus-5-6' }), ': ping\n\n', ': ping\n\n', sse('done', result)]);
      },
    });
    renderApp(authed(<ToolPage />), { path: '/tools/offer-grader', route: '/tools/:toolId' });

    const offer = await screen.findByLabelText(/Your offer/);
    await user.type(offer, 'Too short');
    await user.click(screen.getByRole('button', { name: 'Grade my offer' }));
    expect(await screen.findByText(/at least 40 characters/)).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'POST /api/ai/tools/offer-grader/run')).toHaveLength(0);

    await user.clear(offer);
    await user.type(offer, offerRun.input.offer);
    await user.click(screen.getByRole('button', { name: 'Grade my offer' }));

    expect(await screen.findByText('Clear, but nothing shows it works.')).toBeInTheDocument();
    expect(requestsTo(fetchMock, 'POST /api/ai/tools/offer-grader/run')[0]?.body).toEqual({ offer: offerRun.input.offer, audience: '', price: '' });
    // Each lever has its own meter; the bottleneck is called out.
    expect(screen.getByRole('progressbar', { name: 'Perceived likelihood score' })).toHaveAttribute('aria-valuetext', '3 / 10');
    expect(screen.getAllByRole('progressbar')).toHaveLength(4);
    expect(screen.getByText('Bottleneck')).toBeInTheDocument();
    expect(screen.getByText(/Fix this first: Perceived likelihood/)).toBeInTheDocument();
    expect(screen.getByText('Show the roast date')).toBeInTheDocument();
    expect(screen.getByText('Quick to do')).toBeInTheDocument();
    expect(screen.getByText(/value equation from Alex Hormozi/)).toBeInTheDocument();
    // The run joins the earlier results, and the balance follows the charge.
    expect(screen.getByRole('button', { name: /A monthly coffee subscription/ })).toHaveAttribute('aria-current', 'true');
    expect(await screen.findByRole('link', { name: /597 AI credits left/ })).toBeInTheDocument();
  });

  it('shows a failed run with the reason and what the attempt cost', async () => {
    const user = userEvent.setup();
    let balance = 600;
    mockApi({
      'GET /api/auth/me': ok(makeUser({ tier: 'pro', aiCredits: 600, business: { businessName: '', industry: '', audience: 'Home brewers', offer: offerRun.input.offer, stage: '', goals: '' } })),
      'GET /api/ai/status': () => ok(statusWith(balance)),
      'GET /api/ai/tools/offer-grader/runs': ok<Page<AiToolRun>>({ items: [{ ...offerRun, demo: true }], nextCursor: null }),
      'POST /api/ai/tools/offer-grader/run': () => {
        balance = 598;
        return eventStream([
          sse('start', { toolId: 'offer-grader', connection: 'platform', model: 'claude-opus-5-6' }),
          sse('error', {
            code: 'ai_error',
            message: 'The AI model declined this request. Rephrase it and try again. The attempt used 2 AI credits.',
            details: { reason: 'refused', connection: 'platform', charged: 2, balance: 598 },
          }),
        ]);
      },
    });
    renderApp(authed(<ToolPage />), { path: '/tools/offer-grader', route: '/tools/:toolId' });

    // The form starts from the business profile.
    expect(await screen.findByLabelText(/Your offer/)).toHaveValue(offerRun.input.offer);
    expect(screen.getByLabelText(/Who it is for/)).toHaveValue('Home brewers');
    await user.click(screen.getByRole('button', { name: 'Grade my offer' }));
    expect(await screen.findByText('The AI model declined this request. Rephrase it and try again. The attempt used 2 AI credits.')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: /598 AI credits left/ })).toBeInTheDocument();

    // An earlier (demo) result can be opened from the list.
    await user.click(await screen.findByRole('button', { name: /A monthly coffee subscription/ }));
    expect(await screen.findByText('Clear, but nothing shows it works.')).toBeInTheDocument();
    expect(screen.getByText('Demo')).toBeInTheDocument();
  });

  it('says so when the connection drops before the result arrives', async () => {
    const user = userEvent.setup();
    mockApi({
      'GET /api/auth/me': ok(makeUser({ tier: 'pro', aiCredits: 600, business: { businessName: '', industry: '', audience: '', offer: offerRun.input.offer, stage: '', goals: '' } })),
      'GET /api/ai/status': ok(statusWith(600)),
      'GET /api/ai/tools/offer-grader/runs': ok(emptyPage<AiToolRun>()),
      'POST /api/ai/tools/offer-grader/run': () => eventStream([sse('start', { toolId: 'offer-grader', connection: 'platform', model: 'claude-opus-5-6' }), ': ping\n\n']),
    });
    renderApp(authed(<ToolPage />), { path: '/tools/offer-grader', route: '/tools/:toolId' });
    await user.click(await screen.findByRole('button', { name: 'Grade my offer' }));
    expect(await screen.findByText('The connection dropped before the result was ready. Please run it again.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Grade my offer' })).toBeEnabled();
  });

  it('handles an unknown tool', async () => {
    mockApi({ 'GET /api/auth/me': ok(makeUser()) });
    renderApp(authed(<ToolPage />), { path: '/tools/nope', route: '/tools/:toolId' });
    expect(await screen.findByRole('heading', { level: 1, name: 'That tool does not exist' })).toBeInTheDocument();
    await act(async () => {});
  });
});
