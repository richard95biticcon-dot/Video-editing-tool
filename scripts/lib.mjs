/** Shared by start and doctor. Plain JavaScript with nothing installed needed, so that it can explain what is missing. */
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const OS = { darwin: 'mac', win32: 'windows' }[process.platform] ?? 'linux';
export const forThisSystem = (ways) => ways[OS];

export const NODE_WANTED = '22.12';
export const INSTALL_NODE = forThisSystem({
  mac: 'Install the current version from https://nodejs.org, or with Homebrew: brew install node',
  windows: 'Install the current version from https://nodejs.org, or with: winget install OpenJS.NodeJS.LTS',
  linux: 'Install the current version from https://nodejs.org, or with your version manager, for example: nvm install 22',
});
export const INSTALL_FFMPEG = forThisSystem({
  mac: 'Install it with Homebrew: brew install ffmpeg',
  windows: 'Install it with: winget install Gyan.FFmpeg  (then open a new terminal)',
  linux: 'Install it with your package manager, for example: sudo apt install ffmpeg',
});

export function nodeIsNewEnough(version = process.versions.node) {
  const [major, minor] = version.split('.').map(Number);
  const [wantedMajor, wantedMinor] = NODE_WANTED.split('.').map(Number);
  return major > wantedMajor || (major === wantedMajor && minor >= wantedMinor);
}

export const packagesAreInstalled = () => ['tsx', 'hono', 'vite'].every((name) => existsSync(join(ROOT, 'node_modules', name)));

/** Loads one of the server's TypeScript files. */
export async function loadServer(file) {
  const { register } = await import('tsx/esm/api');
  register();
  return import(pathToFileURL(join(ROOT, 'apps/server/src', file)).href);
}
