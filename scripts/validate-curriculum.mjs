#!/usr/bin/env node
// Validates track curriculum files (content/curriculum/<track>.json).
//
//   node scripts/validate-curriculum.mjs            # every curriculum file that exists
//   node scripts/validate-curriculum.mjs offers     # one or more tracks by id
import { existsSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { validateFormerSlugs } from '../packages/content/index.mjs';
import { readCurriculum, readTracks } from '../packages/content/node.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const contentDir = join(root, 'content');
const { tracks } = readTracks(contentDir);
const trackIds = tracks.map((t) => t.id);

let targets = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const explicit = targets.length > 0;
if (!explicit) {
  const dir = join(contentDir, 'curriculum');
  targets = existsSync(dir)
    ? readdirSync(dir)
        .filter((f) => f.endsWith('.json'))
        .map((f) => f.replace(/\.json$/, ''))
        .sort()
    : [];
}

let bad = 0;
for (const id of targets) {
  if (!trackIds.includes(id)) {
    bad++;
    console.log(`✗ ${id}: not a track id from content/tracks.json`);
    continue;
  }
  const res = readCurriculum(contentDir, id);
  // Renamed lessons: the server only ignores a mistaken former slug, so this is where the author hears of it.
  if (res.exists && res.curriculum) res.errors.push(...validateFormerSlugs(JSON.parse(readFileSync(join(contentDir, 'curriculum', `${id}.json`), 'utf8'))));
  if (!res.exists) {
    bad++;
    console.log(`✗ ${id}: content/curriculum/${id}.json does not exist`);
  } else if (res.errors.length) {
    bad++;
    console.log(`✗ content/curriculum/${id}.json`);
    for (const e of res.errors) console.log(`    - ${e}`);
  } else {
    console.log(`✓ content/curriculum/${id}.json`);
  }
}
console.log(`\nchecked ${targets.length} curriculum file(s): ${targets.length - bad} valid, ${bad} with problems`);
if (bad) process.exitCode = 1;
