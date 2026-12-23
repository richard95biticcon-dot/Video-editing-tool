/** The shelf and the versions of the stand-in, in memory, with a few things on it. Media is not copied: every project uses the same files anyway. */
import * as core from '../../packages/core/src/index';
import type { makeClients } from './clients';

interface Entry { project: core.Project; rev: number; jobs: core.Job[]; assets: Map<string, core.Asset> }
interface Answer { value: unknown; status?: number }

const HOUR = 3_600_000;
const missing = (what: string): Answer => ({ value: { error: { code: 'not_found', message: `${what} does not exist.` } }, status: 404 });

export function makeShelf(projects: Map<string, Entry>, clients: ReturnType<typeof makeClients>, publish: (event: core.ServerEvent) => void) {
  const items = new Map<string, core.ShelfItem>();
  const versions = new Map<string, { backup: core.ProjectBackup; project: core.Project }[]>();
  const full = ({ project, assets }: Entry): core.Project => ({ ...project, assets: { ...project.assets, ...Object.fromEntries(assets) } });

  function save(body: core.SaveToShelfBody, at = Date.now()): core.ShelfItem {
    const project = full(projects.get(body.projectId)!);
    const clientId = (body.clientId === undefined ? clients.of(body.projectId)?.id : body.clientId) ?? undefined;
    const old = body.replaces ? items.get(body.replaces) : undefined;
    const content = body.kind === 'template' ? core.templateOf(project, (asset) => body.withMedia && asset.status === 'ready') : body.content;
    const assets = (body.kind === 'template' ? Object.keys((content as core.Project).assets) : core.mediaIn(content, project.assets)).map((id) => project.assets[id]!);
    const seq = body.kind === 'piece' ? body.content.from : body.kind === 'template' ? (content as core.Project).sequences[project.activeSequenceId]! : null;
    if (old) items.delete(old.id);
    const others = [...items.values()].filter((i) => i.kind === body.kind && i.clientId === clientId);
    const item = {
      id: core.makeId('shf'), kind: body.kind, name: core.ownName(body.name, others), ...(body.note ? { note: body.note } : {}), ...(clientId ? { clientId } : {}), createdAt: old?.createdAt ?? at, updatedAt: at, pictureUrl: body.picture ?? null,
      files: assets.length, sizeBytes: assets.reduce((sum, a) => sum + a.sizeBytes, 0), assets, ...(old?.standard ? { standard: true } : {}), ...(seq ? { facts: core.factsOf(seq, body.kind === 'template' ? project.kind : undefined) } : {}), content,
    } as core.ShelfItem;
    items.set(item.id, item);
    return item;
  }

  function create({ name, kind, template, client, product }: core.CreateProjectBody): Entry | null {
    const from = template ? items.get(template) : null;
    if (from === undefined || (from && from.kind !== 'template')) return null;
    const clientId = client ?? from?.clientId ?? null;
    const { kit, goods } = having(clientId);
    const chosen = product ? items.get(product) : product === null ? null : goods;
    const begun = core.beginFor({ kind, clientId, brand: contentOf(kit), product: contentOf(chosen), template: from && { project: from.content as core.Project, shared: !from.clientId } });
    const now = Date.now();
    const project = { ...structuredClone(begun), id: core.makeId('prj'), name: name.trim() || 'Untitled', createdAt: now, updatedAt: now };
    const entry = { project, rev: 1, jobs: [], assets: new Map([from, kit, chosen].flatMap((item) => item?.assets ?? []).map((a) => [a.id, a])) };
    projects.set(project.id, entry);
    clients.settle(project.id, clientId);
    return { ...entry, project: full(entry) };
  }

  const contentOf = <T>(item: core.ShelfItem | null | undefined): T | null => (item ? structuredClone(item.content) as T : null);
  function having(clientId: string | null) {
    return { kit: core.firstKit(items.values(), clientId), goods: clientId ? core.onlyProduct(items.values(), clientId) : null };
  }
  clients.shelf.count = (clientId) => [...items.values()].filter((i) => i.clientId === clientId).length;
  clients.shelf.dress = (projectId, clientId) => {
    const [entry, { kit, goods }] = [projects.get(projectId)!, having(clientId)];
    for (const asset of [kit, goods].flatMap((item) => item?.assets ?? [])) entry.assets.set(asset.id, asset);
    Object.assign(entry, { project: core.dressed(entry.project, { brand: contentOf(kit), product: contentOf(goods) }), rev: entry.rev + 1 });
  };

  function shelf(method: string, [id, what]: string[], body: string, of: string | null): Answer | null {
    if (!id) {
      if (method === 'GET') return { value: [...items.values()].filter((i) => !of || core.fits(i, clients.of(of)?.id ?? null)).sort((a, b) => b.createdAt - a.createdAt).map((i) => (i.kind === 'piece' || i.kind === 'template' ? { ...i, assets: [], content: null } : i)) };
      const item = save(JSON.parse(body));
      publish({ type: 'shelf' });
      return { value: item };
    }
    const item = items.get(id);
    if (!item) return missing('That saved item');
    if (what === 'use') {
      const entry = projects.get(JSON.parse(body).projectId)!;
      for (const asset of item.assets) if (!full(entry).assets[asset.id]) entry.assets.set(asset.id, asset);
      return { value: { item, assets: item.assets } };
    }
    if (method === 'DELETE') items.delete(id);
    if (method === 'PUT') {
      const change = JSON.parse(body) as core.ShelfChange;
      if (change.standard) for (const other of items.values()) if (other.clientId === item.clientId) delete other.standard;
      Object.assign(item, change, { updatedAt: Date.now() }, change.clientId === null ? { clientId: undefined } : {});
    }
    if (method !== 'GET') publish({ type: 'shelf' });
    return { value: item };
  }

  function backups(method: string, entry: Entry, id: string | undefined, body: string): Answer | null {
    const { id: projectId } = entry.project;
    if (!versions.has(projectId)) versions.set(projectId, [1, 5, 26, 80].map((hours, i) => ({ backup: { id: `${Date.now() - hours * HOUR}-${9 - i}`, savedAt: Date.now() - hours * HOUR, sizeBytes: 88_000, ...(i === 1 ? { name: 'Before the client call', note: 'Longer opening, no price yet' } : {}) }, project: earlier(entry.project, i + 1) })));
    const list = versions.get(projectId)!;
    if (method === 'POST') {
      const backup = { id: `${Date.now()}-${entry.rev}`, savedAt: Date.now(), sizeBytes: 90_000, ...JSON.parse(body) };
      list.unshift({ backup, project: full(entry) });
      return { value: backup };
    }
    if (!id) return { value: list.map((v) => v.backup) };
    const found = list.find((v) => v.backup.id === id);
    if (!found) return missing('That version');
    if (method === 'GET') return { value: { project: { ...found.project, assets: { ...full(entry).assets, ...found.project.assets } } } };
    if (method === 'PUT') return { value: Object.assign(found.backup, { note: undefined }, JSON.parse(body)) };
    list.splice(list.indexOf(found), 1);
    return { value: { ok: true } };
  }

  /** An earlier state to look at: the last titles are not there yet. */
  function earlier(project: core.Project, steps: number): core.Project {
    const copy = structuredClone(project);
    for (const track of copy.sequences[copy.activeSequenceId]!.tracks) if (track.kind === 'video') track.clips = track.clips.slice(0, Math.max(1, track.clips.length - steps));
    return copy;
  }

  function route(method: string, [first, id, what, backup]: string[], body: string, query: URLSearchParams): Answer | null {
    if (first === 'shelf') return shelf(method, [id, what].filter((p) => p !== undefined), body, query.get('project'));
    if (first !== 'projects') return null;
    if (!id) {
      if (method !== 'POST') return null;
      const made = create(JSON.parse(body));
      return made ? { value: made } : missing('That template');
    }
    const entry = projects.get(id);
    if (!entry) return null;
    if (!what && method === 'DELETE') return { value: { ok: projects.delete(id) } };
    if (what === 'backups') return backups(method, entry, backup, body);
    // Uploads come by here too, and a video is no JSON.
    if (what !== 'restore' && what !== 'duplicate') return null;
    const chosen = JSON.parse(body || '{}').backup as string | undefined;
    const version = versions.get(id)?.find((v) => v.backup.id === chosen);
    if (what === 'restore') {
      if (!version) return missing('That version');
      const { rev, project } = entry;
      versions.get(id)!.unshift({ backup: { id: `${Date.now()}-${rev}`, savedAt: Date.now(), sizeBytes: 90_000 }, project });
      Object.assign(entry, { project: version.project, rev: rev + 1 });
      return { value: { ...entry, project: full(entry) } };
    }
    if (what === 'duplicate') {
      const project = { ...structuredClone(version?.project ?? full(entry)), id: core.makeId('prj'), name: `${entry.project.name} ${version?.backup.name ? `(${version.backup.name})` : 'copy'}` };
      const copy = { project, rev: 1, jobs: [], assets: new Map(entry.assets) };
      projects.set(project.id, copy);
      clients.settle(project.id, clients.of(id)?.id ?? null);
      return { value: copy };
    }
    return null;
  }

  fill(save, projects.get('prj_edit')!.project);
  return route;
}

