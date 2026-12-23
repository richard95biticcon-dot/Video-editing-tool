import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

/** Where the app gets its data from. */
export type Connection =
  /** The app runs its own server on this computer; the database lives in the user data folder. */
  | { mode: 'standalone' }
  /** The app is a window onto a server that someone hosts. `serverUrl` is an origin, e.g. "https://guild.example.com". */
  | { mode: 'hosted'; serverUrl: string };

export interface WindowState {
  width: number;
  height: number;
  /** Absent until the window has been moved: the system then centres it. */
  x?: number;
  y?: number;
  maximized: boolean;
}

export interface Settings {
  /** null until the first-run choice has been made. */
  connection: Connection | null;
  window: WindowState | null;
}

const EMPTY: Settings = { connection: null, window: null };

const isFiniteNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

function parseConnection(value: unknown): Connection | null {
  if (typeof value !== 'object' || value === null) return null;
  const candidate = value as { mode?: unknown; serverUrl?: unknown };
  if (candidate.mode === 'standalone') return { mode: 'standalone' };
  if (candidate.mode === 'hosted' && typeof candidate.serverUrl === 'string' && /^https?:\/\/[^/]+$/.test(candidate.serverUrl)) {
    return { mode: 'hosted', serverUrl: candidate.serverUrl };
  }
  return null;
}

function parseWindow(value: unknown): WindowState | null {
  if (typeof value !== 'object' || value === null) return null;
  const candidate = value as Record<string, unknown>;
  if (!isFiniteNumber(candidate.width) || !isFiniteNumber(candidate.height)) return null;
  const state: WindowState = { width: candidate.width, height: candidate.height, maximized: candidate.maximized === true };
  if (isFiniteNumber(candidate.x) && isFiniteNumber(candidate.y)) {
    state.x = candidate.x;
    state.y = candidate.y;
  }
  return state;
}

/** Reads settings from untrusted JSON: anything malformed becomes "not set" instead of an error. */
export function parseSettings(json: string): Settings {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { ...EMPTY };
  }
  if (typeof raw !== 'object' || raw === null) return { ...EMPTY };
  const record = raw as Record<string, unknown>;
  return { connection: parseConnection(record.connection), window: parseWindow(record.window) };
}

/**
 * The desktop shell's own settings: one small JSON file in the user data folder.
 * (Everything the product itself stores is in the server's database, local or hosted.)
 */
export class SettingsStore {
  readonly file: string;
  private current: Settings;

  constructor(file: string) {
    this.file = file;
    try {
      this.current = parseSettings(readFileSync(file, 'utf8'));
    } catch {
      this.current = { ...EMPTY };
    }
  }

  get(): Settings {
    return this.current;
  }

  update(patch: Partial<Settings>): void {
    this.current = { ...this.current, ...patch };
    // Write to a temporary file first: a crash mid-write must not leave a truncated settings file.
    const temporary = `${this.file}.tmp`;
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(temporary, `${JSON.stringify(this.current, null, 2)}\n`, { mode: 0o600 });
    renameSync(temporary, this.file);
  }
}
