import { describe, expect, it, vi } from 'vitest';
import { eventStream, fail, mockApi, ok, requestsTo } from '@/test/utils.tsx';
import { ApiError, api, apiUrl, errorMessage, fieldErrors, getApiBase, isApiError, onUnauthorized, readServerSentEvents, setApiBase, setAuthToken, usesBearerAuth } from './api.ts';

async function caught(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(ApiError);
    return error as ApiError;
  }
  throw new Error('Expected the request to fail');
}

describe('api envelope', () => {
  it('returns the data of a successful envelope', async () => {
    mockApi({ 'GET /api/things': ok({ id: 't1', name: 'Thing' }) });
    await expect(api.get<{ id: string }>('/things')).resolves.toEqual({ id: 't1', name: 'Thing' });
  });

  it('accepts paths with or without the /api prefix and a leading slash', async () => {
    const fetchMock = mockApi({ 'GET /api/things': ok(1) });
    await api.get('/things');
    await api.get('things');
    await api.get('/api/things');
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['/api/things', '/api/things', '/api/things']);
  });

  it('throws an ApiError carrying the code, message, details and status of a failure envelope', async () => {
    mockApi({ 'POST /api/things': fail(402, 'upgrade_required', 'This needs the pro plan', { requiredTier: 'pro' }) });
    const error = await caught(api.post('/things', { name: 'x' }));
    expect(error.code).toBe('upgrade_required');
    expect(error.message).toBe('This needs the pro plan');
    expect(error.details).toEqual({ requiredTier: 'pro' });
    expect(error.status).toBe(402);
    expect(error.transient).toBe(false);
    expect(isApiError(error, 'upgrade_required')).toBe(true);
    expect(isApiError(error, 'not_found')).toBe(false);
  });

  it('treats a failure envelope as a failure even when the HTTP status is 200', async () => {
    mockApi({ 'GET /api/things': new Response(JSON.stringify({ ok: false, error: { code: 'conflict', message: 'Taken' } }), { status: 200 }) });
    expect((await caught(api.get('/things'))).code).toBe('conflict');
  });

  it('reports a response that is not an envelope as invalid_response', async () => {
    mockApi({ 'GET /api/things': new Response('<html>Bad gateway</html>', { status: 502 }) });
    const error = await caught(api.get('/things'));
    expect(error.code).toBe('invalid_response');
    expect(error.status).toBe(502);
    expect(error.transient).toBe(true);
  });

  it('reports a failed fetch as a network error and keeps the cause', async () => {
    const cause = new TypeError('Failed to fetch');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(cause));
    const error = await caught(api.get('/things'));
    expect(error.code).toBe('network');
    expect(error.status).toBe(0);
    expect(error.cause).toBe(cause);
    expect(error.transient).toBe(true);
  });

  it('lets an aborted request reject with the AbortError itself', async () => {
    const abort = new DOMException('Aborted', 'AbortError');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(abort));
    await expect(api.get('/things')).rejects.toBe(abort);
  });

  it('resolves undefined for 204 No Content', async () => {
    mockApi({ 'DELETE /api/things/1': new Response(null, { status: 204 }) });
    await expect(api.delete('/things/1')).resolves.toBeUndefined();
  });

  it('gives a message that is safe to show for any thrown value', () => {
    expect(errorMessage(new ApiError('conflict', 'That handle is taken'))).toBe('That handle is taken');
    expect(errorMessage(new Error('TypeError: x is undefined'))).toBe('Something went wrong. Please try again.');
    expect(errorMessage('boom', 'Could not save')).toBe('Could not save');
  });
});

