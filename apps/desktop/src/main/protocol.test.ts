import { describe, expect, it, vi } from 'vitest';

// protocol.ts registers the scheme with Electron; only its request forwarding is under test here.
vi.mock('electron', () => ({ protocol: { registerSchemesAsPrivileged: vi.fn() } }));

const { forwardToLocalServer } = await import('./protocol.ts');

const TARGET = 'http://127.0.0.1:49731';

function upstream(response: Response) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchImpl = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    return response;
  }) as typeof fetch;
  return { calls, fetchImpl };
}

describe('forwardToLocalServer', () => {
  it('passes a page request to the local server, path and query intact', async () => {
    const { calls, fetchImpl } = upstream(new Response('<html></html>', { headers: { 'content-type': 'text/html', 'content-security-policy': "default-src 'self'" } }));
    const response = await forwardToLocalServer(new Request('app://guild/learn/offers?tab=quiz', { headers: { accept: 'text/html' } }), TARGET, fetchImpl);

    expect(calls[0]?.url).toBe(`${TARGET}/learn/offers?tab=quiz`);
    expect(calls[0]?.init.method).toBe('GET');
    expect(calls[0]?.init.redirect).toBe('manual');
    expect(calls[0]?.init.body).toBeUndefined();
    const sent = new Headers(calls[0]?.init.headers);
    expect(sent.get('accept')).toBe('text/html');
    expect(sent.get('accept-encoding')).toBe('identity');
    expect(sent.has('origin')).toBe(false);

    expect(response.status).toBe(200);
    expect(response.headers.get('content-security-policy')).toBe("default-src 'self'");
    expect(await response.text()).toBe('<html></html>');
  });

  it('forwards a write with its body, its credentials and the app origin', async () => {
    const { calls, fetchImpl } = upstream(new Response('{"ok":true}', { status: 201, headers: { 'content-type': 'application/json' } }));
    const request = new Request('app://guild/api/community/posts', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer token-1', 'x-guild-client': 'web', connection: 'keep-alive' },
      body: JSON.stringify({ title: 'Hello' }),
    });
    const response = await forwardToLocalServer(request, TARGET, fetchImpl);

    const sent = new Headers(calls[0]?.init.headers);
    expect(sent.get('authorization')).toBe('Bearer token-1');
    expect(sent.get('x-guild-client')).toBe('web');
    expect(sent.get('origin')).toBe('app://guild');
    expect(sent.has('connection')).toBe(false);
    expect(sent.has('host')).toBe(false);
    expect(new TextDecoder().decode(calls[0]?.init.body as ArrayBuffer)).toBe('{"title":"Hello"}');
    expect(response.status).toBe(201);
  });

  it('keeps an Origin header the page sent', async () => {
    const { calls, fetchImpl } = upstream(new Response('{}'));
    await forwardToLocalServer(new Request('app://guild/api/x', { method: 'DELETE', headers: { origin: 'https://elsewhere.test' } }), TARGET, fetchImpl);
    expect(new Headers(calls[0]?.init.headers).get('origin')).toBe('https://elsewhere.test');
  });

  it('never hands cookies or connection headers to the window', async () => {
    const { fetchImpl } = upstream(
      new Response('{}', { headers: { 'set-cookie': 'guild_session=abc; HttpOnly', 'content-length': '2', 'content-encoding': 'identity', 'cache-control': 'no-store' } }),
    );
    const response = await forwardToLocalServer(new Request('app://guild/api/auth/login', { method: 'POST', body: '{}' }), TARGET, fetchImpl);
    expect(response.headers.has('set-cookie')).toBe(false);
    expect(response.headers.has('content-length')).toBe(false);
    expect(response.headers.has('content-encoding')).toBe(false);
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it('streams the body as it arrives', async () => {
    const encoder = new TextEncoder();
    let push: (chunk: string) => void = () => undefined;
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        push = (chunk) => controller.enqueue(encoder.encode(chunk));
      },
    });
    const { fetchImpl } = upstream(new Response(body, { headers: { 'content-type': 'text/event-stream' } }));
    const response = await forwardToLocalServer(new Request('app://guild/api/stream'), TARGET, fetchImpl);
    const reader = response.body!.getReader();
    push('data: {"type":"stream.ready"}\n\n');
    expect(new TextDecoder().decode((await reader.read()).value)).toContain('stream.ready');
    push('data: {"type":"me.updated"}\n\n');
    expect(new TextDecoder().decode((await reader.read()).value)).toContain('me.updated');
    await reader.cancel();
  });

  it('answers bodiless statuses without a body', async () => {
    const { fetchImpl } = upstream(new Response(null, { status: 304, headers: { etag: 'W/"1"' } }));
    const response = await forwardToLocalServer(new Request('app://guild/assets/index.js', { headers: { 'if-none-match': 'W/"1"' } }), TARGET, fetchImpl);
    expect(response.status).toBe(304);
    expect(response.body).toBeNull();
    expect(response.headers.get('etag')).toBe('W/"1"');
  });
});
