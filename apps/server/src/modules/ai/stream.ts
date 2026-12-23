import type { Context } from 'hono';
import { streamSSE } from 'hono/streaming';
import type { Logger } from '../../core/index.ts';

/** What a streaming route writes to. */
export interface SseChannel {
  send(event: string, data: unknown): Promise<void>;
  /** Called when the client goes away (closed the page, pressed stop, or a proxy cut the connection). */
  onAbort(listener: () => void): void;
}

export interface SseOptions {
  /** how often a keep-alive comment is written while nothing else is */
  keepAliveMs: number;
  log: Logger;
  /** what the stream was doing, for the log line of a failure */
  what: string;
}

/**
 * A server-sent event response for a model request, which can be silent for a long time while the model
 * thinks. Two things keep it alive and moving behind a reverse proxy: a comment line every `keepAliveMs`, so
 * idle timeouts never see a quiet connection, and `X-Accel-Buffering: no`, so events are passed on as they are
 * written instead of in bursts.
 *
 * Nothing thrown by `run` reaches the response: a failure is logged here and the client gets one `error`
 * event with the same plain message as any other internal error, never the exception's own text.
 */
export function sseResponse(c: Context, options: SseOptions, run: (channel: SseChannel) => Promise<void>): Response {
  c.header('X-Accel-Buffering', 'no');
  return streamSSE(c, async (stream) => {
    const keepAlive = setInterval(() => void stream.write(': ping\n\n'), options.keepAliveMs);
    try {
      await run({
        send: (event, data) => stream.writeSSE({ event, data: JSON.stringify(data) }),
        onAbort: (listener) => stream.onAbort(listener),
      });
    } catch (error) {
      options.log.error(`${options.what} failed`, { error });
      await stream.writeSSE({ event: 'error', data: JSON.stringify({ code: 'internal', message: 'Something went wrong on our side. Please try again.' }) });
    } finally {
      clearInterval(keepAlive);
    }
  });
}
