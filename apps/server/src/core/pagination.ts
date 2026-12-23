import type { Page } from '@guild/shared';
import { z } from 'zod';
import { AppError } from './errors.ts';

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

/** Query schema for list endpoints: `?limit=20&cursor=...`. Extend it with your own filters. */
export const PageQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
  cursor: z.string().max(500).optional(),
});
export type PageQuery = z.infer<typeof PageQuerySchema>;

/** Cursors are opaque to clients: base64url-encoded JSON of whatever the query needs to resume. */
export function encodeCursor(value: unknown): string {
  return Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
}

/** Decodes a cursor and checks its shape; a cursor the server did not issue is a bad_request. */
export function decodeCursor<S extends z.ZodType>(cursor: string | undefined, schema: S): z.output<S> | null {
  if (cursor === undefined || cursor === '') return null;
  try {
    const parsed = schema.safeParse(JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')));
    if (parsed.success) return parsed.data;
  } catch {
    // fall through to the error below
  }
  throw new AppError('bad_request', 'The cursor is not valid');
}

/**
 * Builds a Page from a query that fetched `limit + 1` rows: the extra row only proves there is a next page.
 * `cursorOf` receives the last row that is returned and produces the value to resume after.
 */
export function toPage<Row>(rows: Row[], limit: number, cursorOf: (last: Row) => unknown): Page<Row> {
  if (rows.length <= limit) return { items: rows, nextCursor: null };
  const items = rows.slice(0, limit);
  const last = items[items.length - 1] as Row;
  return { items, nextCursor: encodeCursor(cursorOf(last)) };
}
