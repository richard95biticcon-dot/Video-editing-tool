import { createHash } from 'node:crypto';
import type { LessonLevel } from '@guild/shared/learning';
import type { Ctx } from '../../core/index.ts';

/**
 * Full-text search over the published lessons, on SQLite FTS5 (title, summary, tags and body).
 *
 * The index is derived data: it is rebuilt from ctx.content whenever the library it was built from is not the
 * one in memory (first start, a content reload, an edited lesson). A signature of the indexed text is kept in
 * settings so a restart with an unchanged library does not pay for a rebuild.
 */

const SIGNATURE_KEY = 'learning.searchSignature';
const MAX_TERMS = 8;

/** Reduces lesson Markdown to the words a member would search for or read in a snippet. */
export function plainText(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    // Every lesson has the same H2 sections ("The Core Idea", "The Baseline", ...): as search text they are noise.
    .replace(/^\s{0,3}##\s+.*$/gm, ' ')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s*\|?[\s:|-]*-{3,}[\s:|-]*\|?\s*$/gm, ' ')
    .replace(/^\s{0,3}>\s?/gm, '')
    .replace(/^\s*(?:[-*+]|\d+\.)\s+(?:\[[ xX]\]\s+)?/gm, '')
    .replace(/[*_`~|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The words of a member's query, lowercased, without anything FTS5 would read as syntax. */
export function searchTerms(query: string): string[] {
  const terms = query.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  return [...new Set(terms)].slice(0, MAX_TERMS);
}

/**
 * An FTS5 MATCH expression: every term quoted (so it can only be a word), the last one also matched as a
 * prefix because the member may still be typing it.
 */
function matchExpression(terms: string[], operator: 'AND' | 'OR'): string {
  return terms
    .map((term, index) => (index === terms.length - 1 && term.length >= 2 ? `("${term}" OR "${term}"*)` : `"${term}"`))
    .join(` ${operator} `);
}

export interface LessonMatch {
  lessonId: string;
  /** a passage of the body around the match */
  snippet: string;
}

export interface SearchIndex {
  /** Rebuilds the index if the library in memory is not the one that was indexed. Returns true when it rebuilt. */
  sync(): boolean;
  /** Best matches first. Falls back to "any of the words" when no lesson contains all of them. */
  find(terms: string[], filters: { trackId?: string; level?: LessonLevel; limit: number }): LessonMatch[];
  /** Lessons in the index. */
  size(): number;
  /** The ids of the lessons in the index: the published lessons of the library it was last built from. */
  lessonIds(): string[];
}

export function createSearchIndex(ctx: Ctx): SearchIndex {
  const { db, content, settings } = ctx;
  const log = ctx.log.child('learning');

  const signatureOfLibrary = (): string => {
    const hash = createHash('sha256');
    for (const lesson of content.lessons) {
      hash.update(lesson.id).update('\u0000').update(lesson.title).update('\u0000').update(lesson.summary).update('\u0000');
      hash.update(lesson.tags.join(',')).update('\u0000').update(lesson.level).update('\u0000').update(lesson.markdown).update('\u0001');
    }
    return `v1:${content.lessons.length}:${hash.digest('hex')}`;
  };

  const run = (expression: string, filters: { trackId?: string; level?: LessonLevel; limit: number }): LessonMatch[] =>
    db
      .all<{ lesson_id: string; snippet: string }>(
        // Column weights follow the table definition: the three unindexed columns, then title, summary, tags, body.
        `SELECT lesson_id, snippet(learning_search, 6, '', '', ' … ', 28) AS snippet
           FROM learning_search
          WHERE learning_search MATCH :expression
            AND (:track_id IS NULL OR track_id = :track_id)
            AND (:level IS NULL OR level = :level)
          ORDER BY bm25(learning_search, 0.0, 0.0, 0.0, 12.0, 5.0, 8.0, 1.0), lesson_id
          LIMIT :limit`,
        { expression, track_id: filters.trackId ?? null, level: filters.level ?? null, limit: filters.limit },
      )
      .map((row) => ({ lessonId: row.lesson_id, snippet: row.snippet }));

  return {
    sync() {
      const signature = signatureOfLibrary();
      if (settings.get<string>(SIGNATURE_KEY) === signature) return false;
      const started = Date.now();
      db.transaction(() => {
        db.run('DELETE FROM learning_search');
        for (const lesson of content.lessons) {
          db.run(
            'INSERT INTO learning_search (lesson_id, track_id, level, title, summary, tags, body) VALUES (?, ?, ?, ?, ?, ?, ?)',
            lesson.id,
            lesson.track,
            lesson.level,
            lesson.title,
            lesson.summary,
            lesson.tags.join(' '),
            plainText(lesson.markdown),
          );
        }
      });
      // After the commit: the settings store caches what it is given, and a rolled-back build must not look done.
      settings.set(SIGNATURE_KEY, signature);
      log.info('Lesson search index rebuilt', { lessons: content.lessons.length, ms: Date.now() - started });
      return true;
    },

    find(terms, filters) {
      if (terms.length === 0) return [];
      const all = run(matchExpression(terms, 'AND'), filters);
      if (all.length > 0 || terms.length === 1) return all;
      return run(matchExpression(terms, 'OR'), filters);
    },

    size: () => db.get<{ n: number }>('SELECT COUNT(*) AS n FROM learning_search')?.n ?? 0,

    lessonIds: () => db.all<{ lesson_id: string }>('SELECT lesson_id FROM learning_search').map((row) => row.lesson_id),
  };
}
