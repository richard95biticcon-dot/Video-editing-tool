import { pathToFileURL } from 'node:url';
import { APP_ORIGIN } from './security.ts';
import { type Resources, missingResource } from './paths.ts';

/**
 * The part of the server bundle (apps/server/dist/server.mjs) this shell uses. Declared here instead of
 * imported from the server's sources so the desktop package type-checks on its own.
 */
interface RunningServer {
  port: number;
  url: string;
  stop(): Promise<void>;
  ctx: { content: { totals: { lessons: number; tracks: number } } };
}
interface ServerBundle {
  startServer(options: {
    port: number;
    host: string;
    standalone: boolean;
    registration: 'closed';
    env: 'production';
    dataDir: string;
    contentDir: string;
    webDist: string;
    publicUrl: string;
    processEnv: Record<string, string | undefined>;
    logSink: (level: string, line: string) => void;
  }): Promise<RunningServer>;
}

export interface LocalServer {
  /** e.g. "http://127.0.0.1:49731" */
  url: string;
  port: number;
  lessons: number;
  stop(): Promise<void>;
}

export interface LocalServerOptions {
  resources: Resources;
  packaged: boolean;
  /** Where the database, the generated secret and everything else the server keeps will live. */
  dataDir: string;
  log: (line: string) => void;
  env: Record<string, string | undefined>;
}

/** Variables the embedded server may read from the environment; everything else comes from the options below. */
const PASSED_ENV = ['ANTHROPIC_API_KEY', 'LOG_LEVEL'] as const;

/**
 * Local edition only (the community edition ships no server bundle and never calls this).
 * Starts the product's own server inside this process, for this computer only:
 *
 * - 127.0.0.1 and a port chosen by the operating system (nothing else on the machine has to be configured,
 *   and nothing is reachable from the network);
 * - `standalone`: the encryption secret is generated once and kept next to the database, cookies are not
 *   marked Secure;
 * - single user: registration is closed once the first account exists;
 * - the database in the user data folder, the bundled lesson library and web build as read-only resources.
 *
 * The same server bundle runs a hosted community; `node:sqlite` is part of Electron's Node, so there is no
 * native module to compile or ship.
 */
export async function startLocalServer(options: LocalServerOptions): Promise<LocalServer> {
  const missing = missingResource(options.resources, options.packaged);
  if (missing) throw new Error(missing);

  const bundle = (await import(pathToFileURL(options.resources.serverBundle).href)) as ServerBundle;
  if (typeof bundle.startServer !== 'function') throw new Error('The server bundle does not export startServer().');

  const processEnv: Record<string, string | undefined> = {};
  for (const name of PASSED_ENV) processEnv[name] = options.env[name];

  const running = await bundle.startServer({
    port: 0,
    host: '127.0.0.1',
    standalone: true,
    // One person, one computer: the first account can always be created (and administers the installation);
    // after that the server accepts no further sign-ups unless that person opens registration themselves.
    registration: 'closed',
    env: 'production',
    dataDir: options.dataDir,
    contentDir: options.resources.contentDir,
    webDist: options.resources.webDist,
    // What members "reach the server at": the window loads the app from this origin (see protocol.ts).
    publicUrl: APP_ORIGIN,
    processEnv,
    logSink: (_level, line) => options.log(line),
  });

  return {
    url: `http://127.0.0.1:${running.port}`,
    port: running.port,
    lessons: running.ctx.content.totals.lessons,
    stop: () => running.stop(),
  };
}
