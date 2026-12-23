// @ts-check
/**
 * Zero-dependency parser + validator for lesson files and track curricula.
 *
 * Pure functions only (no filesystem access) so the exact same code runs in the
 * content validators, the API server, tests and — if ever needed — the browser.
 * What validates here is exactly what the app can load.
 */

export const LEVELS = ['beginner', 'intermediate', 'advanced'];
export const MODULES_PER_TRACK = 8;
export const LESSONS_PER_MODULE = 5;
export const LESSONS_PER_TRACK = MODULES_PER_TRACK * LESSONS_PER_MODULE;
export const REQUIRED_SECTIONS = [
  'The Core Idea',
  'The Baseline',
  'The Upgrade',
  'How to Apply It',
  'Worked Example',
  'Common Mistakes',
  'Action Step',
  'Quiz',
];
export const QUIZ_QUESTIONS = 3;
export const QUIZ_OPTIONS = 4;
export const MIN_WORDS = 650;
export const MAX_WORDS = 1500;
export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const TAG_RE = SLUG_RE;
const PLACEHOLDER_RE = /\b(?:TODO|TBD|FIXME|lorem ipsum)\b|\[(?:insert|your text|placeholder)[^\]]*\]/i;

/** @param {string} raw @param {string[]} errors @param {string} key */
function parseScalar(raw, errors, key) {
  const v = raw.trim();
  if (v === '') return '';
  if (v.startsWith('"')) {
    try {
      return JSON.parse(v);
    } catch {
      errors.push(
        `frontmatter "${key}": invalid double-quoted string — it must be one valid JSON string on a single line (escape inner double quotes as \\" and do not add anything after the closing quote)`,
      );
      return v;
    }
  }
  if (v.startsWith('[')) {
    try {
      const arr = JSON.parse(v);
      if (!Array.isArray(arr)) throw new Error('not an array');
      return arr;
    } catch {
      errors.push(`frontmatter "${key}": invalid inline list — it must be a JSON array of double-quoted strings, e.g. ["a", "b"]`);
      return [];
    }
  }
  if (v.startsWith("'")) {
    errors.push(`frontmatter "${key}": single-quoted strings are not supported — use double quotes`);
    return v.replace(/^'|'$/g, '');
  }
  if (/^-?\d+(?:\.\d+)?$/.test(v)) return Number(v);
  return v;
}

/**
 * Parses the restricted frontmatter dialect used by lesson files:
 *   key: "double-quoted JSON string" | number | bare-word | ["inline", "list"]
 *   key:
 *     - "block list item"
 * @param {string} text
 */
