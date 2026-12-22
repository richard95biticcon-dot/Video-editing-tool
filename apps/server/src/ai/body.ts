import type { Context } from 'hono';
import type { z } from 'zod';
import { ServerError } from '../contracts';

/** The JSON of a request, checked. A ZodError is put into words by the web layer. */
export async function readBody<T>(c: Context, schema: z.ZodType<T>): Promise<T> {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    throw new ServerError('invalid', 'The request is not valid JSON.');
  }
  return schema.parse(body);
}
