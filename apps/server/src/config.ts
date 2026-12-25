import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Config, Hosted } from './contracts';
import { findTools } from './locate';

export const ROOT = fileURLToPath(new URL('../../..', import.meta.url));
export const DEFAULT_PORT = 4317;
export const DEFAULT_DATA = join(ROOT, 'data');

/** Shorter ones can be guessed by somebody who has time. */
const LEAST_PASSWORD = 12;

/** Whoever puts it on the web says so, and it does not start there without a door. */
function readHosted(env: NodeJS.ProcessEnv): Hosted | undefined {
  if (!env.CUTROOM_HOSTED && !env.CUTROOM_PUBLIC_URL) return undefined;
  const origins = [env.CUTROOM_PUBLIC_URL, env.RENDER_EXTERNAL_URL].flatMap((text) => {
    if (!text?.trim()) return [];
    const url = URL.canParse(text.trim()) ? new URL(text.trim()) : null;
    // Browsers keep passwords, cameras and video encoders away from pages without https, except on the own computer.
    if (!url || (url.protocol !== 'https:' && !(url.protocol === 'http:' && url.hostname === 'localhost'))) throw new Error(`"${text}" cannot be the address of Cutroom. Set CUTROOM_PUBLIC_URL to the whole address, for example https://cutroom.example.com`);
    return [url.origin];
  });
  if (!origins.length) throw new Error('Cutroom does not know its address on the web. Set CUTROOM_PUBLIC_URL to it, for example https://cutroom.example.com');
  const password = env.CUTROOM_PASSWORD?.trim() ?? '';
  if (password.length < LEAST_PASSWORD) throw new Error(`Cutroom does not start on the web without a good password. Set CUTROOM_PASSWORD to one with at least ${LEAST_PASSWORD} characters.`);
  return { origins: [...new Set(origins)], password };
}

export function readConfig(env: NodeJS.ProcessEnv = process.env, args: readonly string[] = process.argv): Config {
  const webDir = join(ROOT, 'apps/web/dist');
  const hosted = readHosted(env);
  // Hosting services say in PORT where they expect a program.
  const port = Number(env.CUTROOM_PORT || (hosted && env.PORT) || DEFAULT_PORT);
  if (!Number.isInteger(port) || port < 0 || port > 65_535) throw new Error(`CUTROOM_PORT is "${env.CUTROOM_PORT}", which is not a port number. Use one between 1024 and 65535.`);
  return {
    host: hosted ? '0.0.0.0' : '127.0.0.1',
    port,
    dataDir: env.CUTROOM_DATA ? resolve(env.CUTROOM_DATA.replace(/^~(?=$|[\\/])/, homedir())) : DEFAULT_DATA,
    webDir: existsSync(join(webDir, 'index.html')) ? webDir : null,
    dev: !hosted && args.includes('--dev'),
    ...(hosted ? { hosted } : {}),
    ...findTools(env),
    version: (JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { version: string }).version,
  };
}
