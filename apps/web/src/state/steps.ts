/**
 * Undo that goes on after a reload. The project is on disk, its steps are kept in the browser, and they only count when the project is still exactly as
 * it was then. So a tab that the browser has put away to save memory, a reload or a look at the start page costs nobody their undo.
 */
import { lasting, STEPS_LAST_MS, type History, type HistoryEntry, type LogLine, type Project } from '@cutroom/core';
import { answer, databaseOf, written } from '../lib/database';

/** Which steps there are of a project. The steps lie beside it, each for itself, so that only what is new has to be written. */
interface Kept {
  projectId: string;
  /** The state of the project that they belong to. */
  rev: number;
  updatedAt: number;
  /** Date.now() */
  at: number;
  /** Another one with every writing, so that a window sees when somebody else has written since. */
  mark: string;
  past: number[];
  future: number[];
  nextId: number;
  before: LogLine[];
}

/** Nobody waits longer than this for the steps of a project, in milliseconds. */
const PATIENCE = 2000;
const STORES = ['projects', 'steps'];
const database = databaseOf('cutroom-steps', (db) => {
  db.createObjectStore('projects', { keyPath: 'projectId' });
  db.createObjectStore('steps');
});
const allOf = (projectId: string): IDBKeyRange => IDBKeyRange.bound([projectId, 0], [projectId, Infinity]);
const idsOf = (steps: readonly HistoryEntry[]): number[] => steps.map((step) => step.id);

/** What this window has read or written last. As long as the mark is the same, exactly these steps are there. */
let known: { mark: string; steps: Map<number, HistoryEntry> } = { mark: '', steps: new Map() };

/** Called when a state of the project has been saved, with the steps that led to it. */
export async function keepSteps({ id: projectId, updatedAt }: Project, rev: number, history: History): Promise<void> {
  const { past, future, nextId, before = [] } = lasting(history, Date.now());
  const work = (await database()).transaction(STORES, 'readwrite');
  const [projects, steps] = [work.objectStore('projects'), work.objectStore('steps')];
  const last = await answer<Kept | undefined>(projects.get(projectId));
  const there = last?.mark === known.mark ? known.steps : new Map<number, HistoryEntry>();
  const now = new Map([...past, ...future].map((step) => [step.id, step]));
  if (!there.size) steps.delete(allOf(projectId));
  for (const id of there.keys()) if (!now.has(id)) steps.delete([projectId, id]);
  // The edits hold the whole project as it was before each of them.
  for (const [id, { made: _made, ...step }] of now) if (there.get(id) !== now.get(id)) steps.put(step, [projectId, id]);
  const mark = crypto.randomUUID();
  projects.put({ projectId, rev, updatedAt, at: Date.now(), mark, past: idsOf(past), future: idsOf(future), nextId, before } satisfies Kept);
  await written(work);
  known = { mark, steps: now };
}

async function read({ id: projectId, updatedAt }: Project, rev: number): Promise<History | null> {
  const work = (await database()).transaction(STORES, 'readwrite');
  const [projects, steps] = [work.objectStore('projects'), work.objectStore('steps')];
  const all = await answer<Kept[]>(projects.getAll());
  for (const old of all) if (Date.now() - old.at >= STEPS_LAST_MS) remove(work, old.projectId);
  const kept = all.find((one) => one.projectId === projectId);
  if (kept?.rev !== rev || kept.updatedAt !== updatedAt) return null;
  const found = new Map((await answer<HistoryEntry[]>(steps.getAll(allOf(projectId)))).map((step) => [step.id, { ...step, kept: true as const }]));
  const [past, future] = [kept.past, kept.future].map((ids) => ids.flatMap((id) => found.get(id) ?? [])) as [HistoryEntry[], HistoryEntry[]];
  // One that is missing in between would take the others to the wrong places.
  if (past.length + future.length < kept.past.length + kept.future.length) return null;
  known = { mark: kept.mark, steps: found };
  const history = lasting({ past, future, nextId: kept.nextId, before: kept.before }, Date.now());
  return history.past.length || history.future.length ? history : null;
}

/** In short pieces. No answer can come in while the page is busy with something else, so however long that takes, it is only one of them. */
async function patience(): Promise<null> {
  for (let waited = 0; waited < PATIENCE; waited += 50) await new Promise((resolve) => setTimeout(resolve, 50));
  return null;
}

/** The steps that led to this state of the project. Null when it has changed since, or nothing is known. */
export const takeSteps = (project: Project, rev: number): Promise<History | null> => Promise.race([read(project, rev), patience()]).catch(() => null);

function remove(work: IDBTransaction, projectId: string): void {
  work.objectStore('projects').delete(projectId);
  work.objectStore('steps').delete(allOf(projectId));
}

/** For a project that has been deleted. */
export async function forgetSteps(projectId: string): Promise<void> {
  const work = (await database()).transaction(STORES, 'readwrite');
  remove(work, projectId);
  await written(work);
}
