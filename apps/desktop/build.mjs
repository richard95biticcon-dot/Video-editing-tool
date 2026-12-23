// Compiles the desktop shell into dist/:
//
//   dist/main.mjs              the main process (ES module, runs in Electron's Node)
//   dist/preload.cjs           preload of the product window          (sandboxed preloads must be CommonJS)
//   dist/connect-preload.cjs   preload of the connection window
//   dist/shell/                the shell's own pages: connect.html, error.html, starting.html, scripts and styles
//   dist/icon.png              window icon (Windows, Linux)
//
// Only the shell is built here. The product itself (apps/server/dist/server.mjs, apps/web/dist) is built by
// "npm run build" in the repository root and picked up at run time (src/main/paths.ts).
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = dirname(fileURLToPath(import.meta.url));
const dist = join(root, 'dist');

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

console.log('Built the desktop shell into dist/');
