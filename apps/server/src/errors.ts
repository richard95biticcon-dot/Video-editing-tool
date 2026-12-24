/** Turns whatever went wrong into something a person can act on. */
import type { ApiError } from '@cutroom/core';
import { HTTPException } from 'hono/http-exception';
import { ZodError } from 'zod';
import { ServerError } from './contracts';

export const notFound = (what: string, hint?: string): ServerError => new ServerError('not_found', `${what} does not exist.`, hint, 404);

/** A Mac asks once, and says no by itself ever after. It says so with EPERM, other systems with EACCES. */
const ASK_MAC = 'On a Mac, also allow the program you started Cutroom from, usually the Terminal, under System Settings > Privacy & Security > Files and Folders. Then restart Cutroom.';

const FILE_ERRORS: Record<string, [code: string, message: string, hint: string]> = {
  ENOSPC: ['disk_full', 'The disk is full.', 'Free some space, then try again.'],
  EDQUOT: ['disk_full', 'Your disk quota is used up.', 'Free some space, then try again.'],
  EACCES: ['no_access', 'Cutroom is not allowed to use that file or folder.', `Check its permissions. ${ASK_MAC}`],
  EPERM: ['no_access', 'The system did not allow access to that file.', `Close other programs that use it and check its permissions. ${ASK_MAC}`],
  EROFS: ['no_access', 'That disk is read-only.', 'Choose a folder you can write to with CUTROOM_DATA.'],
  EMFILE: ['busy', 'Too many files are open at once.', 'Try again in a moment.'],
  ENOENT: ['not_found', 'A file that should be there is missing.', 'It may have been moved or deleted outside Cutroom.'],
  EDEADLK: ['not_here', 'That file is only in iCloud, or in another cloud, at the moment.', 'Show it in the Finder and press the cloud beside it. When it is downloaded, try again.'],
  EIO: ['disk', 'The disk reported an error while reading or writing.', 'Check that the drive is connected and healthy.'],
};

export function toServerError(error: unknown): ServerError {
  if (error instanceof ServerError) return error;
  if (error instanceof ZodError) {
    const issue = error.issues[0];
    return new ServerError('invalid', `The request is not valid: ${issue?.path.length ? `${issue.path.join('.')}: ` : ''}${issue?.message ?? 'unexpected content'}.`, undefined, 422);
  }
  if (error instanceof HTTPException) return new ServerError('invalid', error.message || 'The request could not be read.', undefined, error.status === 413 ? 413 : 400);
  const { name, message, code } = (error ?? {}) as NodeJS.ErrnoException;
  if (name === 'AbortError') return new ServerError('cancelled', 'Cancelled.');
  const known = code ? FILE_ERRORS[code] : undefined;
  if (known) return new ServerError(...known, code === 'ENOENT' ? 404 : 500);
  return new ServerError('internal', `Something went wrong: ${message || String(error)}`, 'Try again. If it keeps happening, restart Cutroom.', 500);
}

export function toApiError(error: unknown): ApiError {
  const { code, message, hint } = toServerError(error);
  return { code, message, ...(hint ? { hint } : {}) };
}
