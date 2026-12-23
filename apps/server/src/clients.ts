/**
 * For whom projects are made. It is kept beside the projects and not in them: a project gets another place without touching its document, an
 * earlier version of it does not bring back an earlier client, and a project that is given away as a file does not say who else there is.
 */
import { clientsByName, makeId, ownName, type Client, type ClientBody, type PlaceBody, type ProjectSummary, type Voice } from '@cutroom/core';
import { readFile, rename } from 'node:fs/promises';
import { ServerError } from './contracts';
import { notFound } from './errors';
import type { EventHub } from './events';
import { Lock, writeAtomic } from './files';
import { checkId, type Paths } from './paths';
import type { Belonging, Projects } from './projects';
import type { Shelf } from './shelf';

interface Place {
  clientId?: string;
  away?: boolean;
}
interface Kept {
  clients: Client[];
  /** By project. One that is not named here is for nobody in particular. */
  projects: Record<string, Place>;
  /** For whom a voice was copied, by the id it has at the service. */
  voices: Record<string, string>;
}

const ALL = 'clients';

export class Clients implements Belonging {
  private kept: Promise<Kept> | null = null;
  private readonly lock = new Lock();

  constructor(private readonly paths: Paths, private readonly projects: Projects, private readonly shelf: Shelf, private readonly events: EventHub) {
    projects.belonging = this;
  }

  async list(): Promise<Client[]> {
    return clientsByName((await this.read()).clients);
  }

  async find(id: string): Promise<Client> {
    const client = (await this.read()).clients.find((c) => c.id === checkId(id, 'cli'));
    if (!client) throw notFound('That client', 'It may have been deleted in another window.');
    return client;
  }

  async add({ name, color, note, learned }: ClientBody): Promise<Client> {
    const now = Date.now();
    const client = await this.change((kept) => {
      const made: Client = { id: makeId('cli'), name: ownName(name, kept.clients), color, ...(note ? { note } : {}), ...(learned ? { learned } : {}), createdAt: now, updatedAt: now };
      return [{ ...kept, clients: [...kept.clients, made] }, made];
    });
    this.events.publish({ type: 'clients' });
    return client;
  }

  async edit(id: string, { name, ...rest }: Partial<ClientBody>): Promise<Client> {
    await this.find(id);
    const client = await this.change((kept) => {
      const others = kept.clients.filter((c) => c.id !== id);
      const next = { ...kept.clients.find((c) => c.id === id)!, ...rest, ...(name === undefined ? {} : { name: ownName(name, others) }), updatedAt: Date.now() };
      return [{ ...kept, clients: [...others, next] }, next];
    });
    this.events.publish({ type: 'clients', client });
    return client;
  }

  /** Only one that nothing belongs to, so that nothing is left without anybody to find it by. */
  async remove(id: string): Promise<void> {
    const { name } = await this.find(id);
    const projects = (await this.summaries()).filter((p) => p.clientId === id).length;
    const things = (await this.shelf.list()).filter((item) => item.clientId === id).length;
    if (projects || things) {
      const what = [projects && `${projects} ${projects === 1 ? 'project' : 'projects'}`, things && `${things} saved ${things === 1 ? 'thing' : 'things'}`].filter(Boolean).join(' and ');
      throw new ServerError('in_use', `${what} still ${projects + things === 1 ? 'belongs' : 'belong'} to "${name}".`, 'Move or delete them first, or put the client away.', 409);
    }
    await this.change((kept) => [{ ...kept, clients: kept.clients.filter((c) => c.id !== id), voices: without(kept.voices, (_, of) => of === id) }, null]);
    this.events.publish({ type: 'clients' });
  }

  // -------------------------------------------------------------------------------------------------------------------
  // Projects

