import { appendFileSync, mkdirSync, renameSync, statSync } from 'node:fs';
import { join } from 'node:path';

const MAX_BYTES = 2 * 1024 * 1024;

export interface FileLog {
  readonly file: string;
  /** Appends one line (a timestamp is added unless the line already starts with one). */
  write(line: string): void;
}

/**
 * A plain log file in the user data folder ("Help > Show Logs" opens the folder).
 * At most two files are kept: the current one and the previous one, 2 MB each.
 */
export function openLog(directory: string, name: string, echo: (line: string) => void = () => undefined): FileLog {
  const file = join(directory, name);
  let ready = false;
  try {
    mkdirSync(directory, { recursive: true });
    try {
      if (statSync(file).size > MAX_BYTES) renameSync(file, `${file}.1`);
    } catch {
      // No log yet.
    }
    ready = true;
  } catch {
    // A read-only profile must not stop the app; lines still reach the console.
  }
  return {
    file,
    write(line) {
      const stamped = /^\d{4}-\d{2}-\d{2}T/.test(line) ? line : `${new Date().toISOString()} ${line}`;
      echo(stamped);
      if (!ready) return;
      try {
        appendFileSync(file, `${stamped}\n`);
      } catch {
        ready = false;
      }
    },
  };
}
