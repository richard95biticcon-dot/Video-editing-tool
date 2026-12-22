/** Small files kept in the data folder, written so that a crash can never leave half a file behind. */
import { open, readFile, rename, rm } from 'node:fs/promises';
import { moveInto, tempPath } from '../files';

/** Like writeAtomic in ../files, with permissions that apply from the first byte instead of afterwards. */
async function replace(path: string, text: string, mode: number): Promise<void> {
  const temp = tempPath(path);
  try {
    const file = await open(temp, 'wx', mode);
    try {
      await file.writeFile(text);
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

/** One JSON document in memory and on disk. Memory changes only after the disk did, so the two never disagree. */
export class JsonFile<T> {
  private queue: Promise<unknown> = Promise.resolve();

  private constructor(
    private readonly path: string,
    private current: T,
    private readonly mode: number,
  ) {}

  static async open<T>(path: string, fallback: T, read: (saved: unknown) => T, mode = 0o644): Promise<JsonFile<T>> {
    let text: string;
    try {
      text = await readFile(path, 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      return new JsonFile(path, fallback, mode);
    }
    try {
      return new JsonFile(path, read(JSON.parse(text)), mode);
    } catch {
      // Damaged by hand or by a failing disk. Kept under another name, because the next save would overwrite it.
      await rename(path, `${path}.damaged`);
      return new JsonFile(path, fallback, mode);
    }
  }

  get value(): T {
    return this.current;
  }

  update(change: (value: T) => T): Promise<T> {
    const next = this.queue.then(async () => {
      const value = change(this.current);
      await replace(this.path, `${JSON.stringify(value, null, 2)}\n`, this.mode);
      return (this.current = value);
    });
    this.queue = next.catch(() => {});
    return next;
  }
}
