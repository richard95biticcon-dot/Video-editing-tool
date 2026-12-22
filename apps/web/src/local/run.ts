/** Starts the workers and turns what goes wrong in them into something a person can read. */
import type { Asset } from '@cutroom/core';
import { ApiFailure } from '../lib/api';
import type { Work } from '../state/tasks';
import { connect, type Reason, type Remote } from './calls';
import type { PictureJobs } from './pictures.worker';

/** `what` completes "… stopped": "Cutting out", "Transcribing". */
const explain = (what: string) => ({ message, hint, code }: Reason): Error =>
  code ? new ApiFailure(code, message, hint, 0) : new ApiFailure('browser', `${what} stopped because of an error in this browser: ${message}`, 'Reload the page and try again. Closing other tabs helps when memory is short.', 0);

/** Lets a worker do one job. Cancelling stops it at once, and either way its memory is free again afterwards. */
export async function once<R, T>(remote: { end: (reason?: unknown) => void } & R, { signal }: Work, job: (remote: R) => Promise<T>): Promise<T> {
  signal.throwIfAborted();
  const stop = () => remote.end(signal.reason);
  signal.addEventListener('abort', stop, { once: true });
  try {
    return await job(remote);
  } finally {
    signal.removeEventListener('abort', stop);
    remote.end();
  }
}

export const pictures = (): Remote<PictureJobs> => connect<PictureJobs>(new Worker(new URL('./pictures.worker.ts', import.meta.url), { type: 'module' }), explain('Cutting out'));

/** The best copy of a still that a browser can open. */
export function stillOf({ kind, name, files, status }: Asset): string {
  const url = files.mezzanine ?? files.original;
  if (kind !== 'image') throw new ApiFailure('kind', `"${name}" is not a still picture.`, 'Choose a picture. For video, use "Remove background" for people.', 0);
  if (!url || status !== 'ready') throw new ApiFailure('not_ready', `"${name}" is still being prepared.`, 'Try again in a moment.', 0);
  return url;
}
