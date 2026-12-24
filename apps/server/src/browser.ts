import { execFile, spawn } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';

/** Runs a program to its end. What it printed, or null when it failed. */
export type Run = (program: string, args: string[]) => Promise<string | null>;
const runQuietly: Run = (program, args) => new Promise((done) => execFile(program, args, { timeout: 10_000 }, (error, out) => done(error ? null : out)));

/** Browsers that are built like Chrome, by their names on a Mac, and the one to rather have first. */
const LIKE_CHROME = ['com.google.Chrome', 'com.microsoft.edgemac', 'com.brave.Browser', 'company.thebrowser.Browser', 'com.vivaldi.Vivaldi', 'com.operasoftware.Opera', 'org.chromium.Chromium'];
const CHOICES = 'Library/Preferences/com.apple.LaunchServices/com.apple.launchservices.secure.plist';

/** Which program opens web pages on this Mac. Null when nobody has chosen one, and then it is Safari. */
async function chosenOnMac(run: Run, home: string): Promise<string | null> {
  try {
    const list = JSON.parse((await run('/usr/bin/plutil', ['-extract', 'LSHandlers', 'json', '-o', '-', join(home, CHOICES)])) ?? '[]') as { LSHandlerURLScheme?: string; LSHandlerRoleAll?: string }[];
    return list.find((h) => h.LSHandlerURLScheme === 'https')?.LSHandlerRoleAll?.toLowerCase() ?? null;
  } catch {
    return null;
  }
}

/** The app plays and exports with what Chrome and its relatives can do. A Mac opens Safari unless told otherwise, so one of those is asked first. */
export async function openOnMac(url: string, run: Run = runQuietly, home = homedir()): Promise<void> {
  const chosen = await chosenOnMac(run, home);
  if (!LIKE_CHROME.some((id) => id.toLowerCase() === chosen)) for (const id of LIKE_CHROME) if ((await run('/usr/bin/open', ['-b', id, url])) !== null) return;
  await run('/usr/bin/open', [url]);
}

/** Opens an address in the person's browser. Says whether there is one that could be asked. */
export function openBrowser(url: string): boolean {
  if (process.platform === 'darwin') {
    void openOnMac(url);
    return true;
  }
  const [program, args] = process.platform === 'win32' ? ['rundll32', ['url.dll,FileProtocolHandler', url]] as const : ['xdg-open', [url]] as const;
  if (program === 'xdg-open' && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) return false;
  spawn(program, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
  return true;
}
