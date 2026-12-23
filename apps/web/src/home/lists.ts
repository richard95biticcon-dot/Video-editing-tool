/** Which projects the home page shows, and in what order. */
import { plain, type Client, type ProjectFound, type ProjectSummary } from '@cutroom/core';

/** Of all projects, those of nobody in particular, or those of one client by its id. */
export type Shown = 'all' | 'none' | (string & {});

const isOf = (project: ProjectSummary, of: Shown): boolean => of === 'all' || (project.clientId ?? 'none') === of;

/** What is put away, and everything of a client that was put away, is out of sight until somebody asks for that client. */
export function sorted(projects: ProjectSummary[], clients: Client[], of: Shown): { here: ProjectSummary[]; away: ProjectSummary[] } {
  const gone = new Set(clients.filter((c) => c.away && c.id !== of).map((c) => c.id));
  const mine = projects.filter((p) => isOf(p, of) && !gone.has(p.clientId ?? ''));
  return { here: mine.filter((p) => !p.away), away: mine.filter((p) => p.away) };
}

export interface Group {
  client: Client | null;
  projects: ProjectSummary[];
}
/** By client, in the order of the newest work. The projects are newest first already. */
export function byClient(projects: ProjectSummary[], clients: Client[]): Group[] {
  const groups = new Map<string, Group>();
  for (const project of projects) {
    const client = clients.find((c) => c.id === project.clientId) ?? null;
    const key = client?.id ?? '';
    groups.set(key, { client, projects: [...(groups.get(key)?.projects ?? []), project] });
  }
  return [...groups.values()];
}

export interface Hit {
  project: ProjectSummary;
  /** Where the words are, when the name does not hold them all. */
  found: ProjectFound['found'];
}
/** Names are there at once. What is in the projects follows as soon as it has been looked through. */
export function hits(projects: ProjectSummary[], clients: Client[], query: string, inside: ProjectFound[]): Hit[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  const nameOf = new Map(clients.map((c) => [c.id, c.name]));
  const named = projects.filter((p) => {
    const name = plain(`${p.name} ${nameOf.get(p.clientId ?? '') ?? ''}`);
    return words.every((word) => name.includes(word));
  });
  const known = new Set(named.map((p) => p.id));
  const found = new Map(inside.map((f) => [f.id, f.found]));
  return [...named.map((project) => ({ project, found: [] })), ...projects.flatMap((project) => (found.has(project.id) && !known.has(project.id) ? [{ project, found: found.get(project.id)! }] : []))];
}
