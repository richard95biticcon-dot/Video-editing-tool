// electron-builder configuration: installers for macOS, Windows and Linux.
//
//   npm run dist -w @guild/desktop            the community edition for the current platform, in apps/desktop/release/
//   npm run dist:mac | dist:win | dist:linux  one platform
//   npm run pack -w @guild/desktop            the unpacked app only (fast; for checking what ships)
//   npm run dist:local -w @guild/desktop      the local edition, in apps/desktop/release/local/ (see README.md)
//
// Which edition is packaged is whatever build.mjs compiled into dist/ (dist/build-info.json):
//
//   community   app.asar only: the compiled shell, a few kilobytes. No server, no web build, no lessons.
//   local       app.asar plus
//                 resources/server/    the server bundle (apps/server/dist/server.mjs): one file, no node_modules
//                 resources/web/       the built web app (apps/web/dist)
//                 resources/content/   the lesson library
//
// There are no native modules (SQLite is part of Electron's Node), so nothing is rebuilt per platform.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BUILD_INFO_FILE, createBuilderConfig, dropEmptyEnv, localEditionInputs, parseBuildInfo } from './packaging.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, '..', '..');

// A workflow passes a signing secret that does not exist as an empty string; electron-builder must not see it.
dropEmptyEnv(process.env);

// The product name lives in one place (packages/shared/src/brand.ts); read it instead of repeating it.
const brandSource = readFileSync(join(repo, 'packages', 'shared', 'src', 'brand.ts'), 'utf8');
const field = (name) => {
  const match = new RegExp(`${name}:\\s*'([^']+)'`).exec(brandSource);
  if (!match) throw new Error(`Could not read BRAND.${name} from packages/shared/src/brand.ts`);
  return match[1];
};

const infoFile = join(here, 'dist', BUILD_INFO_FILE);
if (!existsSync(infoFile)) throw new Error('The shell is not built. Run "node build.mjs" (or "npm run dist -w @guild/desktop") first.');
const build = parseBuildInfo(readFileSync(infoFile, 'utf8'));

if (build.edition === 'local') {
  for (const input of localEditionInputs(process.env)) {
    if (!existsSync(resolve(here, input.path))) {
      throw new Error(`The local edition embeds ${input.what}, which is missing (${resolve(here, input.path)}). Run "npm run build" in the repository root first.`);
    }
  }
}

export default createBuilderConfig({
  build,
  env: process.env,
  brand: { name: field('name'), legalName: field('legalName'), supportEmail: field('supportEmail') },
});
