#!/usr/bin/env node
// Finds planned lessons that look like duplicates of each other across (or within) tracks.
//
//   node scripts/content-dupes.mjs               # pairs above the default threshold
//   node scripts/content-dupes.mjs --min 0.5     # lower the similarity threshold
//   node scripts/content-dupes.mjs --json
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { plannedLessons } from '../packages/content/index.mjs';
import { readCurriculum, readTracks } from '../packages/content/node.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const contentDir = join(root, 'content');
const args = process.argv.slice(2);
const asJson = args.includes('--json');
const min = args.includes('--min') ? Number(args[args.indexOf('--min') + 1]) : 0.55;

const STOP = new Set(
  'a an and are as at be before but by can do does for from how if in into is it its more most not of on or so than that the their them then this to up use using what when which who why will with without you your vs versus one two three four five every each any all no new'.split(
    ' ',
  ),
);
/** @param {string} w */
const stem = (w) => w.replace(/(?:ing|ers|er|ed|es|s)$/, '');
/** @param {string} text */
const tokens = (text) =>
  new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, ' ')
      .split(/[\s-]+/)
      .filter((w) => w.length > 2 && !STOP.has(w))
      .map(stem),
  );
/** @param {Set<string>} a @param {Set<string>} b */
const jaccard = (a, b) => {
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  const union = a.size + b.size - inter;
  return union ? inter / union : 0;
};

const { tracks } = readTracks(contentDir);
/** @type {{ track: string, slug: string, title: string, t: Set<string>, o: Set<string> }[]} */
const all = [];
for (const track of tracks) {
  const { curriculum } = readCurriculum(contentDir, track.id);
  if (!curriculum) continue;
  for (const l of plannedLessons(curriculum)) {
    all.push({ track: track.id, slug: l.slug, title: l.title, t: tokens(l.title), o: tokens(`${l.objective} ${l.upgrade}`) });
  }
}

const pairs = [];
for (let i = 0; i < all.length; i++) {
  for (let j = i + 1; j < all.length; j++) {
    const a = all[i];
    const b = all[j];
    const titleSim = jaccard(a.t, b.t);
    if (titleSim < 0.25 && a.slug !== b.slug) continue;
    const score = 0.6 * titleSim + 0.4 * jaccard(a.o, b.o);
    if (score >= min || a.slug === b.slug) {
      pairs.push({ score: Number(score.toFixed(2)), titleSim: Number(titleSim.toFixed(2)), sameSlug: a.slug === b.slug, a: `${a.track}/${a.slug}`, aTitle: a.title, b: `${b.track}/${b.slug}`, bTitle: b.title });
    }
  }
}
pairs.sort((x, y) => y.score - x.score);

if (asJson) {
  console.log(JSON.stringify({ lessons: all.length, pairs }, null, 2));
} else {
  for (const p of pairs) {
    console.log(`${p.score.toFixed(2)}${p.sameSlug ? ' (same slug)' : ''}\n   ${p.a}\n     "${p.aTitle}"\n   ${p.b}\n     "${p.bTitle}"`);
  }
  console.log(`\n${all.length} planned lessons compared; ${pairs.length} look-alike pair(s) at or above ${min}`);
}
