import type { ServerEvent, WindowMessage } from '@cutroom/core';
import { socketUrl } from './api';

type Listener = (event: ServerEvent) => void;

const listeners = new Set<Listener>();
let socket: WebSocket | null = null;
let attempts = 0;
let everConnected = false;
let onStatus: (connected: boolean, again: boolean) => void = () => {};

/** One socket for the whole app. `again` is true after a drop, when events may have been missed. */
export function connectEvents(status: typeof onStatus): void {
  onStatus = status;
  if (!socket) open();
}

function open(): void {
  socket = new WebSocket(socketUrl('/api/events'));
  socket.onopen = () => {
    attempts = 0;
    onStatus(true, everConnected);
    everConnected = true;
  };
  socket.onmessage = (message) => {
    const event = JSON.parse(String(message.data)) as ServerEvent;
    for (const listener of listeners) listener(event);
  };
  socket.onclose = () => {
    onStatus(false, false);
    setTimeout(open, Math.min(8000, 400 * 2 ** attempts++));
  };
}

export function onServerEvent(listener: Listener): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Without a connection it is lost. Whoever says something says it again on the next "hello". */
export function tellServer(message: WindowMessage): void {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
}
