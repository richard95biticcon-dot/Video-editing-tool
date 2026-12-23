import { realpathSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import { type ServerType, serve } from '@hono/node-server';
import { BRAND } from '@guild/shared';
import { type CreateAppOptions, type GuildApp, createApp } from './app.ts';
import { ConfigError, loadDotEnv, webBuildExists } from './core/config.ts';

export { type CreateAppOptions, type GuildApp, createApp } from './app.ts';
export type { Config, ConfigOverrides } from './core/config.ts';
export type { Ctx } from './core/ctx.ts';

export interface RunningServer extends GuildApp {
  server: ServerType;
  /** the port actually bound (useful with `port: 0`) */
  port: number;
  /** where the server can be reached from this machine */
  url: string;
  /** Stops accepting connections, ends open streams and closes the database. */
  stop(): Promise<void>;
}

const SHUTDOWN_GRACE_MS = 10_000;

/**
 * Creates the app and starts listening. Resolves once the port is bound; rejects when it cannot be
 * (for example because the port is already in use). The desktop shell calls this directly.
 */
export function startServer(options: CreateAppOptions = {}): Promise<RunningServer> {
  const guild = createApp(options);
  const { config, log } = guild.ctx;

  return new Promise<RunningServer>((resolve, reject) => {
    let stopping: Promise<void> | null = null;
    let server: ServerType;

    const stop = (): Promise<void> => {
      stopping ??= (async () => {
        // 1. stop accepting connections, 2. end the long-lived streams, 3. let requests in flight finish
        // (up to the grace period), 4. only then close the database.
        const drained = new Promise<void>((done) => server.close(() => done()));
        guild.ctx.realtime.disconnectAll();
        // Keep-alive sockets become idle as their last response finishes; keep sweeping them until none are left.
        const closeIdle = (): void => {
          if ('closeIdleConnections' in server) server.closeIdleConnections();
        };
        closeIdle();
        const sweep = setInterval(closeIdle, 100);
        const force = setTimeout(() => {
          log.warn('Some connections did not close in time; closing them now');
          if ('closeAllConnections' in server) server.closeAllConnections();
        }, SHUTDOWN_GRACE_MS);
        await drained;
        clearInterval(sweep);
        clearTimeout(force);
        await guild.close();
      })();
      return stopping;
    };

    const onStartupError = (err: NodeJS.ErrnoException): void => {
      void guild.close();
      if (err.code === 'EADDRINUSE') {
        reject(new Error(`Port ${config.port} is already in use. Stop the other process or set PORT to a free port.`));
      } else {
        reject(err);
      }
    };

    server = serve({ fetch: guild.app.fetch, port: config.port, hostname: config.host }, (info: AddressInfo) => {
      server.off('error', onStartupError);
      server.on('error', (err) => log.error('HTTP server error', { error: err }));
      const displayHost = config.host === '0.0.0.0' || config.host === '::' ? 'localhost' : config.host;
      const url = `http://${displayHost.includes(':') ? `[${displayHost}]` : displayHost}:${info.port}`;
      log.info(`${BRAND.name} server v${config.version} listening on ${url}`, {
        env: config.env,
        lessons: guild.ctx.content.totals.lessons,
        tracks: guild.ctx.content.totals.tracks,
      });
      if (config.isProduction && !config.standalone && !config.publicUrlConfigured) {
        log.warn(
          'PUBLIC_URL is not set. Set it to the https:// address members use, otherwise browsers on that address ' +
            'may be refused when the server sits behind a proxy that rewrites the Host header.',
        );
      }
      if (config.isProduction && !config.standalone && config.trustProxy === 0 && config.publicUrl.startsWith('https://')) {
        // This server only speaks plain HTTP, so an https:// address means a proxy terminates TLS in front of it.
        log.warn(
          'PUBLIC_URL is an https:// address, so a proxy is in front of this server, but TRUST_PROXY is 0: every ' +
            'member is seen as the proxy and they all share one sign-in and sign-up rate limit. Set TRUST_PROXY to ' +
            'the number of proxies in front of the server (usually 1).',
        );
      }
      if (!webBuildExists(config)) {
        log.info(
          config.isProduction
            ? `No web build found at ${config.webDist}. Run "npm run build" to serve the app from this server.`
            : 'No web build found: the API is served here; use the Vite dev server (http://localhost:5173) for the app.',
        );
      }
      resolve({ ...guild, server, port: info.port, url, stop });
    });
    server.once('error', onStartupError);
    // Node closes an idle keep-alive connection after 5 seconds by default. A proxy in front keeps its upstream
    // connections for a minute or more and reuses them: a request sent just as Node closes one fails with a
    // reset, which the proxy does not retry for a POST. Outlive the proxy instead.
    if ('keepAliveTimeout' in server) {
      server.keepAliveTimeout = config.keepAliveTimeoutMs;
      server.headersTimeout = config.keepAliveTimeoutMs + 1000;
    }
  });
}

function isMainModule(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return realpathSync(entry) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

async function main(): Promise<void> {
  loadDotEnv();
  let running: RunningServer;
  try {
    running = await startServer();
  } catch (err) {
    if (err instanceof ConfigError) console.error(`Configuration error: ${err.message}`);
    else console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  }

  // A stray rejection in one feature (a fire-and-forget task that failed) must not take the server down for
  // every member: record it and keep serving. Genuine crashes (uncaught exceptions) still end the process.
  process.on('unhandledRejection', (reason) => {
    running.ctx.log.error('Unhandled promise rejection', { error: reason instanceof Error ? reason : new Error(String(reason)) });
  });

  let signals = 0;
  const shutdown = (signal: string): void => {
    signals += 1;
    if (signals > 1) process.exit(1);
    running.ctx.log.info(`${signal} received, shutting down`);
    running.stop().then(
      () => process.exit(0),
      (err: unknown) => {
        running.ctx.log.error('Shutdown failed', { error: err });
        process.exit(1);
      },
    );
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

// Start only when run directly (`node dist/server.mjs`, `tsx src/main.ts`), not when imported by Electron or a test.
if (isMainModule()) void main();
