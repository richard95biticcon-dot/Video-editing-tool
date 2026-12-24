/** Starts the workers and turns what goes wrong in them into something a person can read. */
import type { Asset } from '@cutroom/core';
import { ApiFailure } from '../lib/api';
import type { Work } from '../state/tasks';
import { connect, type Reason, type Remote } from './calls';
import type { FaceJobs } from './faces.worker';
import type { GlanceJobs } from './glance.worker';
import type { LetteringJobs } from './lettering.worker';
import type { ListeningJobs } from './listening.worker';
import type { MatteJobs } from './matte.worker';
import type { PictureJobs } from './pictures.worker';
import type { SeeingJobs } from './seeing.worker';
import type { SpeechJobs } from './speech.worker';
import type { ThingJobs } from './thing.worker';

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

/** What the graphics card of this computer has failed at. */
const beyondCard = new Set<string>();

/**
 * Has a model work on the graphics card, and when that goes wrong, all over again without it: slower, but it works everywhere. Every try needs a worker of
 * its own, because a library may answer with its first failure for good. `what` names the kind of work.
 */
export async function fastest<T>(what: 'covers' | 'faces' | 'people' | 'speech', { progress }: Pick<Work, 'progress'>, ask: (onCard: boolean) => Promise<T>): Promise<T> {
  const onCard = !beyondCard.has(what);
  try {
    return await ask(onCard);
  } catch (error) {
    if (!onCard || !(error instanceof ApiFailure) || error.code !== 'browser') throw error;
    beyondCard.add(what);
    progress(null, 'That did not work here. Trying another way, which takes longer');
    return ask(false);
  }
}

export const pictures = (): Remote<PictureJobs> => connect<PictureJobs>(new Worker(new URL('./pictures.worker.ts', import.meta.url), { type: 'module' }), explain('Cutting out'));
export const faces = (): Remote<FaceJobs> => connect<FaceJobs>(new Worker(new URL('./faces.worker.ts', import.meta.url), { type: 'module' }), explain('Looking for faces'));
export const glances = (): Remote<GlanceJobs> => connect<GlanceJobs>(new Worker(new URL('./glance.worker.ts', import.meta.url), { type: 'module' }), explain('Looking for a cover'));
export const lettering = (): Remote<LetteringJobs> => connect<LetteringJobs>(new Worker(new URL('./lettering.worker.ts', import.meta.url), { type: 'module' }), explain('Looking for captions'));
export const listening = (what = 'Comparing the sound'): Remote<ListeningJobs> => connect<ListeningJobs>(new Worker(new URL('./listening.worker.ts', import.meta.url), { type: 'module' }), explain(what));
export const matte = (): Remote<MatteJobs> => connect<MatteJobs>(new Worker(new URL('./matte.worker.ts', import.meta.url), { type: 'module' }), explain('Separating people from the background'));
export const seeing = (): Remote<SeeingJobs> => connect<SeeingJobs>(new Worker(new URL('./seeing.worker.ts', import.meta.url), { type: 'module' }), explain('Looking at the film'));
export const speech = (): Remote<SpeechJobs> => connect<SpeechJobs>(new Worker(new URL('./speech.worker.ts', import.meta.url), { type: 'module' }), explain('Transcribing'));
export const things = (): Remote<ThingJobs> => connect<ThingJobs>(new Worker(new URL('./thing.worker.ts', import.meta.url), { type: 'module' }), explain('Cutting it out'));

const notReady = (name: string) => new ApiFailure('not_ready', `"${name}" is still being prepared.`, 'Try again in a moment.', 0);

/** The best copy of a still that a browser can open. */
export function stillOf({ kind, name, files, status }: Asset): string {
  const url = files.mezzanine ?? files.original;
  if (kind !== 'image') throw new ApiFailure('kind', `"${name}" is not a still picture.`, 'Choose a picture. In a video, select its clip and use "Cut out the background".', 0);
  if (!url || status !== 'ready') throw notReady(name);
  return url;
}

/** The full picture of a video and the server's small copy of it. */
export function filmOf({ kind, name, files }: Asset): { full: string; proxy: string | undefined } {
  if (kind !== 'video') throw new ApiFailure('kind', `"${name}" is not a video.`, 'Choose a video.', 0);
  const full = files.mezzanine ?? files.original;
  if (!full) throw notReady(name);
  return { full, proxy: files.proxy };
}
