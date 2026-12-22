/**
 * Starts the app against the stand-in server, so screens can be tried without keys, cost or footage.
 *
 *   npm run standin                 http://127.0.0.1:5190
 *   npm run standin -- 4401 5201    a second copy beside it, on other ports
 */
import { spawn } from 'node:child_process';
import { createServer as listen } from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { makeMedia } from './media';

const here = dirname(fileURLToPath(import.meta.url));
const [port = 4390, webPort = 5190] = process.argv.slice(2).map(Number);

const free = await new Promise<boolean>((resolve) => {
  const probe = listen().once('error', () => resolve(false)).listen(port, '127.0.0.1', () => probe.close(() => resolve(true)));
});
if (!free) {
  console.error(`Port ${port} is taken by another program. Pick two free ones: npm run standin -- ${port + 1} ${webPort + 1}`);
  process.exit(1);
}
await makeMedia(join(here, '.work/media'));

// The computer's own Claude sign-in has no business in here.
const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('ANTHROPIC_')));
const server = spawn(process.execPath, ['--import', 'tsx', '--watch', '--watch-preserve-output', join(here, 'server.ts')], { stdio: 'inherit', env: { ...env, PORT: String(port) } });
process.on('exit', () => server.kill());
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => process.exit());

const target = `http://127.0.0.1:${port}`;
const root = join(here, '../../apps/web');
const web = await createServer({
  // Its own cache, so several copies and the real app can run side by side.
  root, configFile: join(root, 'vite.config.ts'), cacheDir: join(here, `.work/vite-${webPort}`), clearScreen: false,
  server: { port: webPort, strictPort: true, proxy: { '/api': { target, ws: true }, '/media': { target }, '/uploads': { target } } },
});
await web.listen();
console.log(`\nOpen one of these:
  http://127.0.0.1:${webPort}/p/prj_edit/edit
  http://127.0.0.1:${webPort}/p/prj_ad/ads
  http://127.0.0.1:${webPort}/p/prj_clip/clips\n`);