/** One of everything, so that a screen shows what it looks like with things in it. */
function fill(save: (body: core.SaveToShelfBody, at: number) => core.ShelfItem, project: core.Project): void {
  const ago = (hours: number) => Date.now() - hours * HOUR;
  const base = { projectId: project.id, clientId: null };
  const seq = project.sequences[project.activeSequenceId]!;
  const [overlay, broll] = ['overlay', 'broll'].map((role) => seq.tracks.find((t) => t.role === role)!.clips);
  save({ ...base, clientId: 'cli_halden', kind: 'caption', name: 'Halden orange', content: { ...core.captionPreset('slider'), activeBox: '#ff7a1a', activeColor: '#ffffff', font: 'Montserrat', weight: 900 } }, ago(3));
  save({ ...base, kind: 'caption', name: 'Quiet interview, small and low with a very long name', note: 'For the podcast', content: { ...core.captionPreset('clean'), size: 48, fill: '#ffe9b8', y: 0.32 } }, ago(30));
  save({ ...base, kind: 'title', name: 'Launch headline', content: { ...core.titleOf(overlay![0]!, 30)!, style: { ...overlay![0]!.text!.style, fill: '#ffd23f', font: 'Anton', weight: 400, uppercase: true }, in: { id: 'pop', seconds: 0.4, strength: 1 } } }, ago(4));
  save({ ...base, kind: 'look', name: 'Kitchen, warm', content: { ...core.neutralGrade(), temperature: 0.35, contrast: 0.2, saturation: 0.15, lut: 'teal-orange', lutMix: 0.5 } }, ago(5));
  save({ ...base, kind: 'effects', name: 'Old camera', content: ['grain', 'vignette', 'glow'].map((type) => ({ type, enabled: true, params: core.defaultParams(type) })) }, ago(6));
  save({ ...base, kind: 'piece', name: 'Pour with headline', picture: '/media/tall.poster.jpg', content: core.pieceOf(project, seq, [overlay![0]!.id, broll![0]!.id])! }, ago(7));
  save({ ...base, clientId: 'cli_halden', kind: 'brand', name: 'Halden', content: { ...core.emptyBrand(), name: 'Halden', colors: ['#ffffff', '#14213d', '#ff7a1a'], headingFont: 'Anton', bodyFont: 'Inter', tone: 'Plain, dry, a little proud', logoAssetId: 'ast_product', website: 'halden.example', captionPreset: 'slider' } }, ago(8));
  save({ ...base, clientId: 'cli_osmo', kind: 'brand', name: 'Osmo Tea', content: { ...core.emptyBrand(), name: 'Osmo Tea', colors: ['#fff7e8', '#23422c', '#e5a13d'], headingFont: 'Playfair Display' } }, ago(9));
  save({ ...base, clientId: 'cli_halden', kind: 'product', name: 'Halden bottle', content: {
    ...core.emptyProduct(), name: 'Halden steel bottle, 750 ml', callIt: 'the Halden bottle', url: 'https://halden.example/bottle', category: 'Drinkware', description: 'A steel bottle that keeps water cold for a day and fits every cup holder.', price: '$34',
    offer: 'Two for $58 until Sunday', benefits: ['Still cold at the end of the day', 'Does not leak in a bag'], features: ['Double wall of 18/8 steel', 'Lid with one seal'], objections: ['Another bottle?'], competitors: ['plastic bottles', 'a cup from the kiosk'], imageAssetIds: ['ast_product'],
    proof: [{ id: 'prf_1', kind: 'stat', text: '4.8 out of 5 from 2,140 reviews', source: 'Product page' }, { id: 'prf_2', kind: 'testimonial', text: 'I forgot it in the car and the ice was still there.', source: 'Review by Anna, March 2026' }],
    audiences: [{ id: 'aud_1', name: 'People who commute', pains: ['Lukewarm water by noon'], desires: ['One bottle for work and sport'], language: ['Why does every bottle leak?'], awareness: 'problem' }],
  } }, ago(8.5));
  save({ ...base, clientId: 'cli_osmo', kind: 'product', name: 'Osmo loose leaf sampler, twelve teas in a tin with a very long name', note: 'For the winter campaign', content: { ...core.emptyProduct(), name: 'Osmo loose leaf sampler', category: 'Tea', benefits: ['Twelve teas to try'] } }, ago(9.5));
  save({ ...base, kind: 'macro', name: 'Punchy shot', note: 'For every second or third shot', content: { steps: [
    { name: 'set_color', input: { clipIds: ['⟦clip⟧'], contrast: 0.25, saturation: 0.2 }, half: 'picture' },
    { name: 'set_keyframes', input: { clipId: '⟦clip⟧', path: 'transform.scale', keys: [{ t: 0, v: 1 }, { t: 0.4, v: 1.15 }], mode: 'replace' }, half: 'picture' },
    { name: 'add_effect', input: { clipIds: ['⟦clip⟧'], type: 'vignette' }, half: 'picture' },
  ] } }, ago(9.6));
  save({ ...base, clientId: 'cli_halden', kind: 'macro', name: 'Halden price over the shot', content: { steps: [
    { name: 'trim_clip', input: { clipId: '⟦clip⟧', endBy: -0.5, ripple: 'none' }, half: 'picture' },
    { name: 'add_text', input: { text: 'Two for $58', at: { '⟦after⟧': 0.2 }, duration: 1.2, preset: 'headline' }, half: 'picture' },
  ] } }, ago(9.7));
  save({ ...base, kind: 'template', name: 'Founder story, 13 seconds', withMedia: false, picture: '/media/tall.poster.jpg', note: 'Hook, two shots, product, offer' }, ago(10));
}
