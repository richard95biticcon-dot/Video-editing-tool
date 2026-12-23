import type { ReactElement, ReactNode } from 'react';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { render, type RenderResult } from '@testing-library/react';
import { RouterProvider, createMemoryRouter, type RouteObject } from 'react-router-dom';
import { vi, type Mock } from 'vitest';
import type { ApiFailure, ApiSuccess, ErrorCode, Me, PublicConfig } from '@guild/shared';
import { AuthProvider } from '@/lib/auth.tsx';
import { createQueryClient } from '@/lib/query.ts';
import { ThemeProvider } from '@/lib/theme.tsx';
import { ToastProvider } from '@/ui';

/**
 * Test helpers shared by every feature.
 *
 *   const fetchMock = mockApi({
 *     'GET /api/auth/me': ok(makeUser()),
 *     'POST /api/community/posts': ({ body }) => ok({ id: 'p1', ...(body as object) }),
 *   });
 *   renderApp(<FeedPage />, { path: '/community' });
 */

/** A successful envelope: `{ ok: true, data }`. */
export function ok<T>(data: T, init: ResponseInit = {}): Response {
  const body: ApiSuccess<T> = { ok: true, data };
  return new Response(JSON.stringify(body), { status: 200, ...init, headers: { 'Content-Type': 'application/json', ...init.headers } });
}

/** A failure envelope with the given HTTP status. */
export function fail(status: number, code: ErrorCode, message: string, details?: unknown): Response {
  const body: ApiFailure = { ok: false, error: details === undefined ? { code, message } : { code, message, details } };
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

/** A `text/event-stream` response whose body delivers the given chunks one by one. */
export function eventStream(chunks: ReadonlyArray<string>, init: ResponseInit = {}): Response {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
  return new Response(body, { status: 200, ...init, headers: { 'Content-Type': 'text/event-stream', ...init.headers } });
}

export interface MockRequest {
  url: URL;
  method: string;
  headers: Headers;
  /** The JSON body, parsed; undefined when there was none. */
  body: unknown;
  init: RequestInit;
}

export type MockRoute = Response | ((request: MockRequest) => Response | Promise<Response>);

/**
 * Replaces `fetch` with a router keyed by "METHOD /path" (the path without the query string).
 * A request with no matching route gets a 404 `not_found` envelope. Returns the mock, so tests can
 * assert on calls: `expect(fetchMock).toHaveBeenCalledTimes(1)` or use `requestsTo(fetchMock, 'POST /api/x')`.
 */
export function mockApi(routes: Record<string, MockRoute>): Mock<typeof fetch> {
  const handler = vi.fn<typeof fetch>(async (input, init = {}) => {
    const url = new URL(typeof input === 'string' || input instanceof URL ? String(input) : input.url, 'http://localhost');
    const method = (init.method ?? 'GET').toUpperCase();
    const route = routes[`${method} ${url.pathname}`];
    if (!route) return fail(404, 'not_found', `No mock for ${method} ${url.pathname}`);
    if (route instanceof Response) return route.clone();
    let body: unknown;
    if (typeof init.body === 'string') {
      try {
        body = JSON.parse(init.body);
      } catch {
        body = init.body;
      }
    }
    return route({ url, method, headers: new Headers(init.headers), body, init });
  });
  vi.stubGlobal('fetch', handler);
  return handler;
}

/** The requests a mock received for one "METHOD /path" key, in order. */
export function requestsTo(mock: Mock<typeof fetch>, key: string): MockRequest[] {
  const found: MockRequest[] = [];
  for (const [input, init = {}] of mock.mock.calls) {
    const url = new URL(typeof input === 'string' || input instanceof URL ? String(input) : input.url, 'http://localhost');
    const method = (init.method ?? 'GET').toUpperCase();
    if (`${method} ${url.pathname}` !== key) continue;
    found.push({ url, method, headers: new Headers(init.headers), body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined, init });
  }
  return found;
}

/** A complete signed-in member; override what the test cares about. */
export function makeUser(overrides: Partial<Me> = {}): Me {
  return {
    id: 'u_test',
    handle: 'ada',
    name: 'Ada Lovelace',
    headline: '',
    bio: '',
    avatarUrl: null,
    role: 'member',
    tier: 'free',
    xp: 0,
    level: 1,
    streak: 0,
    joinedAt: '2026-01-01T00:00:00.000Z',
    email: 'ada@example.com',
    onboarded: true,
    business: { businessName: '', industry: '', audience: '', offer: '', stage: '', goals: '' },
    settings: { theme: 'system', emailNotifications: true, weeklyGoal: 5, interests: [], experience: '' },
    aiCredits: 25,
    ...overrides,
  };
}

export function makeConfig(overrides: Partial<PublicConfig> = {}): PublicConfig {
  return {
    registrationOpen: true,
    inviteOnly: false,
    features: { ai: false, billing: false },
    library: { tracks: 2, lessons: 10 },
    publicUrl: null,
    supportEmail: 'support@example.com',
    legal: { terms: false, privacy: false },
    ...overrides,
  };
}

/** Every provider the real app mounts, around a fresh query client. No realtime connection is opened. */
export function AppProviders({ children, client = createQueryClient() }: { children: ReactNode; client?: QueryClient }) {
  return (
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider connectRealtime={false}>{children}</AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export interface RenderAppOptions {
  /** URL to start at. Defaults to "/". */
  path?: string;
  /** Route pattern the element is mounted on, when it reads params: "/learn/:trackId". Defaults to "*". */
  route?: string;
  /** Extra routes, e.g. landing spots for navigation: [{ path: '/home', element: <p>home</p> }]. */
  routes?: RouteObject[];
}

/**
 * Renders an element inside the app's providers and a memory router. Mock the API first
 * (the AuthProvider asks for GET /api/auth/me on mount).
 */
export function renderApp(ui: ReactElement, { path = '/', route = '*', routes = [] }: RenderAppOptions = {}): RenderResult & { router: ReturnType<typeof createMemoryRouter> } {
  const router = createMemoryRouter([...routes, { path: route, element: ui }], { initialEntries: [path] });
  const result = render(
    <AppProviders>
      <RouterProvider router={router} />
    </AppProviders>,
  );
  return { ...result, router };
}
