/** Shows files where they lie: in the Finder, the Explorer, or whatever opens folders on this computer. */
import { spawn } from 'node:child_process';
import { dirname } from 'node:path';
import { ServerError } from './contracts';

interface Asked {
  program: string;
  args: string[];
  /** The words go out as they are, and what the program answers says nothing. */
  raw?: true;
}

/** A folder is opened, a file is picked out in its folder. Null where there is no screen to open anything on. */
export function fileManager(path: string, folder: boolean, system: string = process.platform, env: NodeJS.ProcessEnv = process.env): Asked | null {
  if (system === 'darwin') return { program: '/usr/bin/open', args: folder ? [path] : ['-R', path] };
  // It wants the quotes around the path alone, and reports a failure when all went well.
  if (system === 'win32') return { program: `${env.SystemRoot ?? 'C:\\Windows'}\\explorer.exe`, args: [folder ? `"${path}"` : `/select,"${path}"`], raw: true };
  return env.DISPLAY || env.WAYLAND_DISPLAY ? { program: 'xdg-open', args: [folder ? path : dirname(path)] } : null;
}

/** By then a program that stays open has done what it was asked. */
const PATIENCE_MS = 2_000;

export type Reveal = (path: string, folder: boolean) => Promise<void>;

export const reveal: Reveal = (path, folder) => new Promise((resolve, reject) => {
  const fail = () => reject(new ServerError('unsupported', 'No folder can be opened on this computer from here.', `Go there yourself: ${path}`, 500));
  const asked = fileManager(path, folder);
  if (!asked) return fail();
  const timer = setTimeout(resolve, PATIENCE_MS);
  const child = spawn(asked.program, asked.args, { stdio: 'ignore', detached: true, windowsVerbatimArguments: !!asked.raw });
  child.on('error', fail).on('exit', (code) => {
    clearTimeout(timer);
    if (code && !asked.raw) fail();
    else resolve();
  }).unref();
});
