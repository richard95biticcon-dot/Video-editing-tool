#!/usr/bin/env node
// Validates lesson markdown files.
//
//   node scripts/validate-lessons.mjs                      # every lesson
//   node scripts/validate-lessons.mjs offers               # one track (by id)
//   node scripts/validate-lessons.mjs content/lessons/offers/some-lesson.md [...more files]
//   flags: --quiet (only print failures + summary), --missing (also list planned lessons that have no file yet)
import { existsSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { plannedLessons } from '../packages/content/index.mjs';
import { listLessonFiles, readCurriculum, readLesson, readTracks } from '../packages/content/node.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const contentDir = join(root, 'content');
const args = process.argv.slice(2);
const quiet = args.includes('--quiet');
const showMissing = args.includes('--missing');
const targets = args.filter((a) => !a.startsWith('--'));

const { tracks } = readTracks(contentDir);
const trackIds = tracks.map((t) => t.id);

/** @type {string[]} */
let files = [];
/** @type {Set<string>} */
const wholeTracks = new Set();
if (targets.length === 0) {
  for (const id of trackIds) {
    files.push(...listLessonFiles(contentDir, id));
    wholeTracks.add(id);
  }
} else {
  for (const t of targets) {
    const abs = resolve(process.cwd(), t);
    if (trackIds.includes(t)) {
      files.push(...listLessonFiles(contentDir, t));
      wholeTracks.add(t);
    } else if (existsSync(abs) && statSync(abs).isDirectory()) {
      const id = abs.replace(/\\/g, '/').split('/').filter(Boolean).pop() ?? '';
      files.push(...listLessonFiles(contentDir, id));
      wholeTracks.add(id);
    } else if (existsSync(abs)) {
      files.push(abs);
    } else {
      console.error(`✗ ${t}: no such file, directory or track id`);
      process.exitCode = 1;
    }
  }
}
files = [...new Set(files)];

const curricula = new Map();
const curriculumFor = (/** @type {string} */ trackId) => {
  if (!curricula.has(trackId)) curricula.set(trackId, readCurriculum(contentDir, trackId).curriculum);
  return curricula.get(trackId);
};

let ok = 0;
let bad = 0;
for (const file of files) {
  const trackId = file.replace(/\\/g, '/').split('/').slice(-2)[0];
  const rel = file.startsWith(root) ? file.slice(root.length + 1) : file;
  try {
    const { errors, lesson } = readLesson(file, { trackIds, curriculum: curriculumFor(trackId) ?? undefined });
    if (errors.length) {
      bad++;
      console.log(`✗ ${rel}`);
      for (const e of errors) console.log(`    - ${e}`);
    } else {
      ok++;
      if (!quiet) console.log(`✓ ${rel} (${lesson.wordCount} words)`);
    }
  } catch (err) {
    bad++;
    console.log(`✗ ${rel}\n    - unreadable: ${/** @type {Error} */ (err).message}`);
  }
}

if (showMissing) {
  for (const id of wholeTracks) {
    const cur = curriculumFor(id);
    if (!cur) {
      console.log(`! ${id}: no valid curriculum file yet (content/curriculum/${id}.json)`);
      continue;
    }
    const have = new Set(listLessonFiles(contentDir, id).map((f) => f.replace(/\\/g, '/').split('/').pop()?.replace(/\.md$/, '')));
    const missing = plannedLessons(cur).filter((l) => !have.has(l.slug));
    for (const l of missing) console.log(`! missing: content/lessons/${id}/${l.slug}.md (module ${l.module}, lesson ${l.order})`);
  }
}

console.log(`\nchecked ${files.length} lesson file(s): ${ok} valid, ${bad} with problems`);
if (bad) process.exitCode = 1;
