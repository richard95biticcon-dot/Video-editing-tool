// Builds the web app for the mobile shells into apps/mobile/www:
//
//   VITE_API_URL=https://guild.example.com npm run build:web -w @guild/mobile
//
// It is the normal production build of apps/web with two differences: the community's address is baked in
// (the shells are not served by that server, so "same origin" does not exist), and the output goes to www/
// so the server's own build in apps/web/dist is left alone.
import { spawnSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveApiUrl } from './api-url.mjs';

const mobile = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const web = resolve(mobile, '..', 'web');
const out = join(mobile, 'www');

const api = resolveApiUrl(process.env.VITE_API_URL ?? process.env.GUILD_API_URL);
if (!api.ok) {
  console.error(api.message);
  process.exit(1);
}
if (api.cleartext) {
  console.warn(`Warning: ${api.url} is not encrypted. Use it for development only, and set GUILD_MOBILE_CLEARTEXT=1 for Android.`);
}

const vite = join(web, '..', '..', 'node_modules', 'vite', 'bin', 'vite.js');
const built = spawnSync(process.execPath, [vite, 'build', '--outDir', out, '--emptyOutDir'], {
  cwd: web,
  stdio: 'inherit',
  env: { ...process.env, VITE_API_URL: api.url },
});
if (built.status !== 0) process.exit(built.status ?? 1);
if (!existsSync(join(out, 'index.html'))) {
  console.error(`The build did not produce ${join(out, 'index.html')}.`);
  process.exit(1);
}

// The shells do not use the service worker (the app's files are already on the device).
rmSync(join(out, 'sw.js'), { force: true });

console.log(`\nMobile web build ready in apps/mobile/www, talking to ${api.url}.`);
console.log('Next: npx cap sync   (run from apps/mobile)');
