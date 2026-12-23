import { useEffect, useRef, useSyncExternalStore } from 'react';
import type { RealtimeMessage } from '@guild/shared';
import { ApiError, openStream, readServerSentEvents } from './api.ts';

/**
 * Realtime: one shared connection to GET /api/stream for the whole app.
 *
 * The stream is read with fetch (not EventSource) so it carries the same headers as every other
 * request: the client header and, in native shells, the bearer token. The AuthProvider starts it
 * when a member signs in and stops it when they sign out; it reconnects by itself with backoff.
 *
 *   useRealtime<NotificationPayload>('notification.new', (data) => { ... });
 *   useRealtime('message.*', () => queryClient.invalidateQueries({ queryKey: ['messaging'] }));
 */

export type RealtimeStatus = 'idle' | 'connecting' | 'open' | 'reconnecting';
export type RealtimeHandler<T = unknown> = (data: T, message: RealtimeMessage<T>) => void;

const STREAM_PATH = '/stream';
const BASE_DELAY_MS = 1000;
const MAX_DELAY_MS = 30_000;
/** A connection that lived this long is considered healthy: the next failure starts backoff from scratch. */
const STABLE_AFTER_MS = 10_000;
/** No bytes (not even a keep-alive comment) for this long means the connection is dead. */
const SILENCE_TIMEOUT_MS = 90_000;

function matches(pattern: string, type: string): boolean {
  if (pattern === '*' || pattern === type) return true;
  return pattern.endsWith('.*') && type.startsWith(pattern.slice(0, -1));
}

function isMessage(value: unknown): value is RealtimeMessage {
  return typeof value === 'object' && value !== null && typeof (value as { type?: unknown }).type === 'string';
}

/** Accepts both wire shapes: `data: {"type","data"}` and `event: <type>` + `data: <payload>`. */
export function decodeRealtimeEvent(event: string, raw: string): RealtimeMessage | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    parsed = raw;
  }
  if (isMessage(parsed)) return { type: parsed.type, data: parsed.data };
  if (event && event !== 'message') return { type: event, data: parsed };
  return null;
}

export class RealtimeClient {
  private status: RealtimeStatus = 'idle';
  private wanted = false;
  private controller: AbortController | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private silenceTimer: ReturnType<typeof setTimeout> | null = null;
  private attempt = 0;
  private everOpened = false;
  private readonly handlers = new Map<string, Set<RealtimeHandler>>();
  private readonly statusListeners = new Set<() => void>();
  private readonly reconnectListeners = new Set<() => void>();

  /** Open the connection (idempotent). */
  start(): void {
    if (this.wanted) return;
    this.wanted = true;
    this.attempt = 0;
    this.everOpened = false;
    window.addEventListener('online', this.handleOnline);
    void this.connect();
  }

  /** Close the connection and stop reconnecting (idempotent). Subscriptions are kept. */
  stop(): void {
    if (!this.wanted) return;
    this.wanted = false;
    window.removeEventListener('online', this.handleOnline);
    this.clearTimers();
    this.controller?.abort();
    this.controller = null;
    this.setStatus('idle');
  }

  getStatus = (): RealtimeStatus => this.status;

  subscribeStatus = (listener: () => void): (() => void) => {
    this.statusListeners.add(listener);
    return () => this.statusListeners.delete(listener);
  };

  /**
   * Listen for messages. `type` is an exact type ("notification.new"), a namespace ("message.*")
   * or "*" for everything. Returns an unsubscribe function.
   */
  subscribe<T = unknown>(type: string, handler: RealtimeHandler<T>): () => void {
    const set = this.handlers.get(type) ?? new Set<RealtimeHandler>();
    this.handlers.set(type, set);
    set.add(handler as RealtimeHandler);
    return () => {
      set.delete(handler as RealtimeHandler);
      if (set.size === 0) this.handlers.delete(type);
    };
  }

