import type { ServerEvent } from '@cutroom/core';
import type { Events } from './contracts';

/** Passes every change on to the open browser windows and to whoever else listens. */
export class EventHub implements Events {
  private readonly listeners = new Set<(event: ServerEvent) => void>();

  publish(event: ServerEvent): void {
    for (const listener of this.listeners) listener(event);
  }

  subscribe(listener: (event: ServerEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}