describe('api requests', () => {
  it('sends the client header, accepts JSON and includes credentials', async () => {
    const fetchMock = mockApi({ 'GET /api/things': ok([]) });
    await api.get('/things');
    const [request] = requestsTo(fetchMock, 'GET /api/things');
    expect(request?.headers.get('X-Guild-Client')).toBe('web');
    expect(request?.headers.get('Accept')).toBe('application/json');
    expect(request?.init.credentials).toBe('include');
    expect(request?.headers.has('Authorization')).toBe(false);
    expect(request?.headers.has('Content-Type')).toBe(false);
  });

  it('serialises a body as JSON with the right method and content type', async () => {
    const fetchMock = mockApi({
      'POST /api/things': ({ body }) => ok(body),
      'PATCH /api/things/1': ({ body }) => ok(body),
      'PUT /api/things/1': ({ body }) => ok(body),
    });
    await expect(api.post('/things', { name: 'New' })).resolves.toEqual({ name: 'New' });
    await api.patch('/things/1', { name: 'Edited' });
    await api.put('/things/1', { name: 'Replaced' });
    const [post] = requestsTo(fetchMock, 'POST /api/things');
    expect(post?.headers.get('Content-Type')).toBe('application/json');
    expect(post?.init.body).toBe('{"name":"New"}');
    expect(requestsTo(fetchMock, 'PATCH /api/things/1')).toHaveLength(1);
    expect(requestsTo(fetchMock, 'PUT /api/things/1')).toHaveLength(1);
  });

  it('passes FormData through untouched so the browser sets the multipart boundary', async () => {
    const fetchMock = mockApi({ 'POST /api/upload': ok({}) });
    const form = new FormData();
    form.set('file', new Blob(['x']), 'x.txt');
    await api.post('/upload', form);
    const init = fetchMock.mock.calls[0]?.[1];
    expect(init?.body).toBe(form);
    expect(new Headers(init?.headers).has('Content-Type')).toBe(false);
  });

  it('builds query strings, skipping empty values and repeating arrays', () => {
    expect(apiUrl('/learn/tracks', { category: 'offers', cursor: null, q: '', limit: 20, tag: ['a', 'b'], free: false, missing: undefined })).toBe(
      '/api/learn/tracks?category=offers&limit=20&tag=a&tag=b&free=false',
    );
  });

  it('sends the stored bearer token and never overrides an explicit Authorization header', async () => {
    const fetchMock = mockApi({ 'GET /api/things': ok(1) });
    setAuthToken('tok_123');
    await api.get('/things');
    await api.get('/things', { headers: { Authorization: 'Bearer other' } });
    setAuthToken(null);
    await api.get('/things');
    const requests = requestsTo(fetchMock, 'GET /api/things');
    expect(requests.map((r) => r.headers.get('Authorization'))).toEqual(['Bearer tok_123', 'Bearer other', null]);
  });

  it('uses bearer auth in native shells and on a cross-origin API, cookies otherwise', () => {
    expect(usesBearerAuth()).toBe(false);
    window.guildDesktop = { apiUrl: 'http://127.0.0.1:48211' };
    expect(usesBearerAuth()).toBe(true);
    delete window.guildDesktop;
    window.Capacitor = { isNativePlatform: () => true };
    expect(usesBearerAuth()).toBe(true);
    delete window.Capacitor;
    setApiBase('https://api.example.com');
    expect(usesBearerAuth()).toBe(true);
    setApiBase(null);
    expect(usesBearerAuth()).toBe(false);
  });

  it('takes the API origin from VITE_API_URL, and lets a native shell override it at runtime', async () => {
    expect(getApiBase()).toBe('');
    vi.stubEnv('VITE_API_URL', 'https://app.example.com/');
    expect(getApiBase()).toBe('https://app.example.com');
    expect(apiUrl('/auth/me')).toBe('https://app.example.com/api/auth/me');

    setApiBase('https://self-hosted.example.org/');
    expect(apiUrl('/auth/me')).toBe('https://self-hosted.example.org/api/auth/me');

    window.guildDesktop = { apiUrl: 'http://127.0.0.1:48211' };
    const fetchMock = mockApi({ 'GET /api/health': ok({ status: 'ok' }) });
    await api.get('/health');
    expect(fetchMock.mock.calls[0]?.[0]).toBe('http://127.0.0.1:48211/api/health');
  });
});

