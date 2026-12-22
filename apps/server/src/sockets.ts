/** The two sockets: news for every open window, and the frames of an export. */
import type { ServerEvent } from '@cutroom/core';
import type { Server } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocketServer, type WebSocket } from 'ws';
import { toServerError } from './errors';
import { checkSender } from './guard';
import type { MediaServices } from './services';

/** Room for one uncompressed frame of the largest size that can be exported. */
const MAX_MESSAGE = 256 << 20;
/** A window that has fallen this far behind is cut off. It connects again and loads everything afresh. */
const MAX_BEHIND = 64 << 20;

export function openSockets(server: Server, { config, events, exporter }: MediaServices, port: () => number): { close(): void } {
  const sockets = new WebSocketServer({ noServer: true, perMessageDeflate: false, maxPayload: MAX_MESSAGE });

  const tell = (socket: WebSocket) => {
    const send = (event: ServerEvent) => {
      if (socket.bufferedAmount > MAX_BEHIND) socket.terminate();
      else socket.send(JSON.stringify(event));
    };
    send({ type: 'hello', version: config.version });
    const leave = events.subscribe(send);
    socket.on('close', leave).on('error', () => socket.terminate());
  };

  server.on('upgrade', (request, socket: Duplex, head) => {
    socket.on('error', () => socket.destroy());
    const { pathname } = new URL(request.url ?? '/', 'http://localhost');
    const jobId = /^\/api\/exports\/([\w-]+)\/frames$/.exec(pathname)?.[1];
    try {
      checkSender(request, port(), true);
    } catch (error) {
      return decline(socket, 403, toServerError(error).message);
    }
    if (pathname === '/api/events') sockets.handleUpgrade(request, socket, head, tell);
    else if (jobId) sockets.handleUpgrade(request, socket, head, (ws) => exporter.frames(jobId, ws));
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
