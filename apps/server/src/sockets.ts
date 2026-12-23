/** The sockets: news for every open window, which also answers calls from outside there, and the frames of exports and films. */
import type { ServerEvent, WindowMessage } from '@cutroom/core';
import type { Server } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocketServer, type WebSocket } from 'ws';
import { toServerError } from './errors';
import { checkSender, ownPorts } from './guard';
import type { Desk } from './outside/desk';
import type { MediaServices } from './services';

/** Room for one uncompressed frame of the largest size that can be exported. */
const MAX_MESSAGE = 256 << 20;
/** A window that has fallen this far behind is cut off. It connects again and loads everything afresh. */
const MAX_BEHIND = 64 << 20;

export function openSockets(server: Server, { config, events, exporter, films }: MediaServices, desk: Desk, port: () => number): { close(): void } {
  const sockets = new WebSocketServer({ noServer: true, perMessageDeflate: false, maxPayload: MAX_MESSAGE });

  const tell = (socket: WebSocket) => {
    const send = (event: ServerEvent) => {
      if (socket.bufferedAmount > MAX_BEHIND) socket.terminate();
      else socket.send(JSON.stringify(event));
    };
    send({ type: 'hello', version: config.version });
    const leave = events.subscribe(send);
    const seat = desk.join(send);
    socket.on('message', (data) => {
      try {
        seat.hear(JSON.parse(String(data)) as WindowMessage);
      } catch (error) {
        console.error('A window said something that could not be read:', error);
      }
    });
    socket.on('close', () => {
      leave();
      seat.leave();
    }).on('error', () => socket.terminate());
  };

  server.on('upgrade', (request, socket: Duplex, head) => {
    socket.on('error', () => socket.destroy());
    const { pathname, searchParams } = new URL(request.url ?? '/', 'http://localhost');
    const jobId = /^\/api\/exports\/([\w-]+)\/frames$/.exec(pathname)?.[1];
    const [, projectId, key] = /^\/api\/projects\/([\w-]+)\/films\/([\w-]+)$/.exec(pathname) ?? [];
    try {
      checkSender(request, ownPorts(port(), config.dev), true);
    } catch (error) {
      return decline(socket, 403, toServerError(error).message);
    }
    if (pathname === '/api/events') sockets.handleUpgrade(request, socket, head, tell);
    else if (jobId) sockets.handleUpgrade(request, socket, head, (ws) => void exporter.frames(jobId, ws, Number(searchParams.get('from') ?? 0), searchParams.get('hand') ?? ''));
    else if (projectId && key) sockets.handleUpgrade(request, socket, head, (ws) => void films.take(projectId, key, Object.fromEntries(searchParams), ws));
    else decline(socket, 404, 'There is no such socket.');
  });

  return {
    close() {
      for (const socket of sockets.clients) socket.close(1001);
      sockets.close();
    },
  };
}

function decline(socket: Duplex, status: 403 | 404, message: string): void {
  const body = JSON.stringify({ error: { code: status === 403 ? 'forbidden' : 'not_found', message } });
  socket.end(`HTTP/1.1 ${status} ${status === 403 ? 'Forbidden' : 'Not Found'}\r\nconnection: close\r\ncontent-type: application/json\r\ncontent-length: ${Buffer.byteLength(body)}\r\n\r\n${body}`);
}