  /** All projects, each with its place. */
  async summaries(): Promise<ProjectSummary[]> {
    const { clients, projects } = await this.read();
    const known = new Set(clients.map((c) => c.id));
    return (await this.projects.list()).map((summary) => {
      const { clientId, away } = projects[summary.id] ?? {};
      return { ...summary, ...(clientId && known.has(clientId) ? { clientId } : {}), ...(away ? { away } : {}) };
    });
  }

  async of(projectId: string): Promise<Client | null> {
    const { clients, projects } = await this.read();
    return clients.find((c) => c.id === projects[projectId]?.clientId) ?? null;
  }

  async settle(projectId: string, clientId: string | null): Promise<void> {
    if (clientId) await this.find(clientId);
    else if (!(await this.read()).projects[projectId]) return;
    await this.put(projectId, clientId ? { clientId } : null);
  }

  async place(projectId: string, { name, away, clientId, dress }: PlaceBody): Promise<ProjectSummary> {
    await this.projects.current(projectId);
    if (clientId) await this.find(clientId);
    if (name !== undefined) await this.projects.rewrite(projectId, (project) => ({ ...project, name }));
    if (clientId && dress) await this.shelf.dress(projectId, clientId);
    const { projects: { [projectId]: now = {} } } = await this.read();
    const next = { ...now, ...(away === undefined ? {} : { away }), ...(clientId === undefined ? {} : { clientId: clientId ?? '' }) };
    await this.put(projectId, { ...(next.clientId ? { clientId: next.clientId } : {}), ...(next.away ? { away: true } : {}) });
    this.events.publish({ type: 'clients', projectId, client: await this.of(projectId) });
    return (await this.summaries()).find((p) => p.id === projectId)!;
  }

  // -------------------------------------------------------------------------------------------------------------------
  // Voices

  /** Without those that were copied for somebody else: they carry the names of people. */
  async voicesFor(projectId: string, voices: Voice[]): Promise<Voice[]> {
    const { voices: owners } = await this.read();
    const of = (await this.of(projectId))?.id;
    return voices.filter(({ id }) => !Object.hasOwn(owners, id) || owners[id] === of);
  }

  async keepVoice(projectId: string, voice: Voice): Promise<Voice> {
    const client = await this.of(projectId);
    if (client) await this.change((kept) => [{ ...kept, voices: { ...kept.voices, [voice.id]: client.id } }, null]);
    return voice;
  }

  // -------------------------------------------------------------------------------------------------------------------

  private put(projectId: string, place: Place | null): Promise<null> {
    return this.change((kept) => [{ ...kept, projects: { ...without(kept.projects, (id) => id === projectId), ...(place && Object.keys(place).length ? { [projectId]: place } : {}) } }, null]);
  }

  private change<T>(work: (kept: Kept) => [next: Kept, answer: T]): Promise<T> {
    return this.lock.run(ALL, async () => {
      const [next, answer] = work(await this.read());
      await writeAtomic(this.paths.clients, JSON.stringify(next));
      this.kept = Promise.resolve(next);
      return answer;
    });
  }

  private read(): Promise<Kept> {
    return (this.kept ??= this.load().catch((error) => {
      this.kept = null;
      throw error;
    }));
  }

  private async load(): Promise<Kept> {
    const { clients: path } = this.paths;
    const text = await readFile(path, 'utf8').catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return '{}';
      throw error;
    });
    try {
      const { clients = [], projects = {}, voices = {} } = JSON.parse(text) as Partial<Kept>;
      return { clients, projects, voices };
    } catch {
      // Without it no project can be listed, so it is put aside for a closer look and everything goes on.
      const aside = `${path}.damaged-${Date.now()}`;
      await rename(path, aside);
      console.warn(`The list of clients could not be read and was put aside as ${aside}. The projects are all there, without their clients.`);
      return { clients: [], projects: {}, voices: {} };
    }
  }
}

const without = <T>(from: Record<string, T>, gone: (key: string, value: T) => boolean): Record<string, T> => Object.fromEntries(Object.entries(from).filter(([key, value]) => !gone(key, value)));
