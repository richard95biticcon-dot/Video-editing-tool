import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import type { Plugin, ResolvedConfig } from 'vite';
import type { PrecacheEntry } from '../sw/rules.ts';

/**
 * Builds /sw.js after the web build has been written.
 *
 * The worker needs the exact list of files in the build (its precache manifest), so it cannot be an ordinary
 * chunk: this plugin waits for the output directory to be complete, lists it, and compiles
 * src/platform/sw/sw.ts into one classic script with that list inlined.
 *
 * - Content-hashed files under /assets/ are identified by their name; index.html and the few public files the
 *   shell needs carry a hash of their content as their revision.
 * - The worker's version is a hash of the manifest and of its own code, so an unchanged build produces a
 *   byte-identical sw.js (no pointless "new version" prompt) and any change produces a different one.
 * - Only the app shell is precached: scripts, styles and index.html. Fonts and images are cached on first use.
 */

/** Files outside /assets/ that the shell needs to start offline. */
const SHELL_FILES = new Set(['index.html', 'manifest.webmanifest', 'theme-init.js', 'favicon.svg', 'favicon.ico', 'icon-192.png']);

const ENTRY = fileURLToPath(new URL('../sw/sw.ts', import.meta.url));

async function listFiles(dir: string, base = dir): Promise<string[]> {
  const found: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...(await listFiles(path, base)));
    else if (entry.isFile()) found.push(relative(base, path).split(sep).join('/'));
  }
  return found;
}

const sha256 = (data: string | Uint8Array): string => createHash('sha256').update(data).digest('hex');

export async function precacheManifest(outDir: string): Promise<PrecacheEntry[]> {
  const entries: PrecacheEntry[] = [];
  for (const file of (await listFiles(outDir)).sort()) {
    if (file.startsWith('assets/')) {
      if (/\.(js|css)$/.test(file)) entries.push({ url: `/${file}`, revision: null });
    } else if (SHELL_FILES.has(file)) {
      entries.push({ url: `/${file}`, revision: sha256(await readFile(join(outDir, file))).slice(0, 16) });
    }
  }
  return entries;
}

export async function buildServiceWorker(outDir: string, options: { minify?: boolean } = {}): Promise<{ version: string; files: number; bytes: number }> {
  const precache = await precacheManifest(outDir);
  if (!precache.some((entry) => entry.url === '/index.html')) {
    throw new Error(`Cannot build the service worker: ${join(outDir, 'index.html')} does not exist`);
  }

  const compile = async (version: string): Promise<string> => {
    const result = await build({
      entryPoints: [ENTRY],
      bundle: true,
      write: false,
      format: 'iife',
      platform: 'browser',
      target: 'es2022',
      minify: options.minify ?? true,
      legalComments: 'none',
      define: {
        __GUILD_SW_VERSION__: JSON.stringify(version),
        __GUILD_SW_PRECACHE__: JSON.stringify(precache),
      },
      logLevel: 'warning',
    });
    const output = result.outputFiles[0];
    if (!output) throw new Error('esbuild produced no output for the service worker');
    return output.text;
  };

  // Hash the worker as compiled with a placeholder version, then compile again with the real one.
  const version = sha256(await compile('')).slice(0, 12);
  const code = `/* service worker ${version} */\n${await compile(version)}`;
  await writeFile(join(outDir, 'sw.js'), code);
  return { version, files: precache.length, bytes: Buffer.byteLength(code) };
}

export function serviceWorker(): Plugin {
  let config: ResolvedConfig;
  let failed = false;
  return {
    name: 'guild:service-worker',
    apply: 'build',
    enforce: 'post',
    configResolved(resolved) {
      config = resolved;
    },
    buildEnd(error) {
      failed = error !== undefined;
    },
    async closeBundle() {
      if (failed || config.build.ssr) return;
      const outDir = resolve(config.root, config.build.outDir);
      const built = await buildServiceWorker(outDir, { minify: config.build.minify !== false });
      config.logger.info(`service worker ${built.version}: ${built.files} files precached, sw.js ${(built.bytes / 1024).toFixed(1)} kB`);
    },
  };
}
