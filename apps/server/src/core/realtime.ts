import type { RealtimeMessage } from '@guild/shared';
import type { Logger } from './logger.ts';

export interface Realtime {
  /** Sends a message to every open stream of one member. Members who are offline simply miss it. */
  publish(userId: string, message: RealtimeMessage): void;
  /** Sends a message to several members. */
  publishMany(userIds: Iterable<string>, message: RealtimeMessage): void;
  /** Sends a message to every connected member, or to those `filter` accepts. */
  broadcast(message: RealtimeMessage, filter?: (userId: string) => boolean): void;
  isOnline(userId: string): boolean;
  /** ids of the members with at least one open stream */
  onlineUserIds(): string[];
  /** number of open streams */
  connectionCount(): number;
  /** Closes every stream of one member (after sign-out everywhere or a suspension). */
  disconnect(userId: string): void;
  /** Closes every open stream (shutdown, maintenance). Clients reconnect on their own. */
  disconnectAll(): void;
}

export interface RealtimeHub extends Realtime {
  /** Opens a server-sent event stream for a member; the Response body stays open until the client leaves. */
  open(userId: string, signal?: AbortSignal): Response;
}

const HEARTBEAT_MS = 25_000;
const MAX_STREAMS_PER_USER = 6;
const encoder = new TextEncoder();

interface Client {
  userId: string;
  send(chunk: string): void;
  close(): void;
}

const frame = (message: RealtimeMessage): string => `data: ${JSON.stringify(message)}\n\n`;

export function createRealtimeHub(log: Logger, heartbeatMs: number = HEARTBEAT_MS): RealtimeHub {
  const clients = new Map<string, Set<Client>>();

  const deliver = (userId: string, chunk: string): void => {
    const set = clients.get(userId);
    if (!set) return;
    for (const client of [...set]) client.send(chunk);
  };

  const remove = (client: Client): void => {
    const set = clients.get(client.userId);
    if (!set) return;
    set.delete(client);
    if (set.size === 0) clients.delete(client.userId);
  };

  return {
    publish(userId, message) {
      deliver(userId, frame(message));
    },
    publishMany(userIds, message) {
      const chunk = frame(message);
      for (const userId of new Set(userIds)) deliver(userId, chunk);
    },
    broadcast(message, filter) {
      const chunk = frame(message);
      for (const userId of [...clients.keys()]) {
        if (!filter || filter(userId)) deliver(userId, chunk);
      }
    },
    isOnline: (userId) => clients.has(userId),
    onlineUserIds: () => [...clients.keys()],
    connectionCount() {
      let total = 0;
      for (const set of clients.values()) total += set.size;
      return total;
    },
    disconnect(userId) {
      for (const client of [...(clients.get(userId) ?? [])]) client.close();
    },
    disconnectAll() {
      for (const set of [...clients.values()]) for (const client of [...set]) client.close();
    },
    open(userId, signal) {
      let client: Client | null = null;
      let heartbeat: ReturnType<typeof setInterval> | null = null;

      const cleanup = (): void => {
        if (heartbeat) clearInterval(heartbeat);
        heartbeat = null;
        if (client) remove(client);
        client = null;
      };

      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          const self: Client = {
            userId,
            send(chunk) {
              try {
                controller.enqueue(encoder.encode(chunk));
              } catch {
                // The client went away between the write and the close notification.
                cleanup();
              }
            },
            close() {
              cleanup();
              try {
                controller.close();
              } catch {
                // already closed
              }
            },
          };
          client = self;

          let set = clients.get(userId);
          if (!set) {
            set = new Set();
            clients.set(userId, set);
          }
          // A member with many forgotten tabs must not hold unlimited connections: drop the oldest.
          while (set.size >= MAX_STREAMS_PER_USER) {
            const oldest = set.values().next().value;
            if (!oldest) break;
            oldest.close();
            set = clients.get(userId) ?? new Set();
            clients.set(userId, set);
          }
          set.add(self);

          self.send('retry: 5000\n\n');
          self.send(frame({ type: 'stream.ready', data: {} }));
          heartbeat = setInterval(() => self.send(': ping\n\n'), heartbeatMs);
          heartbeat.unref();
          signal?.addEventListener('abort', () => self.close(), { once: true });
          log.debug('stream opened', { userId, streams: set.size });
        },
        cancel() {
          cleanup();
          log.debug('stream closed', { userId });
        },
      });

      return new Response(stream, {
        status: 200,
        headers: {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no',
        },
      });
    },
  };
}
