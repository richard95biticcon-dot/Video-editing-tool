// Compiles the desktop shell into dist/:
//
//   node build.mjs                    the community edition: a client of a hosted community (what members install)
//   node build.mjs --edition=local    the local edition: runs the bundled server and library on this computer
//
//   GUILD_DESKTOP_SERVER_URL=https://guild.example.com   ties a community build to that community
//   GUILD_DESKTOP_EDITION=local                          the same as --edition=local
//
// The edition is compiled into the main process (src/main/edition.ts) and written to dist/build-info.json,
// which is what the packaging reads (electron-builder.config.mjs), so an installer always matches its code.
//
//   dist/main.mjs              the main process (ES module, runs in Electron's Node)
//   dist/preload.cjs           preload of the product window          (sandboxed preloads must be CommonJS)
//   dist/connect-preload.cjs   preload of the connection window
//   dist/shell/                the shell's own pages: connect.html, error.html, starting.html, scripts and styles
//   dist/icon.png              window icon (Windows, Linux)
//
// Only the shell is built here. The product itself (apps/server/dist/server.mjs, apps/web/dist) is built by
// "npm run build" in the repository root; only the local edition uses it (src/main/paths.ts).
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { BUILD_INFO_FILE, resolveBuildInfo } from './packaging.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const dist = join(root, 'dist');

/** The address rules the app itself applies (src/main/connection.ts), compiled on the fly so a build cannot accept an address the app would refuse. */
async function addressRules() {
  const compiled = await build({
    absWorkingDir: root,
    entryPoints: ['src/main/connection.ts'],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    target: 'node22',
    logLevel: 'warning',
  });
  return import(`data:text/javascript;base64,${Buffer.from(compiled.outputFiles[0].text).toString('base64')}`);
}

let info;
try {
  info = resolveBuildInfo({ env: process.env, argv: process.argv.slice(2), normalizeServerUrl: (await addressRules()).normalizeServerUrl });
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}

rmSync(dist, { recursive: true, force: true });
mkdirSync(join(dist, 'shell'), { recursive: true });

const common = {
  absWorkingDir: root,
  bundle: true,
  legalComments: 'none',
  logLevel: 'warning',
  sourcemap: false,
  minify: false,
};

await Promise.all([
  build({
    ...common,
    entryPoints: ['src/main/main.ts'],
    outfile: join(dist, 'main.mjs'),
    platform: 'node',
    format: 'esm',
    target: 'node22',
    external: ['electron'],
    define: { __GUILD_DESKTOP_BUILD__: JSON.stringify(info) },
  }),
  build({
    ...common,
    entryPoints: { preload: 'src/preload/preload.ts', 'connect-preload': 'src/preload/connect-preload.ts' },
    outdir: dist,
    outExtension: { '.js': '.cjs' },
    platform: 'node',
    format: 'cjs',
    target: 'node22',
    external: ['electron'],
  }),
  build({
    ...common,
    entryPoints: { connect: 'src/shell/connect.ts', error: 'src/shell/error.ts' },
    outdir: join(dist, 'shell'),
    platform: 'browser',
    format: 'iife',
    target: 'chrome130',
    minify: true,
  }),
]);

for (const file of ['connect.html', 'error.html', 'starting.html', 'shell.css']) cpSync(join(root, 'src', 'shell', file), join(dist, 'shell', file));
cpSync(join(root, 'resources', 'icons', '128x128.png'), join(dist, 'shell', 'icon.png'));
cpSync(join(root, 'resources', 'icons', '256x256.png'), join(dist, 'icon.png'));

writeFileSync(join(dist, BUILD_INFO_FILE), `${JSON.stringify(info, null, 2)}\n`);

console.log(
  info.edition === 'local'
    ? 'Built the desktop shell into dist/: LOCAL edition (bundled server and library, for your own use; do not hand it to members)'
    : `Built the desktop shell into dist/: community edition${info.serverUrl ? ` for ${info.serverUrl}` : ' (asks for the community address on first run)'}`,
);
