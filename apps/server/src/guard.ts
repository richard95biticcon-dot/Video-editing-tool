/** Decides who may talk to the server. It only listens on this computer, but every web page opened here could reach it too. */
import { CLIENT_HEADER } from '@cutroom/core';
import type { IncomingMessage } from 'node:http';
import { ServerError } from './contracts';

/** Under "npm run dev" Vite serves the page and passes requests on with its own address. At any other time that port belongs to nobody, and whoever stands there is a stranger. */
export const DEV_PORT = 5173;
export const ownPorts = (port: number, dev = false): number[] => (dev ? [port, DEV_PORT] : [port]);
const NAMES = ['localhost', '127.0.0.1', '[::1]'];

/** For programs on this computer, which show a token. A web page can never pass: browsers always say where a request comes from. */
export function checkProgram({ headers }: Pick<IncomingMessage, 'headers'>, port: number): void {
  const known = NAMES.some((name) => headers.host?.toLowerCase() === `${name}:${port}`);
  if (!known || headers.origin || headers['sec-fetch-site']) throw new ServerError('forbidden', 'This address is not for web pages.', undefined, 403);
}

/** An address as the routes read it, so that no other spelling of one gets past. */
function pathOf(url: string): string {
  try {
    return decodeURIComponent(url.replace(/[?#].*$/s, ''));
  } catch {
    return '/api';
  }
}

/** Throws unless the request comes from the app itself. */
export function checkSender({ method = 'GET', url = '/', headers }: Pick<IncomingMessage, 'method' | 'url' | 'headers'>, ports: number[], isUpgrade = false): void {
  const hosts = NAMES.flatMap((name) => ports.map((port) => `${name}:${port}`));
  const refuse = (what: string) => {
    throw new ServerError('forbidden', what, `Open Cutroom at http://localhost:${ports[0]}.`, 403);
  };
  // A foreign site can point its own name at this computer, but the browser still says which name it used.
  if (!hosts.includes(headers.host?.toLowerCase() ?? '')) refuse('Cutroom only answers under its own address.');
  const changes = isUpgrade || (method !== 'GET' && method !== 'HEAD');
  if ((changes || headers.origin) && !hosts.some((host) => headers.origin === `http://${host}`)) refuse('Only the Cutroom page itself may do this.');
  // Browsers cannot add headers when they open a socket; there the origin has to do.
  if (changes && !isUpgrade && !headers[CLIENT_HEADER]) refuse('Only the Cutroom page itself may do this.');
  // Links to the app may come from anywhere. Its data is only for the app.
  const site = headers['sec-fetch-site'];
  if (site && site !== 'same-origin' && site !== 'none' && /^\/(api|media)(\/|$)/.test(pathOf(url))) refuse('Only the Cutroom page itself may do this.');
}

export const COMMON_HEADERS = {
  'x-content-type-options': 'nosniff',
  'cross-origin-resource-policy': 'same-origin',
  'referrer-policy': 'same-origin',
  'x-frame-options': 'DENY',
  // For the app's own recording window. No page inside this one gets any of them.
  'permissions-policy': 'camera=(self), microphone=(self), display-capture=(self)',
};

/** Media can be a drawing with scripts inside, so nothing in it may run when someone opens it on its own. */
export const MEDIA_POLICY = "default-src 'none'; style-src 'unsafe-inline'; sandbox";

/** A page that was made to be shown to others, opened from here to see what they will see: it may run, but it counts as a stranger to the app. */
export const SHOWN_POLICY = 'sandbox allow-scripts allow-downloads allow-modals';

/** Where the speech and face models are downloaded from. */
const MODELS = ['https://storage.googleapis.com', 'https://huggingface.co', 'https://cdn-lfs.huggingface.co', 'https://*.hf.co'];

export function pagePolicy(port: number): string {
  return [
    "default-src 'self'",
    "script-src 'self' blob: 'wasm-unsafe-eval'",
    "worker-src 'self' blob:",
    "style-src 'self' 'unsafe-inline'",
    // Stock previews, product pictures and voice samples come straight from their sites.
    "img-src 'self' blob: data: https:",
    "media-src 'self' blob: data: https:",
    "font-src 'self' blob: data:",
    `connect-src 'self' blob: data: ${NAMES.slice(0, 2).map((name) => `ws://${name}:${port}`).join(' ')} ${MODELS.join(' ')}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}