  /** Runs after the connection comes back from a drop: events may have been missed, so refetch. */
  onReconnect(listener: () => void): () => void {
    this.reconnectListeners.add(listener);
    return () => this.reconnectListeners.delete(listener);
  }

  /** Delivers a message to subscribers. Public so tests and optimistic UI can inject messages. */
  dispatch(message: RealtimeMessage): void {
    for (const [pattern, set] of this.handlers) {
      if (!matches(pattern, message.type)) continue;
      for (const handler of [...set]) {
        try {
          handler(message.data, message);
        } catch (error) {
          console.error(`Realtime handler for "${pattern}" failed`, error);
        }
      }
    }
  }

  private setStatus(next: RealtimeStatus): void {
    if (this.status === next) return;
    this.status = next;
    this.statusListeners.forEach((listener) => listener());
  }

  private clearTimers(): void {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    if (this.silenceTimer) clearTimeout(this.silenceTimer);
    this.retryTimer = null;
    this.silenceTimer = null;
  }

  private readonly handleOnline = (): void => {
    if (!this.wanted || this.status === 'open' || this.status === 'connecting') return;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    void this.connect();
  };

  private armSilenceTimer(controller: AbortController): void {
    if (this.silenceTimer) clearTimeout(this.silenceTimer);
    this.silenceTimer = setTimeout(() => controller.abort(), SILENCE_TIMEOUT_MS);
  }

  private async connect(): Promise<void> {
    if (!this.wanted) return;
    const controller = new AbortController();
    this.controller = controller;
    this.setStatus(this.everOpened || this.attempt > 0 ? 'reconnecting' : 'connecting');

    let openedAt = 0;
    try {
      const response = await openStream(STREAM_PATH, { signal: controller.signal });
      openedAt = Date.now();
      const wasReconnect = this.everOpened;
      this.everOpened = true;
      this.setStatus('open');
      if (wasReconnect) this.reconnectListeners.forEach((listener) => listener());

      this.armSilenceTimer(controller);
      for await (const event of readServerSentEvents(response, () => this.armSilenceTimer(controller))) {
        const message = decodeRealtimeEvent(event.event, event.data);
        if (message) this.dispatch(message);
      }
    } catch (error) {
      // Signed out (or the session expired): reconnecting cannot succeed until the next sign-in.
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
        this.stop();
        return;
      }
    } finally {
      if (this.silenceTimer) clearTimeout(this.silenceTimer);
      this.silenceTimer = null;
    }

    if (!this.wanted || this.controller !== controller) return;
    this.controller = null;
    if (openedAt && Date.now() - openedAt >= STABLE_AFTER_MS) this.attempt = 0;
    this.scheduleReconnect();
  }

  private scheduleReconnect(): void {
    this.setStatus('reconnecting');
    // Offline: the `online` listener reconnects immediately, no need to spin.
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    const ceiling = Math.min(MAX_DELAY_MS, BASE_DELAY_MS * 2 ** this.attempt);
    const delay = ceiling / 2 + Math.random() * (ceiling / 2);
    this.attempt += 1;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      void this.connect();
    }, delay);
  }
}

/** The shared connection. */
export const realtime = new RealtimeClient();

/**
 * Subscribe a component to realtime messages. The handler may change every render without
 * resubscribing; only a change of `type` does.
 */
export function useRealtime<T = unknown>(type: string, handler: RealtimeHandler<T>): void {
  const latest = useRef(handler);
  useEffect(() => {
    latest.current = handler;
  });
  useEffect(() => realtime.subscribe<T>(type, (data, message) => latest.current(data, message)), [type]);
}

/** Run a callback when the stream reconnects after a drop (typically: invalidate queries). */
export function useRealtimeReconnect(callback: () => void): void {
  const latest = useRef(callback);
  useEffect(() => {
    latest.current = callback;
  });
  useEffect(() => realtime.onReconnect(() => latest.current()), []);
}

export function useRealtimeStatus(): RealtimeStatus {
  return useSyncExternalStore(realtime.subscribeStatus, realtime.getStatus, () => 'idle' as const);
}