describe('unauthorized handling', () => {
  it('notifies listeners when a request outside /auth comes back 401', async () => {
    mockApi({
      'GET /api/community/posts': fail(401, 'unauthorized', 'Sign in to continue'),
      'GET /api/auth/me': fail(401, 'unauthorized', 'Sign in to continue'),
      'POST /api/auth/login': fail(401, 'unauthorized', 'Incorrect email or password'),
    });
    const listener = vi.fn();
    const off = onUnauthorized(listener);

    await caught(api.get('/auth/me'));
    await caught(api.post('/auth/login', {}));
    expect(listener).not.toHaveBeenCalled();

    await caught(api.get('/community/posts'));
    expect(listener).toHaveBeenCalledTimes(1);

    off();
    await caught(api.get('/community/posts'));
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe('fieldErrors', () => {
  it('maps zod issues to field names, keeping the first message per field', () => {
    const error = new ApiError('bad_request', 'email: Invalid email', {
      status: 400,
      details: [
        { path: ['email'], message: 'Invalid email' },
        { path: ['email'], message: 'Too long' },
        { path: ['business', 'offer'], message: 'Too long' },
        { path: [], message: 'Form-level problem' },
      ],
    });
    expect(fieldErrors(error)).toEqual({ email: 'Invalid email', 'business.offer': 'Too long' });
  });

  it('understands the { fields } map of a field conflict and zod flattened errors', () => {
    expect(fieldErrors(new ApiError('conflict', 'Taken', { details: { field: 'handle', fields: { handle: 'That handle is taken' } } }))).toEqual({
      handle: 'That handle is taken',
    });
    expect(fieldErrors(new ApiError('bad_request', 'Invalid', { details: { fieldErrors: { name: ['Required', 'Too short'] } } }))).toEqual({ name: 'Required' });
    expect(fieldErrors(new ApiError('bad_request', 'Invalid', { details: { issues: [{ path: ['name'], message: 'Required' }] } }))).toEqual({ name: 'Required' });
  });

  it('returns nothing for other errors', () => {
    expect(fieldErrors(new Error('nope'))).toEqual({});
    expect(fieldErrors(new ApiError('internal', 'Oops'))).toEqual({});
  });
});

describe('streaming', () => {
  it('parses server-sent events across chunk boundaries, comments and CRLF', async () => {
    const response = eventStream([': keep-alive\n\n', 'event: delta\ndata: {"text":"Hel', 'lo"}\n\n', 'data: line one\r\ndata: line two\r\nid: 7\r\n\r\n', 'data: last without blank line\n']);
    const events = [];
    const onActivity = vi.fn();
    for await (const event of readServerSentEvents(response, onActivity)) events.push(event);
    expect(events).toEqual([
      { event: 'delta', data: '{"text":"Hello"}', id: null },
      { event: 'message', data: 'line one\nline two', id: '7' },
      { event: 'message', data: 'last without blank line', id: '7' },
    ]);
    expect(onActivity).toHaveBeenCalled();
  });

  it('api.stream posts the body, asks for an event stream and yields parsed events', async () => {
    const fetchMock = mockApi({
      'POST /api/ai/chat': () => eventStream(['event: delta\ndata: {"text":"Hi"}\n\n', 'event: delta\ndata: {"text":" there"}\n\n', 'event: done\ndata: plain text\n\n']),
    });
    const events = [];
    for await (const event of api.stream<{ text: string }>('/ai/chat', { body: { message: 'Hello' } })) events.push(event);
    expect(events).toEqual([
      { event: 'delta', data: { text: 'Hi' } },
      { event: 'delta', data: { text: ' there' } },
      { event: 'done', data: 'plain text' },
    ]);
    const [request] = requestsTo(fetchMock, 'POST /api/ai/chat');
    expect(request?.headers.get('Accept')).toBe('text/event-stream');
    expect(request?.headers.get('X-Guild-Client')).toBe('web');
    expect(request?.body).toEqual({ message: 'Hello' });
  });

  it('api.stream throws an ApiError before the first event when the request is refused', async () => {
    mockApi({ 'POST /api/ai/chat': fail(402, 'insufficient_credits', 'You are out of AI credits') });
    const iterate = async () => {
      for await (const event of api.stream('/ai/chat', { body: {} })) void event;
    };
    const error = await caught(iterate());
    expect(error.code).toBe('insufficient_credits');
    expect(error.status).toBe(402);
  });

  it('api.stream turns an error event into an ApiError mid-stream', async () => {
    mockApi({
      'GET /api/ai/replay': () => eventStream(['event: delta\ndata: {"text":"Hi"}\n\n', 'event: error\ndata: {"code":"ai_error","message":"The model stopped responding"}\n\n']),
    });
    const seen: unknown[] = [];
    const iterate = async () => {
      for await (const event of api.stream('/ai/replay')) seen.push(event.data);
    };
    const error = await caught(iterate());
    expect(seen).toEqual([{ text: 'Hi' }]);
    expect(error.code).toBe('ai_error');
    expect(error.message).toBe('The model stopped responding');
  });
});
