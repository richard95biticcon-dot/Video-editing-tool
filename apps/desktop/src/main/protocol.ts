import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { type Session, protocol } from 'electron';
import { APP_ORIGIN, APP_SCHEME, SHELL_ORIGIN } from './security.ts';

/**
 * The app:// protocol.
 *
 *   app://guild/...   the product, in standalone mode. Every request is passed to the local server on
 *                     127.0.0.1:<random port>. The window never sees that port, so its origin is the same on
 *                     every launch and what the web app keeps in the browser profile (the session, the theme)
 *                     survives restarts. The server already trusts this origin (NATIVE_ORIGINS in its config).
 *   app://shell/...   the shell's own pages (connection window, "cannot connect" screen), read from disk.
 *
 * The scheme is registered as standard and secure, so the web app's Content-Security-Policy ('self'),
 * fetch, streams and storage behave exactly as they do on https.
 */
export function registerAppScheme(): void {
  protocol.registerSchemesAsPrivileged([
    { scheme: APP_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } },
  ]);
}

/** Headers that describe one hop of a connection and must not be copied to the next. */
const HOP_BY_HOP = ['connection', 'keep-alive', 'proxy-connection', 'transfer-encoding', 'upgrade', 'te', 'trailer', 'host', 'content-length'];
const NO_BODY_STATUS = new Set([101, 204, 205, 304]);

const SHELL_MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

/** The shell pages load nothing but their own files and talk to nobody: the preload bridge is their only way out. */
const SHELL_CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

const plain = (status: number, message: string): Response =>
  new Response(message, { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });

async function serveShellFile(shellDir: string, pathname: string): Promise<Response> {
  let relative: string;
  try {
    relative = decodeURIComponent(pathname);
  } catch {
    return plain(400, 'Bad request');
  }
  const root = normalize(shellDir);
  const file = normalize(join(root, relative));
  const type = SHELL_MIME[extname(file).toLowerCase()];
  if (!file.startsWith(root + sep) || relative.includes('\0') || !type) return plain(404, 'Not found');
  try {
    return new Response(await readFile(file), {
      status: 200,
      headers: { 'content-type': type, 'cache-control': 'no-store', 'content-security-policy': SHELL_CSP, 'x-content-type-options': 'nosniff' },
    });
  } catch {
    return plain(404, 'Not found');
  }
}

export async function forwardToLocalServer(request: Request, target: string, fetchImpl: typeof fetch = fetch): Promise<Response> {
  const url = new URL(request.url);
  const headers = new Headers(request.headers);
  for (const name of HOP_BY_HOP) headers.delete(name);
  // Loopback needs no compression, and an untouched body can be handed to the window as it arrives.
  headers.set('accept-encoding', 'identity');
  const method = request.method.toUpperCase();
  const hasBody = method !== 'GET' && method !== 'HEAD';
  // The server's CSRF check compares Origin with its list of trusted origins; make sure writes carry ours.
  if (hasBody && !headers.has('origin')) headers.set('origin', APP_ORIGIN);

  const upstream = await fetchImpl(target + url.pathname + url.search, {
    method,
    headers,
    body: hasBody ? await request.arrayBuffer() : undefined,
    redirect: 'manual',
    signal: request.signal,
  });

  const responseHeaders = new Headers(upstream.headers);
  for (const name of ['connection', 'keep-alive', 'transfer-encoding', 'content-encoding', 'content-length']) responseHeaders.delete(name);
  // Sessions in the desktop app are bearer tokens kept by the web app; cookies have no place on app://.
  responseHeaders.delete('set-cookie');
  return new Response(NO_BODY_STATUS.has(upstream.status) ? null : upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders,
  });
}

export interface AppProtocolOptions {
  /** Address of the local server, or null while it is not running (hosted mode, or still starting). */
  localServerUrl: () => string | null;
  /** Folder with the shell's own pages (dist/shell). */
  shellDir: string;
  onError: (message: string) => void;
}

export function handleAppProtocol(session: Session, options: AppProtocolOptions): void {
  const guildHost = new URL(APP_ORIGIN).host;
  const shellHost = new URL(SHELL_ORIGIN).host;

  session.protocol.handle(APP_SCHEME, async (request) => {
    const url = new URL(request.url);
    if (url.host === shellHost) return serveShellFile(options.shellDir, url.pathname);
    if (url.host !== guildHost) return plain(404, 'Not found');

    const target = options.localServerUrl();
    if (!target) return plain(503, 'The local server is not running.');
    try {
      return await forwardToLocalServer(request, target);
    } catch (error) {
      if (!request.signal.aborted) options.onError(`Request to the local server failed: ${error instanceof Error ? error.message : String(error)}`);
      return plain(502, 'The local server did not answer.');
    }
  });
}
