#!/usr/bin/env node
// Prints how much of the lesson library exists and is valid.
//
//   node scripts/content-stats.mjs            # table
//   node scripts/content-stats.mjs --json     # machine-readable (includes missing / invalid slugs per module)
//   node scripts/content-stats.mjs --gaps     # only tracks/modules that still need work
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LESSONS_PER_TRACK, plannedLessons } from '../packages/content/index.mjs';
import { listLessonFiles, readCurriculum, readLesson, readTracks } from '../packages/content/node.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const contentDir = join(root, 'content');
const asJson = process.argv.includes('--json');
const gapsOnly = process.argv.includes('--gaps');

const { tracks } = readTracks(contentDir);
const trackIds = tracks.map((t) => t.id);
const rows = [];
let totalWords = 0;

for (const track of tracks) {
  const cur = readCurriculum(contentDir, track.id);
  const planned = cur.curriculum ? plannedLessons(cur.curriculum) : [];
  const files = listLessonFiles(contentDir, track.id);
  /** @type {Record<string, { valid: boolean, words: number }>} */
  const bySlug = {};
  for (const file of files) {
    const slug = file.replace(/\\/g, '/').split('/').pop()?.replace(/\.md$/, '') ?? '';
    try {
      const res = readLesson(file, { trackIds, curriculum: cur.curriculum ?? undefined });
      bySlug[slug] = { valid: res.errors.length === 0, words: res.lesson.wordCount };
    } catch {
      bySlug[slug] = { valid: false, words: 0 };
    }
  }
  const valid = Object.values(bySlug).filter((l) => l.valid);
  const words = valid.reduce((n, l) => n + l.words, 0);
  totalWords += words;
  /** @type {Record<number, { missing: string[], invalid: string[] }>} */
  const gaps = {};
  for (const l of planned) {
    const state = bySlug[l.slug];
    if (state?.valid) continue;
    gaps[l.module] ??= { missing: [], invalid: [] };
    (state ? gaps[l.module].invalid : gaps[l.module].missing).push(l.slug);
  }
  const plannedSlugs = new Set(planned.map((l) => l.slug));
  rows.push({
    id: track.id,
    curriculum: cur.curriculum ? 'ok' : cur.exists ? 'invalid' : 'missing',
    planned: planned.length,
    files: files.length,
    valid: valid.length,
    invalid: files.length - valid.length,
    unplanned: cur.curriculum ? Object.keys(bySlug).filter((s) => !plannedSlugs.has(s)) : [],
    words,
    gaps,
  });
}

const totals = {
  tracks: rows.length,
  curricula: rows.filter((r) => r.curriculum === 'ok').length,
  target: rows.length * LESSONS_PER_TRACK,
  planned: rows.reduce((n, r) => n + r.planned, 0),
  files: rows.reduce((n, r) => n + r.files, 0),
  valid: rows.reduce((n, r) => n + r.valid, 0),
  invalid: rows.reduce((n, r) => n + r.invalid, 0),
  words: totalWords,
};

if (asJson) {
  console.log(JSON.stringify({ totals, tracks: rows }, null, 2));
} else {
  const shown = gapsOnly ? rows.filter((r) => r.curriculum !== 'ok' || r.valid < LESSONS_PER_TRACK) : rows;
  console.log('track'.padEnd(28), 'curriculum'.padEnd(11), 'valid'.padStart(6), 'invalid'.padStart(8), 'words'.padStart(9), ' gaps (module: missing+invalid)');
  for (const r of shown) {
    const gaps = Object.entries(r.gaps)
      .map(([mod, g]) => `m${mod}:${g.missing.length}+${g.invalid.length}`)
      .join(' ');
    console.log(
      r.id.padEnd(28),
      r.curriculum.padEnd(11),
      `${r.valid}/${LESSONS_PER_TRACK}`.padStart(6),
      String(r.invalid).padStart(8),
      String(r.words).padStart(9),
      ` ${gaps}${r.unplanned.length ? ` unplanned:${r.unplanned.join(',')}` : ''}`,
    );
  }
  console.log(
    `\n${totals.valid} valid lessons of ${totals.target} targeted (${totals.curricula}/${totals.tracks} curricula ready, ${totals.invalid} invalid files, ${totals.words.toLocaleString('en-US')} words)`,
  );
}
