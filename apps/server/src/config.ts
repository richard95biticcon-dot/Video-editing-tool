import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Config } from './contracts';
import { findTools } from './locate';

export const ROOT = fileURLToPath(new URL('../../..', import.meta.url));
export const DEFAULT_PORT = 4317;
export const DEFAULT_DATA = join(ROOT, 'data');

export function readConfig(env: NodeJS.ProcessEnv = process.env, args: readonly string[] = process.argv): Config {
  const webDir = join(ROOT, 'apps/web/dist');
  const port = Number(env.CUTROOM_PORT || DEFAULT_PORT);
  if (!Number.isInteger(port) || port < 0 || port > 65_535) throw new Error(`CUTROOM_PORT is "${env.CUTROOM_PORT}", which is not a port number. Use one between 1024 and 65535.`);
  return {
    host: '127.0.0.1',
    port,
    dataDir: env.CUTROOM_DATA ? resolve(env.CUTROOM_DATA.replace(/^~(?=$|[\\/])/, homedir())) : DEFAULT_DATA,
    webDir: existsSync(join(webDir, 'index.html')) ? webDir : null,
    dev: args.includes('--dev'),
    ...findTools(env),
    version: (JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { version: string }).version,
  };
}
