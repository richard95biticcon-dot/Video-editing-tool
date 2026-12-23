#!/usr/bin/env node
// Keeps each curriculum entry's "baseline" in step with the lesson that was actually published.
//
// Lessons are fact-checked after they are written, and corrections land in the lesson's `builds_on`
// frontmatter. The curriculum file is the plan that was written first, so its "baseline" text can be
// left behind. This copies the audited credits back into the plan so the two never disagree.
//
//   node scripts/sync-curriculum-baselines.mjs          # rewrite curriculum files in place
//   node scripts/sync-curriculum-baselines.mjs --check  # report differences, change nothing
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseLesson, validateCurriculum } from '../packages/content/index.mjs';
import { readTracks } from '../packages/content/node.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const contentDir = join(root, 'content');
const checkOnly = process.argv.includes('--check');

let changed = 0;
let files = 0;
for (const track of readTracks(contentDir).tracks) {
  const file = join(contentDir, 'curriculum', `${track.id}.json`);
  if (!existsSync(file)) continue;
  const curriculum = JSON.parse(readFileSync(file, 'utf8'));
  let dirty = false;
  for (const mod of curriculum.modules ?? []) {
    for (const lesson of mod.lessons ?? []) {
      const lessonFile = join(contentDir, 'lessons', track.id, `${lesson.slug}.md`);
      if (!existsSync(lessonFile)) continue;
      const buildsOn = parseLesson(readFileSync(lessonFile, 'utf8')).meta.builds_on;
      if (!Array.isArray(buildsOn) || buildsOn.length === 0) continue;
      const baseline = buildsOn.map((s) => String(s).trim()).join(' · ');
      if (baseline.length >= 20 && baseline !== lesson.baseline) {
        lesson.baseline = baseline;
        dirty = true;
        changed++;
      }
    }
  }
  if (dirty) {
    const problems = validateCurriculum(curriculum, track.id);
    if (problems.length) {
      console.log(`✗ ${track.id}: sync would make the curriculum invalid, skipped\n    - ${problems.join('\n    - ')}`);
      process.exitCode = 1;
      continue;
    }
    files++;
    if (!checkOnly) writeFileSync(file, `${JSON.stringify(curriculum, null, 2)}\n`);
  }
}
console.log(`${checkOnly ? 'would update' : 'updated'} ${changed} baseline(s) in ${files} curriculum file(s)`);
