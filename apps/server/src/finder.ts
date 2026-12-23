/** Finds projects by what is written and said in them. Everything is read once and kept until its file changes. */
import { findIn, passagesOf, passagesSaid, type Passage, type Project, type ProjectFound, type Transcript } from '@cutroom/core';
import { stat } from 'node:fs/promises';
import type { Clients } from './clients';
import { readJson } from './files';
import { TRANSCRIPT } from './library';
import type { Paths } from './paths';
import { DOCUMENT } from './projects';

export class Finder {
  private readonly made = new Map<string, { stamp: string; of: unknown }>();

  constructor(private readonly paths: Paths, private readonly clients: Clients) {}

  /** The projects that hold it, the last changed first. */
  async find(query: string, signal?: AbortSignal): Promise<ProjectFound[]> {
    const names = new Map((await this.clients.list()).map((c) => [c.id, c.name]));
    const out: ProjectFound[] = [];
    for (const { id, name, clientId = '' } of await this.clients.summaries()) {
      signal?.throwIfAborted();
      const found = findIn(await this.passages(id), query, { known: `${name} ${names.get(clientId) ?? ''}` });
      if (found) out.push({ id, found });
    }
    return out;
  }

  private async passages(projectId: string): Promise<Passage[]> {
    const path = this.paths.project(projectId, DOCUMENT);
    const at = await stampOf(path);
    const written = await this.once(path, at, ({ project }: { project: Project }) => {
      const { fixes, brand, people, voices } = project;
      return { passages: passagesOf(project), media: Object.keys(project.assets), corrections: { fixes, brand, ...(people ? { people } : {}), ...(voices ? { voices } : {}) } };
    });
    if (!written) return [];
    const said = await Promise.all(written.media.map(async (id) => {
      const file = this.paths.asset(projectId, id, TRANSCRIPT);
      const heard = await stampOf(file);
      return heard ? this.once(file, `${heard} ${at}`, (transcript: Transcript) => passagesSaid(written.corrections, transcript)) : null;
    }));
    return [...written.passages, ...said.flatMap((passages) => passages ?? [])];
  }

  private async once<From, To>(path: string, stamp: string, make: (content: From) => To): Promise<To | null> {
    const known = this.made.get(path);
    if (known?.stamp === stamp) return known.of as To | null;
    const content = await readJson<From>(path);
    let of: To | null = null;
    try {
      of = content && make(content);
    } catch {
      // Opening it says what is wrong with it. Until then it is found by its name.
    }
    this.made.set(path, { stamp, of });
    return of;
  }
}

const stampOf = (path: string): Promise<string> => stat(path).then(({ mtimeMs, size }) => `${mtimeMs}/${size}`, () => '');