export function parseFrontmatter(text) {
  /** @type {string[]} */
  const errors = [];
  const src = String(text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const lines = src.split('\n');
  if (lines[0].trim() !== '---') {
    return { meta: {}, body: src, errors: ['file must start with a "---" line that opens the frontmatter block'] };
  }
  let end = -1;
  for (let i = 1; i < lines.length; i++) {
    if (lines[i].trim() === '---') {
      end = i;
      break;
    }
  }
  if (end === -1) {
    return { meta: {}, body: src, errors: ['frontmatter block is never closed with a "---" line'] };
  }
  /** @type {Record<string, any>} */
  const meta = {};
  /** @type {string | null} */
  let listKey = null;
  for (let i = 1; i < end; i++) {
    const line = lines[i];
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const item = line.match(/^\s*-\s+(.*)$/);
    if (item) {
      if (!listKey) {
        errors.push(`frontmatter line ${i + 1}: list item without a "key:" line above it`);
        continue;
      }
      meta[listKey].push(parseScalar(item[1], errors, listKey));
      continue;
    }
    const kv = line.match(/^([A-Za-z_][A-Za-z0-9_]*):(.*)$/);
    if (!kv) {
      errors.push(`frontmatter line ${i + 1}: cannot parse "${line.trim().slice(0, 80)}" (expected key: value)`);
      listKey = null;
      continue;
    }
    const key = kv[1];
    const raw = kv[2].trim();
    if (key in meta) errors.push(`frontmatter: duplicate key "${key}"`);
    if (raw === '') {
      meta[key] = [];
      listKey = key;
    } else {
      meta[key] = parseScalar(raw, errors, key);
      listKey = null;
    }
  }
  return { meta, body: lines.slice(end + 1).join('\n'), errors };
}

/**
 * Splits a markdown body into its H2 sections (ignoring "## " inside code fences).
 * @param {string} body
 */
export function splitSections(body) {
  /** @type {{ title: string, lines: string[] }[]} */
  const sections = [];
  /** @type {string[]} */
  const preamble = [];
  /** @type {{ title: string, lines: string[] } | null} */
  let cur = null;
  let inFence = false;
  let hasH1 = false;
  for (const line of body.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
    if (!inFence && /^#\s+\S/.test(line)) hasH1 = true;
    const m = !inFence ? line.match(/^##\s+(.+?)\s*#*\s*$/) : null;
    if (m) {
      cur = { title: m[1].trim(), lines: [] };
      sections.push(cur);
      continue;
    }
    if (cur) cur.lines.push(line);
    else preamble.push(line);
  }
  return {
    preamble: preamble.join('\n').trim(),
    hasH1,
    unclosedFence: inFence,
    sections: sections.map((s) => /** @type {{ title: string, content: string, words?: number }} */ ({ title: s.title, content: s.lines.join('\n').trim() })),
  };
}

/**
 * Parses the "## Quiz" section.
 *   ### Q1. Question text?
 *   - [ ] wrong option
 *   - [x] right option
 *   **Why:** explanation
 * @param {string} content
 * @param {string[]} [errors]
 */
export function parseQuiz(content, errors = []) {
  /** @type {{ question: string, options: string[], answer: number, why: string }[]} */
  const questions = [];
  /** @type {{ question: string, options: string[], answer: number, why: string } | null} */
  let cur = null;
  for (const raw of content.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const q = line.match(/^###\s+Q\s*(\d+)\s*[.:)]?\s*(.+)$/i);
    if (q) {
      cur = { question: q[2].trim(), options: [], answer: -1, why: '' };
      questions.push(cur);
      continue;
    }
    if (!cur) {
      errors.push(`quiz: unexpected text before the first "### Q1." heading: "${line.slice(0, 60)}"`);
      continue;
    }
    const o = line.match(/^[-*]\s+\[( |x|X)\]\s+(.+)$/);
    if (o) {
      if (cur.why) errors.push(`quiz: option found after the "**Why:**" line in "${cur.question.slice(0, 50)}"`);
      if (o[1] !== ' ') {
        if (cur.answer !== -1) errors.push(`quiz: more than one option is marked [x] in "${cur.question.slice(0, 50)}"`);
        cur.answer = cur.options.length;
      }
      cur.options.push(o[2].trim());
      continue;
    }
    const w = line.match(/^\*\*Why:?\*\*:?\s*(.+)$/i);
    if (w) {
      cur.why = w[1].trim();
      continue;
    }
    if (cur.why) cur.why += ` ${line}`;
    else errors.push(`quiz: cannot parse line "${line.slice(0, 60)}" (expected "- [ ] option", "- [x] option" or "**Why:** ...")`);
  }
  return questions;
}

// Word counting runs over every lesson and every section each time the library loads, so it is written as one
// pass over the characters instead of a Unicode regular expression that builds an array of every word.
// A word starts with a letter or a digit and continues through letters, digits and  ' ’ $ % . , / : + × ÷ = -
// ("don't", "$1,200", "3:1", "a/b" are one word each). Everything else separates words.
const WORD_START = new Uint8Array(128);
const WORD_PART = new Uint8Array(128);
for (let code = 0; code < 128; code++) {
  const alphanumeric = (code >= 48 && code <= 57) || (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
  WORD_START[code] = alphanumeric ? 1 : 0;
  WORD_PART[code] = alphanumeric || "'$%.,/:+=-".includes(String.fromCharCode(code)) ? 1 : 0;
}
const LETTER_OR_NUMBER = /^[\p{L}\p{N}]$/u;
/** @type {Map<number, boolean>} letters and numbers outside ASCII, remembered per code point */
const wideStarts = new Map();
/** @param {number} codePoint */
function isWideStart(codePoint) {
  let known = wideStarts.get(codePoint);
  if (known === undefined) {
    known = LETTER_OR_NUMBER.test(String.fromCodePoint(codePoint));
    wideStarts.set(codePoint, known);
  }
  return known;
}

/** @param {string} markdown */
export function countWords(markdown) {
  let text = String(markdown);
  // Images count for nothing and a link counts as its text. Neither can occur without "](".
  if (text.includes('](')) {
    text = text.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');
  }
  let words = 0;
  let inWord = false;
  for (let i = 0; i < text.length; i++) {
    let code = text.charCodeAt(i);
    if (code < 128) {
      if (inWord) inWord = WORD_PART[code] === 1;
      else if (WORD_START[code] === 1) {
        inWord = true;
        words += 1;
      }
      continue;
    }
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length) {
      const low = text.charCodeAt(i + 1);
      if (low >= 0xdc00 && low <= 0xdfff) {
        code = (code - 0xd800) * 0x400 + (low - 0xdc00) + 0x10000;
        i += 1;
      }
    }
    if (isWideStart(code)) {
      if (!inWord) {
        inWord = true;
        words += 1;
      }
    } else if (inWord) {
      inWord = code === 0x2019 || code === 0xd7 || code === 0xf7;
    }
  }
  return words;
}

/** @param {string} text */
export function parseLesson(text) {
  const { meta, body, errors } = parseFrontmatter(text);
  const split = splitSections(body);
  const quizSection = split.sections.find((s) => s.title.toLowerCase() === 'quiz');
  /** @type {string[]} */
  const quizErrors = [];
  const quiz = quizSection ? parseQuiz(quizSection.content, quizErrors) : [];
  const contentSections = split.sections.filter((s) => s !== quizSection);
  const markdown = contentSections
    .map((s) => `## ${s.title}\n\n${s.content}`)
    .join('\n\n')
    .trim();
  // Each section is counted once, here; validation reads the same numbers. Headings and sections are separated
  // by line breaks, so the body's count is their sum — unless the text holds a link, whose brackets could in
  // principle span a heading: then the body is counted as a whole, exactly as it reads.
  let wordCount = 0;
  for (const s of contentSections) {
    s.words = countWords(s.content);
    wordCount += countWords(s.title) + s.words;
  }
  if (markdown.includes('](')) wordCount = countWords(markdown);
  return {
    meta,
    markdown,
    preamble: split.preamble,
    hasH1: split.hasH1,
    unclosedFence: split.unclosedFence,
    sections: split.sections,
    quiz,
    wordCount,
    minutes: Math.max(3, Math.round(wordCount / 190)),
    errors: [...errors, ...quizErrors],
  };
}

/** @param {unknown} v */
const isStr = (v) => typeof v === 'string';

/**
 * @param {ReturnType<typeof parseLesson>} lesson
 * @param {{ relPath?: string, trackIds?: Iterable<string>, curriculum?: any }} [opts]
 * @returns {string[]} list of human-readable problems (empty when the lesson is valid)
 */
export function validateLesson(lesson, opts = {}) {
  const errors = [...lesson.errors];
  const m = lesson.meta;

  /** @param {string} key @param {number} min @param {number} max */
  const str = (key, min, max) => {
    const v = m[key];
    if (!isStr(v) || !v.trim()) {
      errors.push(`frontmatter "${key}" is required and must be a double-quoted string`);
      return '';
    }
    if (v.length < min) errors.push(`frontmatter "${key}" is too short (${v.length} chars, minimum ${min})`);
    if (v.length > max) errors.push(`frontmatter "${key}" is too long (${v.length} chars, maximum ${max})`);
    return v;
  };
  /** @param {string} key @param {number} min @param {number} max @param {number} minLen */
  const list = (key, min, max, minLen) => {
    const v = m[key];
    if (!Array.isArray(v) || !v.every(isStr)) {
      errors.push(`frontmatter "${key}" must be a list of double-quoted strings`);
      return [];
    }
    if (v.length < min || v.length > max) {
      errors.push(`frontmatter "${key}" must have ${min === max ? `exactly ${min}` : `${min}-${max}`} items (found ${v.length})`);
    }
    for (const item of v) {
      if (item.trim().length < minLen) errors.push(`frontmatter "${key}" item "${item}" is too short (minimum ${minLen} chars)`);
    }
    return v;
  };

  const id = str('id', 3, 160);
  const title = str('title', 10, 110);
  const track = str('track', 2, 60);
  str('summary', 40, 240);
  list('objectives', 3, 3, 15);
  list('builds_on', 1, 4, 8);
  const tags = list('tags', 3, 6, 2);
  for (const t of tags) if (!TAG_RE.test(t)) errors.push(`frontmatter tag "${t}" must be lowercase kebab-case (e.g. "lead-magnets")`);
  if (!isStr(m.updated) || !/^\d{4}-\d{2}$/.test(m.updated)) errors.push('frontmatter "updated" must look like "2026-12"');
  if (!LEVELS.includes(m.level)) errors.push(`frontmatter "level" must be one of: ${LEVELS.join(', ')}`);
  if (!Number.isInteger(m.module) || m.module < 1 || m.module > MODULES_PER_TRACK) {
    errors.push(`frontmatter "module" must be an integer 1-${MODULES_PER_TRACK} (not quoted)`);
  }
  if (!Number.isInteger(m.order) || m.order < 1 || m.order > LESSONS_PER_MODULE) {
    errors.push(`frontmatter "order" must be an integer 1-${LESSONS_PER_MODULE} (not quoted)`);
  }

  const slug = id.includes('/') ? id.slice(id.indexOf('/') + 1) : '';
  if (id && (id.split('/').length !== 2 || !SLUG_RE.test(slug))) {
    errors.push('frontmatter "id" must be "<track>/<lesson-slug>" with a lowercase kebab-case slug');
  }
  if (id && track && id.split('/')[0] !== track) errors.push('frontmatter "id" must start with the track id');
  if (opts.trackIds && track && ![...opts.trackIds].includes(track)) errors.push(`unknown track "${track}" (not in content/tracks.json)`);
  if (opts.relPath) {
    const parts = opts.relPath.replace(/\\/g, '/').split('/');
    const fileSlug = (parts.pop() || '').replace(/\.md$/, '');
    const dir = parts.pop() || '';
    if (id && `${dir}/${fileSlug}` !== id) {
      errors.push(`file path does not match the id: expected content/lessons/${id}.md but the file is ${dir}/${fileSlug}.md`);
    }
  }

  // Body structure
  if (lesson.hasH1) errors.push('the body must not contain an H1 ("# ") heading — the title lives in the frontmatter');
  if (lesson.unclosedFence) errors.push('the body contains an unclosed code fence (```)');
  if (lesson.preamble) errors.push('no text is allowed between the frontmatter and "## The Core Idea"');
  const titles = lesson.sections.map((s) => s.title);
  if (titles.length !== REQUIRED_SECTIONS.length || titles.some((t, i) => t !== REQUIRED_SECTIONS[i])) {
    errors.push(
      `the body must contain exactly these H2 sections in this order: ${REQUIRED_SECTIONS.map((s) => `"## ${s}"`).join(', ')} — found: ${titles.map((t) => `"${t}"`).join(', ') || '(none)'}`,
    );
  } else {
    for (const s of lesson.sections) {
      if (s.title === 'Quiz') continue;
      const words = s.words ?? countWords(s.content);
      const min = s.title === 'Action Step' || s.title === 'The Core Idea' ? 30 : 50;
      if (words < min) errors.push(`section "## ${s.title}" is too thin (${words} words, minimum ${min})`);
    }
    const apply = lesson.sections[3].content;
    if ((apply.match(/^\s*\d+[.)]\s+\S/gm) || []).length < 3) {
      errors.push('section "## How to Apply It" must contain a numbered list with at least 3 steps');
    }
  }
  if (lesson.wordCount < MIN_WORDS) errors.push(`lesson body is too short: ${lesson.wordCount} words (minimum ${MIN_WORDS}, aim for 750-1100)`);
  if (lesson.wordCount > MAX_WORDS) errors.push(`lesson body is too long: ${lesson.wordCount} words (maximum ${MAX_WORDS}, aim for 750-1100)`);
  if (PLACEHOLDER_RE.test(lesson.markdown)) errors.push('the body contains placeholder text (TODO / TBD / lorem ipsum / [insert ...])');

  // Quiz
  if (lesson.quiz.length !== QUIZ_QUESTIONS) {
    errors.push(`the quiz must have exactly ${QUIZ_QUESTIONS} questions written as "### Q1. ...", "### Q2. ...", "### Q3. ..." (found ${lesson.quiz.length})`);
  }
  lesson.quiz.forEach((q, i) => {
    const n = `quiz Q${i + 1}`;
    if (q.question.length < 15) errors.push(`${n}: the question is too short`);
    if (q.options.length !== QUIZ_OPTIONS) errors.push(`${n}: must have exactly ${QUIZ_OPTIONS} options (found ${q.options.length})`);
    if (q.answer < 0) errors.push(`${n}: exactly one option must be marked "- [x]"`);
    if (new Set(q.options.map((o) => o.toLowerCase())).size !== q.options.length) errors.push(`${n}: options must be distinct`);
    if (q.why.length < 15) errors.push(`${n}: add a "**Why:** ..." line explaining the correct answer`);
  });

  // Curriculum cross-check
  if (opts.curriculum && slug) {
    /** @type {any} */
    let planned = null;
    let plannedModule = 0;
    let plannedOrder = 0;
    for (const mod of opts.curriculum.modules || []) {
      (mod.lessons || []).forEach((/** @type {any} */ l, /** @type {number} */ idx) => {
        if (l.slug === slug) {
          planned = l;
          plannedModule = mod.number;
          plannedOrder = idx + 1;
        }
      });
    }
    if (!planned) {
      errors.push(`slug "${slug}" is not in content/curriculum/${track}.json — the file name must be one of the planned lesson slugs`);
    } else {
      if (m.module !== plannedModule) errors.push(`frontmatter "module" must be ${plannedModule} to match the curriculum`);
      if (m.order !== plannedOrder) errors.push(`frontmatter "order" must be ${plannedOrder} to match the curriculum`);
      if (title && planned.title !== title) errors.push(`frontmatter "title" must match the curriculum exactly: ${JSON.stringify(planned.title)}`);
      if (m.level !== planned.level) errors.push(`frontmatter "level" must be "${planned.level}" to match the curriculum`);
    }
  }
  return errors;
}

/**
 * @param {any} cur parsed content/curriculum/<track>.json
 * @param {string} trackId
 * @returns {string[]}
 */
export function validateCurriculum(cur, trackId) {
  /** @type {string[]} */
  const errors = [];
  if (!cur || typeof cur !== 'object' || Array.isArray(cur)) return ['curriculum must be a JSON object'];
  if (cur.track !== trackId) errors.push(`"track" must be "${trackId}"`);
  if (!isStr(cur.overview) || cur.overview.length < 80 || cur.overview.length > 700) {
    errors.push('"overview" must be a string of 80-700 chars describing what the track covers and who it is for');
  }
  if (!Array.isArray(cur.outcomes) || cur.outcomes.length < 3 || cur.outcomes.length > 5 || !cur.outcomes.every(isStr)) {
    errors.push('"outcomes" must be a list of 3-5 strings (what a member can do after finishing the track)');
  }
  if (!Array.isArray(cur.modules) || cur.modules.length !== MODULES_PER_TRACK) {
    errors.push(`"modules" must be a list of exactly ${MODULES_PER_TRACK} modules`);
    return errors;
  }
  const slugs = new Set();
  const titles = new Set();
  cur.modules.forEach((/** @type {any} */ mod, /** @type {number} */ i) => {
    const where = `module ${i + 1}`;
    if (!mod || typeof mod !== 'object') {
      errors.push(`${where}: must be an object`);
      return;
    }
    if (mod.number !== i + 1) errors.push(`${where}: "number" must be ${i + 1}`);
    if (!isStr(mod.title) || mod.title.length < 5 || mod.title.length > 80) errors.push(`${where}: "title" must be 5-80 chars`);
    if (!isStr(mod.description) || mod.description.length < 40 || mod.description.length > 400) {
      errors.push(`${where}: "description" must be 40-400 chars`);
    }
    if (!Array.isArray(mod.lessons) || mod.lessons.length !== LESSONS_PER_MODULE) {
      errors.push(`${where}: "lessons" must be a list of exactly ${LESSONS_PER_MODULE} lessons`);
      return;
    }
    mod.lessons.forEach((/** @type {any} */ l, /** @type {number} */ j) => {
      const lw = `${where} lesson ${j + 1}`;
      if (!l || typeof l !== 'object') {
        errors.push(`${lw}: must be an object`);
        return;
      }
      if (!isStr(l.slug) || !SLUG_RE.test(l.slug) || l.slug.length < 3 || l.slug.length > 70) {
        errors.push(`${lw}: "slug" must be lowercase kebab-case, 3-70 chars`);
      } else if (slugs.has(l.slug)) errors.push(`${lw}: duplicate slug "${l.slug}"`);
      else slugs.add(l.slug);
      if (!isStr(l.title) || l.title.length < 10 || l.title.length > 110) errors.push(`${lw}: "title" must be 10-110 chars`);
      else if (titles.has(l.title.toLowerCase())) errors.push(`${lw}: duplicate title "${l.title}"`);
      else titles.add(l.title.toLowerCase());
      if (!LEVELS.includes(l.level)) errors.push(`${lw}: "level" must be one of ${LEVELS.join(', ')}`);
      if (!isStr(l.objective) || l.objective.length < 30) errors.push(`${lw}: "objective" must be at least 30 chars`);
      if (!isStr(l.baseline) || l.baseline.length < 20) errors.push(`${lw}: "baseline" must be at least 20 chars`);
      if (!isStr(l.upgrade) || l.upgrade.length < 40) errors.push(`${lw}: "upgrade" must be at least 40 chars`);
    });
  });
  return errors;
}

/**
 * Checks the "formerSlugs" a curriculum declares for renamed lessons: each must be a slug, must not be in use
 * by a lesson of the track, and may be listed by one lesson only. This is the author's check (the curriculum
 * validator script runs it). The loader does not: a mistaken former slug is ignored by the server, with a line
 * in its log, instead of taking the whole curriculum of a track out of the running library.
 * @param {any} cur
 * @returns {string[]}
 */
export function validateFormerSlugs(cur) {
  /** @type {string[]} */
  const errors = [];
  /** @type {{ where: string, slug: unknown, former: unknown }[]} */
  const renamed = [];
  const slugs = new Set();
  (Array.isArray(cur?.modules) ? cur.modules : []).forEach((/** @type {any} */ mod, /** @type {number} */ i) => {
    (Array.isArray(mod?.lessons) ? mod.lessons : []).forEach((/** @type {any} */ l, /** @type {number} */ j) => {
      if (!l || typeof l !== 'object') return;
      slugs.add(l.slug);
      if (l.formerSlugs !== undefined) renamed.push({ where: `module ${i + 1} lesson ${j + 1}`, slug: l.slug, former: l.formerSlugs });
    });
  });
  const claimed = new Map();
  for (const { where, slug, former } of renamed) {
    if (!Array.isArray(former) || former.length === 0) {
      errors.push(`${where}: "formerSlugs" must be a list of the slugs this lesson used to have`);
      continue;
    }
    for (const old of former) {
      if (!isStr(old) || !SLUG_RE.test(old)) errors.push(`${where}: former slug ${JSON.stringify(old)} must be lowercase kebab-case`);
      else if (slugs.has(old)) errors.push(`${where}: former slug "${old}" is the slug of a lesson in this track`);
      else if (claimed.has(old)) errors.push(`${where}: former slug "${old}" is already listed by lesson "${claimed.get(old)}"`);
      else claimed.set(old, slug);
    }
  }
  return errors;
}

/**
 * Flat list of planned lessons in reading order.
 * @param {any} cur
 */
export function plannedLessons(cur) {
  /** @type {{ slug: string, title: string, level: string, module: number, order: number, objective: string, baseline: string, upgrade: string }[]} */
  const out = [];
  for (const mod of cur?.modules || []) {
    (mod.lessons || []).forEach((/** @type {any} */ l, /** @type {number} */ idx) => {
      out.push({ ...l, module: mod.number, order: idx + 1 });
    });
  }
  return out;
}
