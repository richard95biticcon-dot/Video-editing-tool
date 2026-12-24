/** Cutroom runs on Macs, whose disks take `Sounds` and `sounds` for the same name. On Linux nobody would notice until it does not start there. */
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const ROOT = join(import.meta.dirname, '../../..');
const NOT_OURS = new Set(['node_modules', 'dist', 'data']);
/** Imports leave these endings out, so `./Sounds` finds `sounds.ts` before `Sounds.tsx`. */
const ENDING = /\.(?:[cm]?[jt]s|[jt]sx|json)$/;

/** Which of these names in one folder are only told apart by capitals. */
function alike(names: string[]): string[] {
  const seen = new Map<string, string>();
  return names.filter((name) => {
    const plain = name.replace(ENDING, '');
    const before = seen.get(plain.toLowerCase());
    seen.set(plain.toLowerCase(), plain);
    return before !== undefined && before !== plain;
  });
}

it('has no two files or folders that a Mac would take for one another', () => {
  expect(alike(['Sounds.tsx', 'sounds.ts', 'sounds.module.css', 'Mixer.tsx', 'Mixer.test.ts', 'mixer'])).toEqual(['sounds.ts', 'mixer']);
  const found: string[] = [];
  const visit = (folder: string) => {
    const entries = readdirSync(join(ROOT, folder), { withFileTypes: true }).filter((e) => !NOT_OURS.has(e.name));
    found.push(...alike(entries.map((e) => e.name)).map((name) => join(folder, name)));
    for (const entry of entries) if (entry.isDirectory()) visit(join(folder, entry.name));
  };
  for (const folder of ['apps', 'packages', 'scripts', 'tools', 'docs']) visit(folder);
  expect(found).toEqual([]);
});
