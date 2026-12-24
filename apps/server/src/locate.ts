/** Finds ffmpeg and ffprobe: FFMPEG_PATH, then PATH, then the copy that came with npm install. */
import { accessSync, chmodSync, constants, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { delimiter, dirname, join } from 'node:path';

const WINDOWS = process.platform === 'win32';
/** Programs started from a dock or a service do not see the PATH of a terminal, so the usual places are tried too. */
const USUAL_PLACES = process.platform === 'darwin' ? ['/opt/homebrew/bin', '/usr/local/bin', '/opt/local/bin'] : [];

function runnable(path: string): string | null {
  try {
    accessSync(path, constants.X_OK);
    return statSync(path).isFile() ? path : null;
  } catch {
    return null;
  }
}

/** Accepts the program itself or the folder it is in, because people set FFMPEG_PATH to either. */
const from = (path: string | undefined, name: string): string | null => (path ? (runnable(path) ?? runnable(join(path, WINDOWS ? `${name}.exe` : name))) : null);

/** The programs for a Mac come without the right to be started. A script of their package gives it to them, and npm does not run such scripts everywhere. */
export function unlocked(path: string): string | null {
  if (!runnable(path)) chmodSync(path, 0o755);
  return runnable(path);
}

function bundled(name: 'ffmpeg' | 'ffprobe'): string | null {
  try {
    return unlocked((createRequire(import.meta.url)(`@${name}-installer/${name}`) as { path: string }).path);
  } catch {
    return null; // not installed, or no build for this system
  }
}

function locate(name: 'ffmpeg' | 'ffprobe', env: NodeJS.ProcessEnv): string {
  const folders = [...(env.PATH ?? env.Path ?? '').split(delimiter).filter(Boolean), ...USUAL_PLACES];
  for (const folder of folders) {
    const found = from(folder, name);
    if (found) return found;
  }
  return bundled(name) ?? '';
}

/** Empty strings when nothing was found; the server still starts and explains itself when media is imported. */
export function findTools(env: NodeJS.ProcessEnv = process.env): { ffmpeg: string; ffprobe: string } {
  const ffmpeg = from(env.FFMPEG_PATH, 'ffmpeg') ?? locate('ffmpeg', env);
  const beside = env.FFMPEG_PATH && from(dirname(ffmpeg), 'ffprobe');
  return { ffmpeg, ffprobe: from(env.FFPROBE_PATH, 'ffprobe') ?? (beside || locate('ffprobe', env)) };
}
