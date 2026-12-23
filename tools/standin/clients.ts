/** The clients of the stand-in, in memory: for whom the projects are made, which are put away, and what is in them. */
import * as core from '../../packages/core/src/index';

interface Entry { project: core.Project; assets: Map<string, core.Asset> }
interface Answer { value: unknown; status?: number }
interface Place { clientId?: string; away?: boolean }

const failure = (code: string, message: string, status: number): Answer => ({ value: { error: { code, message } }, status });

export function makeClients(projects: Map<string, Entry>, transcript: (assetId: string) => core.Transcript, publish: (event: core.ServerEvent) => void) {
  const at = Date.now();
  const clients = new Map<string, core.Client>([
    ['cli_halden', { id: 'cli_halden', name: 'Halden', color: 'blue', note: 'Bottles and pans. Anna decides, and wants to see everything on Thursdays.', learned: [{ id: 'les_cheap', text: 'Never say "cheap". Say what it costs.', at: at - 9e8 }, { id: 'les_low', text: 'Captions always at the bottom, never over a face.', at: at - 2e8 }], createdAt: at, updatedAt: at }],
    ['cli_osmo', { id: 'cli_osmo', name: 'Osmo Tea', color: 'green', createdAt: at, updatedAt: at }],
  ]);
  const places = new Map<string, Place>([['prj_edit', { clientId: 'cli_halden' }], ['prj_ad', { clientId: 'cli_halden' }]]);
  const of = (projectId: string): core.Client | null => clients.get(places.get(projectId)?.clientId ?? '') ?? null;
  const summaryOf = (id: string): Place => places.get(id) ?? {};
  const settle = (projectId: string, clientId: string | null): void => void (clientId ? places.set(projectId, { clientId }) : places.delete(projectId));
  /** Set by the shelf: puts the brand kit and the product of a client into a project, and counts what belongs to one. */
  const shelf = { dress: (_projectId: string, _clientId: string): void => {}, count: (_clientId: string): number => 0 };

  function edit(method: string, id: string | undefined, body: string): Answer {
    if (method === 'GET') return { value: core.clientsByName(clients.values()) };
    const client = id ? clients.get(id) : undefined;
    if (id && !client) return failure('not_found', 'That client does not exist.', 404);
    if (method === 'DELETE') {
      const count = [...places.values()].filter((p) => p.clientId === id).length + shelf.count(id!);
      if (count) return failure('in_use', `${count} things still belong to "${client!.name}".`, 409);
      clients.delete(id!);
    } else {
      const fields = JSON.parse(body) as Partial<core.ClientBody>;
      const others = [...clients.values()].filter((c) => c !== client);
      const next = { id: id ?? core.makeId('cli'), color: 'blue', createdAt: Date.now(), ...client, ...fields, name: core.ownName(fields.name ?? client!.name, others), updatedAt: Date.now() } as core.Client;
      clients.set(next.id, next);
      publish({ type: 'clients', client: next });
      return { value: next };
    }
    publish({ type: 'clients' });
    return { value: { ok: true } };
  }

  function place(projectId: string, { name, away, clientId, dress }: core.PlaceBody): Answer {
    const entry = projects.get(projectId);
    if (!entry) return failure('not_found', 'That project does not exist.', 404);
    if (name) entry.project = { ...entry.project, name };
    if (clientId && dress) shelf.dress(projectId, clientId);
    const next = { ...places.get(projectId), ...(away === undefined ? {} : { away }), ...(clientId === undefined ? {} : { clientId: clientId ?? undefined }) };
    places.set(projectId, { ...(next.clientId ? { clientId: next.clientId } : {}), ...(next.away ? { away: true } : {}) });
    publish({ type: 'clients', projectId, client: of(projectId) });
    return { value: { id: projectId, name: entry.project.name, ...summaryOf(projectId) } };
  }

  function find(query: string): core.ProjectFound[] {
    return [...projects.values()].flatMap(({ project, assets }) => {
      const full = { ...project, assets: { ...project.assets, ...Object.fromEntries(assets) } };
      const said = Object.values(full.assets).filter((a) => a.hasTranscript).flatMap((a) => core.passagesSaid(full, transcript(a.id)));
      const found = core.findIn([...core.passagesOf(full), ...said], query, { known: `${project.name} ${of(project.id)?.name ?? ''}` });
      return found ? [{ id: project.id, found }] : [];
    });
  }

  function route(method: string, [first, id, what]: string[], body: string, query: URLSearchParams): Answer | null {
    if (first === 'clients') return edit(method, id, body);
    if (first === 'search') return { value: find(query.get('q') ?? '') };
    return first === 'projects' && what === 'place' ? place(id!, JSON.parse(body)) : null;
  }
  return { route, of, settle, summaryOf, shelf };
}
