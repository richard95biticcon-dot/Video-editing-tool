import type { DomainEventName, DomainEvents } from '@guild/shared';
import type { Logger } from './logger.ts';

export type EventHandler<K extends DomainEventName> = (payload: DomainEvents[K]) => void | Promise<void>;

export interface EventBus {
  /** Subscribes to a domain event. Returns a function that removes the subscription. */
  on<K extends DomainEventName>(event: K, handler: EventHandler<K>): () => void;
  /**
   * Publishes a domain event. Handlers run immediately, in subscription order; synchronous handlers have
   * finished when emit returns. A handler that throws (or rejects) is logged and never affects the emitter
   * or the other handlers.
   */
  emit<K extends DomainEventName>(event: K, payload: DomainEvents[K]): void;
  /** Resolves once every asynchronous handler started so far has finished (useful in tests). */
  settled(): Promise<void>;
}

export function createEventBus(log: Logger): EventBus {
  const handlers = new Map<DomainEventName, Set<EventHandler<DomainEventName>>>();
  const pending = new Set<Promise<void>>();

  const report = (event: DomainEventName, err: unknown): void => {
    log.error(`Handler for "${event}" failed`, { error: err instanceof Error ? err : new Error(String(err)) });
  };

  return {
    on(event, handler) {
      let set = handlers.get(event);
      if (!set) {
        set = new Set();
        handlers.set(event, set);
      }
      const entry = handler as unknown as EventHandler<DomainEventName>;
      set.add(entry);
      return () => {
        set.delete(entry);
      };
    },
    emit(event, payload) {
      const set = handlers.get(event);
      if (!set) return;
      // Copy so a handler may subscribe or unsubscribe while the event is being delivered.
      for (const handler of [...set]) {
        try {
          const result = handler(payload);
          if (result instanceof Promise) {
            const tracked: Promise<void> = result
              .catch((err: unknown) => report(event, err))
              .finally(() => {
                pending.delete(tracked);
              });
            pending.add(tracked);
          }
        } catch (err) {
          report(event, err);
        }
      }
    },
    async settled() {
      while (pending.size > 0) await Promise.all([...pending]);
    },
  };
}
