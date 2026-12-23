// Bundles the server into one file, dist/server.mjs, that `npm start` and the desktop shell both run.
// Everything is inlined except Node's own modules, so the bundle needs no node_modules next to it.
import { rmSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = dirname(fileURLToPath(import.meta.url));
const outfile = join(root, 'dist', 'server.mjs');

rmSync(join(root, 'dist'), { recursive: true, force: true });

const result = await build({
  absWorkingDir: root,
  entryPoints: ['src/main.ts'],
  outfile,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  // No `packages: 'external'`: dependencies are bundled. Only node: builtins stay as imports.
  mainFields: ['module', 'main'],
  conditions: ['node', 'import'],
  define: { __GUILD_BUNDLED__: 'true' },
  // Some dependencies are CommonJS and call require() for Node builtins; give the ESM bundle a real one.
  banner: {
    js: "import { createRequire as __guildCreateRequire } from 'node:module';\nconst require = __guildCreateRequire(import.meta.url);",
  },
  legalComments: 'none',
  sourcemap: 'linked',
  sourcesContent: false,
  minify: false,
  logLevel: 'warning',
  metafile: true,
});

const external = new Set();
for (const output of Object.values(result.metafile.outputs)) {
  for (const imported of output.imports) if (imported.external) external.add(imported.path);
}
const notBuiltin = [...external].filter((name) => !name.startsWith('node:'));
if (notBuiltin.length > 0) {
  console.error(`The bundle still imports packages that would be missing at runtime: ${notBuiltin.join(', ')}`);
  process.exit(1);
}

console.log(`Built dist/server.mjs (${(statSync(outfile).size / 1024).toFixed(0)} kB)`);
