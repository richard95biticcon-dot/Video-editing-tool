import { afterEach, describe, expect, it, vi } from 'vitest';
import { eventStream, fail } from '@/test/utils.tsx';
import { RealtimeClient, decodeRealtimeEvent } from './realtime.ts';

/** A stream the test feeds by hand and can end at will. */
function controlledStream() {
  const encoder = new TextEncoder();
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      controller = c;
    },
  });
  return {
    response: new Response(body, { status: 200, headers: { 'Content-Type': 'text/event-stream' } }),
    send: (type: string, data: unknown) => controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type, data })}\n\n`)),
    end: () => controller.close(),
  };
}

const flush = () => vi.advanceTimersByTimeAsync(0);

describe('decodeRealtimeEvent', () => {
  it('reads the server frame { type, data }', () => {
    expect(decodeRealtimeEvent('message', '{"type":"notification.new","data":{"id":"n1"}}')).toEqual({ type: 'notification.new', data: { id: 'n1' } });
  });

  it('also accepts a named SSE event with a bare payload, and ignores anything else', () => {
    expect(decodeRealtimeEvent('xp.gained', '{"amount":10}')).toEqual({ type: 'xp.gained', data: { amount: 10 } });
    expect(decodeRealtimeEvent('message', 'hello')).toBeNull();
    expect(decodeRealtimeEvent('message', '{"no":"type"}')).toBeNull();
  });
});

describe('RealtimeClient', () => {
  let client: RealtimeClient | null = null;
  afterEach(() => {
    client?.stop();
    client = null;
  });

  it('opens one stream with the client header and delivers messages by type, namespace and wildcard', async () => {
    vi.useFakeTimers();
    const stream = controlledStream();
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(stream.response);
    vi.stubGlobal('fetch', fetchMock);

    client = new RealtimeClient();
    const exact = vi.fn();
    const namespace = vi.fn();
    const all = vi.fn();
    client.subscribe('notification.new', exact);
    client.subscribe('message.*', namespace);
    const offAll = client.subscribe('*', all);

    client.start();
    client.start();
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('/api/stream');
    expect(new Headers(init?.headers).get('X-Guild-Client')).toBe('web');
    expect(new Headers(init?.headers).get('Accept')).toBe('text/event-stream');
    expect(init?.credentials).toBe('include');
    expect(client.getStatus()).toBe('open');

    stream.send('notification.new', { id: 'n1' });
    stream.send('message.new', { id: 'm1' });
    await flush();
    expect(exact).toHaveBeenCalledTimes(1);
    expect(exact).toHaveBeenCalledWith({ id: 'n1' }, { type: 'notification.new', data: { id: 'n1' } });
    expect(namespace).toHaveBeenCalledTimes(1);
    expect(namespace.mock.calls[0]?.[0]).toEqual({ id: 'm1' });
    expect(all).toHaveBeenCalledTimes(2);

    offAll();
    stream.send('message.read', {});
    await flush();
    expect(all).toHaveBeenCalledTimes(2);
    expect(namespace).toHaveBeenCalledTimes(2);
  });

  it('keeps delivering when one handler throws', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    client = new RealtimeClient();
    const good = vi.fn();
    client.subscribe('x', () => {
      throw new Error('handler bug');
    });
    client.subscribe('x', good);
    client.dispatch({ type: 'x', data: 1 });
    expect(good).toHaveBeenCalledWith(1, { type: 'x', data: 1 });
    expect(error).toHaveBeenCalled();
  });

  it('reconnects with backoff after the stream drops and tells listeners so they can refetch', async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const first = controlledStream();
    const second = controlledStream();
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(first.response)
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(second.response);
    vi.stubGlobal('fetch', fetchMock);

    client = new RealtimeClient();
    const onReconnect = vi.fn();
    const statuses: string[] = [];
    client.onReconnect(onReconnect);
    client.subscribeStatus(() => statuses.push(client?.getStatus() ?? ''));
    client.start();
    await flush();
    expect(client.getStatus()).toBe('open');

    first.end();
    await flush();
    expect(client.getStatus()).toBe('reconnecting');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // First retry after 0.5-1s: it fails, so the next one waits 1-2s.
    await vi.advanceTimersByTimeAsync(500);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(999);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    await flush();
    expect(client.getStatus()).toBe('open');
    expect(onReconnect).toHaveBeenCalledTimes(1);
    expect(statuses).toEqual(['connecting', 'open', 'reconnecting', 'open']);
  });

  it('does not fight other tabs for a stream: a background tab that was replaced waits until it is looked at', async () => {
    vi.useFakeTimers();
    const first = controlledStream();
    const second = controlledStream();
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(first.response).mockResolvedValueOnce(second.response);
    vi.stubGlobal('fetch', fetchMock);
    // The member is working in another tab: this one is in the background.
    const focused = vi.spyOn(document, 'hasFocus').mockReturnValue(false);

    client = new RealtimeClient();
    const onReconnect = vi.fn();
    const seen: string[] = [];
    client.onReconnect(onReconnect);
    client.subscribe('*', (_data, message) => void seen.push(message.type));
    client.start();
    await flush();
    expect(client.getStatus()).toBe('open');

    // The member opened one tab too many: the server gives this tab's stream to the new one.
    first.send('stream.replaced', {});
    first.end();
    await flush();
    expect(client.getStatus()).toBe('idle');
    expect(seen).not.toContain('stream.replaced');
    // Reconnecting now would only close the next tab's stream, which would reconnect in turn, without end.
    await vi.advanceTimersByTimeAsync(120_000);
    window.dispatchEvent(new Event('online'));
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // The member comes back to this tab: it connects again and tells its listeners to catch up.
    focused.mockReturnValue(true);
    window.dispatchEvent(new Event('focus'));
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(client.getStatus()).toBe('open');
    expect(onReconnect).toHaveBeenCalledTimes(1);
  });

  it('reconnects as usual when the tab in use is the one that was replaced', async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const first = controlledStream();
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(first.response).mockResolvedValue(controlledStream().response);
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(document, 'hasFocus').mockReturnValue(true);

    client = new RealtimeClient();
    client.start();
    await flush();
    first.send('stream.replaced', {});
    first.end();
    await flush();
    expect(client.getStatus()).toBe('reconnecting');
    await vi.advanceTimersByTimeAsync(1000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('gives up when the server says the session is gone, until started again', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(fail(401, 'unauthorized', 'Sign in to continue'));
    vi.stubGlobal('fetch', fetchMock);
    client = new RealtimeClient();
    client.start();
    await flush();
    expect(client.getStatus()).toBe('idle');
    await vi.advanceTimersByTimeAsync(120_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fetchMock.mockResolvedValue(eventStream([]));
    client.start();
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('stops reconnecting once stopped', async () => {
    vi.useFakeTimers();
    const stream = controlledStream();
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(stream.response);
    vi.stubGlobal('fetch', fetchMock);
    client = new RealtimeClient();
    client.start();
    await flush();
    client.stop();
    expect(client.getStatus()).toBe('idle');
    expect((fetchMock.mock.calls[0]?.[1]?.signal as AbortSignal).aborted).toBe(true);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
