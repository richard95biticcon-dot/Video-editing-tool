/** File helpers that keep a crash, a full disk or an odd file name from damaging anything. */
import { constants } from 'node:fs';
import { copyFile, link, open, readFile, rename, rm, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { Readable } from 'node:stream';
import { setTimeout as wait } from 'node:timers/promises';

let serial = 0;
/** Leftovers of a crash are recognised by this ending. */
export const TEMP_SUFFIX = '.tmp';
export const tempPath = (path: string): string => `${path}.${process.pid}-${serial++}${TEMP_SUFFIX}`;

/** Readers see the old file or the new one, never half of one, even when the power goes out while writing. */
export async function writeAtomic(path: string, data: string | Uint8Array): Promise<void> {
  const temp = tempPath(path);
  try {
    const file = await open(temp, 'wx');
    try {
      await file.writeFile(data);
      await file.sync();
    } finally {
      await file.close();
    }
    await moveInto(temp, path);
  } catch (error) {
    await rm(temp, { force: true });
    throw error;
  }
}

/** Renames over an existing file. Virus scanners on Windows hold new files open for a moment, so it tries a few times. */
export async function moveInto(from: string, to: string): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    try {
      await rename(from, to);
      break;
    } catch (error) {
      const { code } = error as NodeJS.ErrnoException;
      if (attempt >= 6 || process.platform !== 'win32' || !['EPERM', 'EACCES', 'EBUSY'].includes(code ?? '')) throw error;
      await wait(20 * 2 ** attempt);
    }
  }
  if (process.platform === 'win32') return;
  // The new name itself is only safe once the folder has reached the disk.
  const folder = await open(dirname(to), 'r');
  await folder.sync().catch(() => {}).finally(() => folder.close());
}

/** Moves between folders, also when they are on different disks. */
export async function moveFile(from: string, to: string): Promise<void> {
  try {
    await moveInto(from, to);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EXDEV') throw error;
    const temp = tempPath(to);
    await copyFile(from, temp).then(() => moveInto(temp, to)).catch(async (failure) => {
      await rm(temp, { force: true });
      throw failure;
    });
    await rm(from, { force: true });
  }
}

/**
 * Writes what a browser sends to disk, piece by piece. When that fails, for example because the disk is full, the
 * connection stays open, so that the browser can still be told why.
 */
export async function receive(body: Readable, path: string, signal?: AbortSignal): Promise<void> {
  const file = await open(path, 'wx');
  try {
    for await (const chunk of body.iterator({ destroyOnReturn: false }) as AsyncIterable<Buffer>) {
      signal?.throwIfAborted();
      await file.writeFile(chunk);
    }
  } finally {
    await file.close();
  }
}

/** Takes no extra space where the disk allows it. Safe because stored media is replaced, never edited in place. */
export async function linkOrCopy(from: string, to: string): Promise<void> {
  await rm(to, { force: true });
  await link(from, to).catch(() => copyFile(from, to, constants.COPYFILE_FICLONE));
}

/** Null when the file is missing or damaged. */
export async function readJson<T>(path: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(path, 'utf8')) as T;
  } catch {
    return null;
  }
}

export const exists = (path: string): Promise<boolean> => stat(path).then(() => true, () => false);

const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i;
const MAX_NAME_BYTES = 180; // file systems allow 255; the rest is for a number, an extension and a temporary ending

/** Legal on macOS, Windows and Linux. Invisible direction marks go too, because they can disguise an extension. */
export function safeName(name: string, fallback = 'Untitled'): string {
  const clean = name
    .normalize('NFC')
    .replace(/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff\ufffd]/g, '')
    .replace(/[<>:"/\\|?*]+/g, '-')
    .replace(/\s+/g, ' ');
  const cut = Buffer.from(clean).subarray(0, MAX_NAME_BYTES).toString().replace(/\ufffd+$/, '');
  const trimmed = cut.replace(/^[.\s-]+|[.\s]+$/g, '');
  return trimmed ? (RESERVED.test(trimmed) ? `_${trimmed}` : trimmed) : fallback;
}

/** "Ad.mp4", then "Ad 2.mp4", "Ad 3.mp4"… `taken` also covers names that are promised but not written yet. */
export async function uniqueName(folder: string, stem: string, extension: string, taken: (name: string) => boolean = () => false): Promise<string> {
  for (let n = 1; ; n++) {
    const name = `${stem}${n > 1 ? ` ${n}` : ''}.${extension}`;
    if (!taken(name) && !(await exists(join(folder, name)))) return name;
  }
}

/** Runs tasks that share a key one after another. */
export class Lock {
  private readonly tails = new Map<string, Promise<void>>();

  run<T>(key: string, task: () => Promise<T>): Promise<T> {
    const result = (this.tails.get(key) ?? Promise.resolve()).then(task);
    const tail = result.then(() => {}, () => {}).finally(() => {
      if (this.tails.get(key) === tail) this.tails.delete(key);
    });
    this.tails.set(key, tail);
    return result;
  }
}
