/** The whole server: both halves behind one address, the web app, and an orderly start and stop. */
import { createAdaptorServer, type HttpBindings } from '@hono/node-server';
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { statSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import type { Server } from 'node:http';
import { extname, join, sep } from 'node:path';
import { z } from 'zod';
import { createAi } from './ai';
import { openBrowser } from './browser';
import { ServerError, type Config, type SafeFetch } from './contracts';
import { notFound, toApiError, toServerError } from './errors';
import { COMMON_HEADERS, DEV_PORT, checkProgram, checkSender, ownOrigins, pagePolicy } from './guard';
import { Desk } from './outside/desk';
import { callOutside } from './outside/tools';
import { apiRoutes, fileRoutes } from './routes';
import { clientRoutes } from './clientRoutes';
import type { Reveal } from './reveal';
import { sendFile } from './serve';
import { createServices, type MediaServices } from './services';
import { shelfRoutes } from './shelfRoutes';
import { door, SignIn, whereTo } from './signin';
import { openSockets } from './sockets';

export interface RunningServer {
  services: MediaServices;
  port: number;
  url: string;
  close(): Promise<void>;
}

const MAX_JSON = 200 << 20;
const MAX_CALL = 4 << 20;
const outsideCall = z.object({ client: z.string().min(1).max(60), name: z.string().min(1).max(80), input: z.unknown() });
const PORTS_TO_TRY = 30;
const PAGE_TYPES: Record<string, string> = {
  html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json', map: 'application/json', svg: 'image/svg+xml', png: 'image/png',
  jpg: 'image/jpeg', webp: 'image/webp', ico: 'image/x-icon', woff2: 'font/woff2', ttf: 'font/ttf', wasm: 'application/wasm', webmanifest: 'application/manifest+json', txt: 'text/plain; charset=utf-8', wav: 'audio/wav', mp3: 'audio/mpeg', mp4: 'video/mp4',
};

export const addressOf = (port: number): string => `http://localhost:${port}`;

/** What tests replace: `fetch` stands for safeFetch, `openBrowser` for the person's browser, `reveal` for their file manager, `patienceMs` for how long a call from outside is held. */
interface Replaceable {
  fetch?: SafeFetch;
  openBrowser?: typeof openBrowser;
  reveal?: Reveal;
  patienceMs?: number;
}

/** `findPort` takes the next free port when the wanted one is in use. */
export async function startServer(config: Config, options: Replaceable & { findPort?: boolean } = {}): Promise<RunningServer> {
  const lock = await takeLock(config.dataDir);
  const services = await createServices(config, options);
  const ai = await createAi(services);
  const desk = await Desk.open(config, services.events, options.patienceMs);
  const signIn = config.hosted ? await SignIn.open(config.dataDir, config.hosted) : null;
  let port = config.port;
  const app = createApp(services, ai.routes, desk, options.openBrowser ?? openBrowser, () => port, signIn);
  // Uploads and exports take as long as they take, so requests as such have no time limit.
  const server = createAdaptorServer({ fetch: app.fetch, serverOptions: { requestTimeout: 0, keepAliveTimeout: 60_000 } }) as Server;
  const sockets = openSockets(server, services, desk, () => port, signIn);
  try {
    port = await listen(server, config, options.findPort ? PORTS_TO_TRY : 1);
    await lock.write(port);
    await services.open();
  } catch (error) {
    server.close();
    await services.close();
    throw error;
  }
  return {
    services,
    port,
    url: config.hosted?.origins[0] ?? addressOf(port),
    async close() {
      server.close();
      await services.close();
      sockets.close();
      server.closeAllConnections();
      await lock.release();
    },
  };
}

function createApp(services: MediaServices, ai: Hono, desk: Desk, openPage: typeof openBrowser, port: () => number, signIn: SignIn | null): Hono<{ Bindings: HttpBindings }> {
  const app = new Hono<{ Bindings: HttpBindings }>();
  const { config } = services;
  const origins = () => ownOrigins(config, port());
  const room = { desk, projects: services.projects, clients: services.clients, openBrowser: openPage, url: () => addressOf(config.webDir && !config.dev ? port() : DEV_PORT) };
  // Before the rules for the page: programs have their own.
  if (!signIn) app.post('/outside/call', bodyLimit({ maxSize: MAX_CALL }), async (c) => {
    checkProgram(c.env.incoming, port());
    desk.check(c.req.header('authorization'));
    const { client, name, input } = outsideCall.parse(await c.req.json());
    return c.json(await callOutside(room, client, name, input, c.req.raw.signal));
  });
  app.use(async (c, next) => {
    // Whoever runs the computer asks under any name whether the program is well, and learns nothing else.
    // The door is a plain form, which cannot send the header of the app. The browser still says where it comes from.
    if (!signIn || c.req.path !== '/api/health') checkSender(c.env.incoming, origins(), !!signIn && c.req.path === '/signin');
    await next();
  });
  app.use(async (c, next) => {
    await next();
    for (const [name, value] of Object.entries(COMMON_HEADERS)) c.res.headers.set(name, value);
    if (!c.res.headers.has('cache-control')) c.res.headers.set('cache-control', 'no-store');
    if (signIn) c.res.headers.set('strict-transport-security', 'max-age=31536000');
  });
  if (signIn) onTheWeb(app, signIn, config.version);
  const limit = bodyLimit({ maxSize: MAX_JSON, onError: () => { throw new ServerError('too_large', 'The request is too large.', undefined, 413); } });
  // Raw media is written to disk while it arrives and may be as large as it likes.
  app.use('/api/*', (c, next) => (c.req.header('content-type')?.includes('json') ? limit(c, next) : next()));
  app.route('/api', apiRoutes(services));
  app.route('/api', shelfRoutes(services));
  app.route('/api', clientRoutes(services));
  app.route('/api', ai);
  app.get('/api/outside', (c) => c.json(desk.status()));
  app.put('/api/outside', async (c) => c.json(await desk.turnOn(z.object({ on: z.boolean() }).parse(await c.req.json()).on)));
  app.route('/media', fileRoutes(services));
  app.get('*', (c) => page(c, config.webDir, origins()));
  app.notFound((c) => c.json({ error: toApiError(nothingAt(c)) }, 404));
  app.onError((error, c) => {
    const known = toServerError(error);
    if (known.code === 'internal') console.error(`${c.req.method} ${c.req.path} failed:`, error);
    for (const [name, value] of Object.entries(COMMON_HEADERS)) c.header(name, value);
    return c.json({ error: toApiError(known) }, known.status);
  });
  return app;
}

const MOST_PASSWORD = 8 << 10;
/** They name places on the disk of the computer that runs the server, and nobody sits there. */
const ON_THE_DISK = ['/api/projects/:id/assets/link', '/api/projects/:id/assets/look', '/api/projects/:id/assets/:assetId/relink', '/api/projects/:id/exports/show', '/api/exports/:jobId/show', '/api/outside'];

function onTheWeb(app: Hono<{ Bindings: HttpBindings }>, signIn: SignIn, version: string): void {
  app.get('/api/health', (c) => c.json({ app: 'cutroom', version: signIn.left(c.env.incoming) ? version : '', pid: process.pid }));
  app.post('/signin', bodyLimit({ maxSize: MOST_PASSWORD }), async (c) => {
    const { password, next } = await c.req.parseBody();
    const to = whereTo(typeof next === 'string' ? next : '/');
    try {
      signIn.check(typeof password === 'string' ? password.trim() : '');
    } catch (error) {
      if (error instanceof ServerError) return door(c, to, error);
      throw error;
    }
    c.header('set-cookie', signIn.fresh());
    return c.redirect(to, 303);
  });
  app.get('/signin', (c) => c.redirect('/', 303));
  app.use(signIn.guard());
  app.post('/api/signout', async (c) => {
    if (z.object({ everywhere: z.boolean() }).parse(await c.req.json()).everywhere) await signIn.lock();
    c.header('set-cookie', signIn.gone());
    return c.json({ ok: true });
  });
  for (const path of ON_THE_DISK) app.post(path, () => { throw notHere(); });
  app.put('/api/outside', () => { throw notHere(); });
}

const notHere = (): ServerError => new ServerError('unsupported', 'This copy of Cutroom runs on the web, so it cannot reach files and programs on your computer by itself.', 'Drop the files or the folder on the window, or choose them with "Import".', 422);

const nothingAt = (c: Context): ServerError => notFound(`${c.req.method} ${c.req.path}`, 'Reload the page. If that does not help, restart Cutroom.');

/** Files of the web app; every other address belongs to a view inside it. */
async function page(c: Context, webDir: string | null, origins: string[]): Promise<Response> {
  const { path } = c.req;
  if (/^\/(api|media)(\/|$)/.test(path)) throw nothingAt(c);
  if (!webDir) throw new ServerError('not_found', 'The web app has not been built.', `Run "npm start", or open http://localhost:${DEV_PORT} while "npm run dev" is running.`, 404);
  const wanted = join(webDir, readable(path));
  const isFile = wanted.startsWith(webDir + sep) && statSync(wanted, { throwIfNoEntry: false })?.isFile();
  if (!isFile && extname(path)) throw notFound(path);
  const file = isFile ? wanted : join(webDir, 'index.html');
  const mime = PAGE_TYPES[extname(file).slice(1).toLowerCase()] ?? 'application/octet-stream';
  // Vite puts a fingerprint into the names of everything under /assets.
  return sendFile(c, { path: file, mime, cache: isFile && path.startsWith('/assets/') ? 'immutable' : 'no-cache', headers: { 'content-security-policy': pagePolicy(origins) } });
}

/** An address with a broken escape such as "%zz", or with a null byte, cannot belong to a file. */
function readable(path: string): string {
  try {
    const text = decodeURIComponent(path);
    if (!text.includes('\0')) return text;
  } catch {}
  throw notFound(path);
}

async function listen(server: Server, { host, port }: Config, tries: number): Promise<number> {
  for (let next = port; ; next++) {
    const error = await new Promise<NodeJS.ErrnoException | null>((resolve) => {
      server.once('error', resolve);
      server.listen(next, host, () => {
        server.off('error', resolve);
        resolve(null);
      });
    });
    if (!error) return (server.address() as { port: number }).port;
    if (error.code !== 'EADDRINUSE' && error.code !== 'EACCES') throw error;
    if (next - port + 1 >= tries) throw new ServerError('port', `Port ${port} is used by another program.`, 'Close that program, or choose another port, for example CUTROOM_PORT=4400.', 503);
  }
}

/** Another server that already works on this data folder. */
export class AlreadyRunning extends ServerError {
  constructor(readonly url: string) {
    super('running', `Cutroom is already running at ${url}.`, 'Use that window, or stop it first.', 409);
  }
}

const lockOf = (dataDir: string): string => join(dataDir, 'server.lock');

/** Fails when a server is already at work on this folder: two of them would overwrite each other's projects. */
export async function checkAlone(dataDir: string): Promise<void> {
  const { pid, port } = await readFile(lockOf(dataDir), 'utf8').then((text) => JSON.parse(text) as { pid?: number; port?: number }).catch(() => ({ pid: 0, port: 0 }));
  if (!port) return;
  // After a crash the number may belong to any other program by now, so the server itself is asked.
  const answer = await fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(2_000) }).then((r) => r.json() as Promise<{ app?: string; pid?: number }>).catch(() => null);
  if (answer?.app === 'cutroom' && answer.pid === pid) throw new AlreadyRunning(addressOf(port));
}

async function takeLock(dataDir: string): Promise<{ write(port: number): Promise<void>; release(): Promise<void> }> {
  const path = lockOf(dataDir);
  await checkAlone(dataDir);
  await mkdir(dataDir, { recursive: true });
  return {
    write: (port) => writeFile(path, JSON.stringify({ pid: process.pid, port })),
    release: () => rm(path, { force: true }),
  };
}
