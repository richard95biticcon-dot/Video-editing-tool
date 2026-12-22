/**
 * Keeps a recording on disk while it is being made, piece by piece, in the browser's own database. An hour of video is never held in
 * memory, and when the page closes or an upload fails, everything up to the last second is still there.
 */
import { api } from '../lib/api';
import type { Part } from './store';

const NAME = 'cutroom-recordings';

export interface Reel {
  id: string;
  /** Camera and screen of one take share it. */
  take: string;
  projectId: string;
  /** Beginning of its name in the project. A number and an ending follow. */
  name: string;
  what: Part;
  type: string;
  /** Date.now() */
  startedAt: number;
  seconds: number;
  bytes: number;
}

export interface Tape {
  reel: Reel;
  /** False when the browser keeps no database, as in some private windows. Then the pieces are only in memory. */
  safe: boolean;
  write: (piece: Blob, seconds: number, type: string) => Promise<void>;
  /** Everything written so far, as one file. */
  file: () => Promise<Blob>;
  /** Forgets it for good. */
  erase: () => Promise<void>;
}

const answer = <T>(request: IDBRequest<T>): Promise<T> => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error ?? new DOMException('', 'UnknownError'));
});
const written = (transaction: IDBTransaction): Promise<void> => new Promise((resolve, reject) => {
  transaction.oncomplete = () => resolve();
  transaction.onabort = transaction.onerror = () => reject(transaction.error ?? new DOMException('', 'AbortError'));
});

let opened: Promise<IDBDatabase> | null = null;
function database(): Promise<IDBDatabase> {
  opened ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('reels', { keyPath: 'id' });
      request.result.createObjectStore('pieces');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new DOMException('', 'UnknownError'));
  });
  // The next recording tries again.
  opened.catch(() => { opened = null; });
  return opened;
}

function grow(reel: Reel, { size }: Blob, seconds: number, type: string): void {
  Object.assign(reel, { type, seconds: Math.max(reel.seconds, seconds), bytes: reel.bytes + size });
}
const piecesOf = (id: string): IDBKeyRange => IDBKeyRange.bound([id, 0], [id, Infinity]);

function onDisk(db: IDBDatabase, reel: Reel): Tape {
  let next = 0;
  return {
    reel, safe: true,
    write(piece, seconds, type) {
      grow(reel, piece, seconds, type);
      const work = db.transaction(['reels', 'pieces'], 'readwrite');
      work.objectStore('pieces').put(piece, [reel.id, next++]);
      work.objectStore('reels').put(reel);
      return written(work);
    },
    async file() {
      const pieces = (await answer(db.transaction('pieces').objectStore('pieces').getAll(piecesOf(reel.id)))) as Blob[];
      return new Blob(pieces, { type: reel.type });
    },
    erase() {
      const work = db.transaction(['reels', 'pieces'], 'readwrite');
      work.objectStore('pieces').delete(piecesOf(reel.id));
      work.objectStore('reels').delete(reel.id);
      return written(work);
    },
  };
}

function inMemory(reel: Reel): Tape {
  let pieces: Blob[] = [];
  return {
    reel, safe: false,
    write(piece, seconds, type) {
      grow(reel, piece, seconds, type);
      pieces.push(piece);
      return Promise.resolve();
    },
    file: () => Promise.resolve(new Blob(pieces, { type: reel.type })),
    erase() {
      pieces = [];
      return Promise.resolve();
    },
  };
}

export async function openTape(fields: Pick<Reel, 'take' | 'projectId' | 'name' | 'what'>): Promise<Tape> {
  const reel: Reel = { ...fields, id: crypto.randomUUID(), type: '', startedAt: Date.now(), seconds: 0, bytes: 0 };
  return database().then((db) => onDisk(db, reel), () => inMemory(reel));
}

// ---------------------------------------------------------------------------------------------------------------------
// What was left behind

const lockOf = (take: string): string => `cutroom-take-${take}`;

/** Marks a take as looked after by this window. The mark goes away by itself when the window closes or crashes. */
export function lookAfter(take: string): () => void {
  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  void navigator.locks?.request(lockOf(take), () => held);
  return release;
}

/** What belongs together, newest first: of this project, and of projects that are gone, because nobody would ever be asked about those. */
export function takesOf(reels: Reel[], projectId: string, projects: string[] | null): Reel[][] {
  const takes = new Map<string, Reel[]>();
  for (const reel of reels) if (reel.projectId === projectId || (projects && !projects.includes(reel.projectId))) takes.set(reel.take, [...(takes.get(reel.take) ?? []), reel]);
  return [...takes.values()].sort((a, b) => b[0]!.startedAt - a[0]!.startedAt);
}

/** Takes that no window looks after any more: the page was closed, or crashed, before they were in the project. */
export async function leftBehind(projectId: string): Promise<Tape[][]> {
  const db = await database();
  const all = (await answer(db.transaction('reels').objectStore('reels').getAll())) as Reel[];
  const { held = [] } = (await navigator.locks?.query()) ?? {};
  const reels = all.filter((reel) => !held.some((lock) => lock.name === lockOf(reel.take)));
  // Without an answer nothing is taken for gone.
  const projects = reels.some((reel) => reel.projectId !== projectId) ? await api.projects().then((list) => list.map((p) => p.id), () => null) : null;
  return takesOf(reels, projectId, projects).map((take) => take.map((reel) => onDisk(db, reel)));
}
