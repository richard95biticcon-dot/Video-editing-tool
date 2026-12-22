/** npm start: builds the web app when it is out of date, starts the server and opens the browser. */
import { spawn } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { INSTALL_FFMPEG, INSTALL_NODE, NODE_WANTED, ROOT, loadServer, nodeIsNewEnough, packagesAreInstalled } from './lib.mjs';

const DIST = join(ROOT, 'apps/web/dist/index.html');
/** Everything the built page depends on. */
const SOURCES = ['package-lock.json', 'apps/web/index.html', 'apps/web/vite.config.ts', 'apps/web/package.json', 'apps/web/src', 'apps/web/public', 'packages/core/src', 'packages/engine/src'];

function stop(message) {
  console.error(message);
  process.exit(1);
}

const changedAt = (path) => {
  const info = statSync(path, { throwIfNoEntry: false });
  if (!info) return 0;
  return info.isDirectory() ? Math.max(info.mtimeMs, ...readdirSync(path).map((name) => changedAt(join(path, name)))) : info.mtimeMs;
};

async function build() {
  console.log('Building the web app. This takes a moment and is only needed after an update.');
  const child = spawn(process.execPath, [join(ROOT, 'node_modules/vite/bin/vite.js'), 'build', join(ROOT, 'apps/web')], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (text) => (output += text));
  const code = await new Promise((done) => child.on('close', done).on('error', (error) => done(error.message)));
  if (code !== 0) stop(`${output}\nThe web app could not be built. If you changed nothing yourself, run "npm install" and try again.`);
}

/** The address is printed too, so it does not matter when no browser can be opened. */
function openBrowser(url) {
  const [program, args] = process.platform === 'darwin' ? ['open', [url]] : process.platform === 'win32' ? ['rundll32', ['url.dll,FileProtocolHandler', url]] : ['xdg-open', [url]];
  if (program === 'xdg-open' && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) return;
  spawn(program, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
}

if (!nodeIsNewEnough()) stop(`Cutroom needs Node.js ${NODE_WANTED} or newer, and this is ${process.versions.node}. ${INSTALL_NODE}`);
if (!packagesAreInstalled()) stop('Some parts are not installed yet. Run "npm install" first.');

async function start() {
  const { readConfig } = await loadServer('config.ts');
  const { checkAlone } = await loadServer('server.ts');
  const { main } = await loadServer('index.ts');
  const { ffmpeg, ffprobe, dataDir } = readConfig();
  // Before anything is built: a server that is running serves those very files.
  await checkAlone(dataDir);
  if (changedAt(DIST) < Math.max(...SOURCES.map((path) => changedAt(join(ROOT, path))))) await build();
  if (!ffmpeg || !ffprobe) console.warn(`ffmpeg was not found, so nothing can be imported or exported yet. ${INSTALL_FFMPEG}`);
  const url = await main({ findPort: true });
  console.log(`Cutroom is running at ${url}  (Ctrl+C stops it)`);
  return url;
}

const url = await start().catch((error) => {
  if (error.code !== 'running') stop([error.message, error.hint].filter(Boolean).join(' '));
  console.log(error.message);
  return error.url;
});
if (!process.argv.includes('--no-open') && !process.env.CI) openBrowser(url);
