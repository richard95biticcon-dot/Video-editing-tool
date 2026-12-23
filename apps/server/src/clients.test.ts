import { emptyBrand, emptyProduct, makeAsset, runCommand, type Asset, type OpenProject, type Project, type SaveToShelfBody, type Voice } from '@cutroom/core';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Clients } from './clients';
import { Finder } from './finder';
import { Library } from './library';
import { callOutside, type Room } from './outside/tools';
import { Paths } from './paths';
import { Projects } from './projects';
import { Shelf } from './shelf';
import { recorder, tempDir } from './testing';

let paths: Paths;
let events: ReturnType<typeof recorder>['events'];
let library: Library;
let projects: Projects;
let shelf: Shelf;
let clients: Clients;
let finder: Finder;

function restart(): void {
  const { hub, events: heard } = recorder();
  events = heard;
  library = new Library(paths, hub);
  projects = new Projects(paths, library, { wake: async () => {}, stop: async () => {}, jobs: () => [], dropJobs: async () => {} });
  shelf = new Shelf(paths, library, projects, hub);
  clients = new Clients(paths, projects, shelf, hub);
  finder = new Finder(paths, clients);
}

beforeEach(() => {
  paths = new Paths(tempDir('clients'));
  restart();
});

async function arrive(projectId: string, fields: Partial<Asset> = {}): Promise<Asset> {
  const asset = makeAsset({ kind: 'image', name: 'logo.png', width: 640, height: 360, sizeBytes: 5, mime: 'image/png', ...fields });
  await library.add(projectId, { asset, files: { original: 'original.png' }, edition: 0 });
  writeFileSync(paths.asset(projectId, asset.id, 'original.png'), asset.name);
  return library.asset(projectId, await library.find(projectId, asset.id));
}
async function edit(projectId: string, ...steps: [name: string, input: unknown][]): Promise<Project> {
  const { project, rev } = await projects.open(projectId);
  const next = steps.reduce((now, [name, input]) => runCommand(now, name, input).project, project);
  await projects.save(projectId, { rev, project: next });
  return next;
}
const start = (name: string, client?: string, more: object = {}): Promise<OpenProject> => projects.create({ name, kind: 'ad', ...(client ? { client } : {}), ...more });
const brand = (projectId: string, name: string, more: object = {}): SaveToShelfBody => ({ kind: 'brand', projectId, name, content: { ...emptyBrand(), name, ...more } }) as SaveToShelfBody;
const product = (projectId: string, name: string, more: object = {}): SaveToShelfBody => ({ kind: 'product', projectId, name, content: { ...emptyProduct(), name, ...more } }) as SaveToShelfBody;

/** Two clients with a brand kit, a product and a template each. Everything of Osmo says OSMO, so that it shows wherever it does not belong. */
async function two() {
  const halden = await clients.add({ name: 'Halden', color: 'blue' });
  const osmo = await clients.add({ name: 'OSMO Tea', color: 'green', note: 'OSMO pays late' });
  const theirs = (await start('OSMO spring', osmo.id)).project;
  const logo = await arrive(theirs.id, { name: 'OSMO-logo.png' });
  const pack = await arrive(theirs.id, { name: 'OSMO-pack.png' });
  await edit(theirs.id, ['set_brand', { name: 'OSMO', logoAssetId: logo.id, avoid: ['OSMO sale'] }], ['set_product', { name: 'OSMO sampler', imageAssetIds: [pack.id] }], ['add_text', { text: 'OSMO, slowly', at: 0, duration: 2 }]);
  await shelf.save(brand(theirs.id, 'OSMO kit', { logoAssetId: logo.id, captionPreset: 'clean' }));
  await shelf.save(product(theirs.id, 'OSMO sampler', { imageAssetIds: [pack.id] }));
  const template = await shelf.save({ kind: 'template', projectId: theirs.id, name: 'OSMO look', withMedia: false });
  const own = (await start('Bottle ads', halden.id)).project;
  await shelf.save(brand(own.id, 'Halden kit'));
  await shelf.save(product(own.id, 'Halden bottle'));
  return { halden, osmo, own, theirs, template, logo, pack };
}
const everything = async (projectId: string): Promise<string> => JSON.stringify([await projects.open(projectId), await shelf.list(projectId)]);

describe('clients', () => {
  it('have a name of their own, and survive a restart', async () => {
    const first = await clients.add({ name: 'Halden', color: 'blue', note: 'Bottles' });
    expect(events).toEqual([{ type: 'clients' }]);
    expect((await clients.add({ name: 'halden', color: 'red' })).name).toBe('halden 2');
    await clients.edit(first.id, { name: 'Halden GmbH', away: true });
    restart();
    expect(await clients.list()).toMatchObject([{ name: 'halden 2' }, { id: first.id, name: 'Halden GmbH', color: 'blue', note: 'Bottles', away: true }]);
  });

  it('can only be deleted when nothing belongs to them, so that nothing is lost sight of', async () => {
    const { halden, own } = await two();
    await expect(clients.remove(halden.id)).rejects.toThrow('1 project and 2 saved things still belong to "Halden".');
    await projects.remove(own.id);
    for (const item of await shelf.list()) if (item.clientId === halden.id) await shelf.remove(item.id);
    await clients.remove(halden.id);
    expect((await clients.list()).map((c) => c.name)).toEqual(['OSMO Tea']);
    await expect(clients.find(halden.id)).rejects.toThrow('That client does not exist.');
    await expect(start('Nobody', halden.id)).rejects.toThrow('That client does not exist.');
    // Nothing half made stays behind.
    expect((await projects.list()).map((p) => p.name)).toEqual(['OSMO spring']);
  });

  it('a list that cannot be read is put aside and costs no project', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await two();
    writeFileSync(paths.clients, '{"clients": [');
    restart();
    expect(await clients.list()).toEqual([]);
    expect(await clients.summaries()).toHaveLength(2);
    expect(readdirSync(paths.dataDir).filter((name) => name.startsWith('clients.json.damaged-'))).toHaveLength(1);
  });
});

describe('a new project', () => {
  it('starts with the brand kit and the only product of its client, and their files', async () => {
    const { osmo, logo, pack } = await two();
    const { project, client } = await start('Summer', osmo.id);
    expect(client).toMatchObject({ id: osmo.id, name: 'OSMO Tea' });
    expect(project).toMatchObject({ brand: { logoAssetId: logo.id }, ad: { product: { name: 'OSMO sampler' }, captionPreset: 'clean' }, clip: { recipe: { captionPreset: 'clean' } } });
    expect(Object.keys(project.assets).sort()).toEqual([logo.id, pack.id].sort());
    expect((await clients.summaries()).find((p) => p.id === project.id)?.clientId).toBe(osmo.id);
  });

  it('takes the product that was chosen, and none when there is a choice nobody made', async () => {
    const { halden, osmo, own } = await two();
    const mug = await shelf.save(product(own.id, 'Halden mug'));
    expect((await start('One', halden.id)).project.ad.product.name).toBe('');
    expect((await start('Two', halden.id, { product: mug.id })).project.ad.product.name).toBe('Halden mug');
    expect((await start('Three', osmo.id, { product: null })).project.ad.product.name).toBe('');
    await expect(start('Four', osmo.id, { product: mug.id })).rejects.toThrow('That saved item does not exist.');
  });

  it('for nobody in particular starts as before, with the standard kit that belongs to nobody', async () => {
    const { osmo, own } = await two();
    const [kit] = (await shelf.list()).filter((item) => item.clientId === osmo.id && item.kind === 'brand');
    await shelf.change(kit!.id, { standard: true });
    expect((await start('Plain')).project.brand.name).toBe('');
    const house = await shelf.save({ ...brand(own.id, 'House'), clientId: null });
    await shelf.change(house.id, { standard: true });
    const { project, client } = await start('Plain again');
    expect([project.brand.name, client]).toEqual(['House', undefined]);
    // Both are the first choice, each for its own.
    expect((await shelf.list()).filter((item) => item.standard).map((item) => item.name).sort()).toEqual(['House', 'OSMO kit']);
  });

  it('from a template: that of a client stays with the client, a shared one is dressed for whom it is used', async () => {
    const { halden, osmo, own: bottles, template } = await two();
    const own = await projects.create({ name: 'Autumn', kind: 'ad', template: template.id });
    expect([own.client?.id, own.project.ad.product.name]).toEqual([osmo.id, 'OSMO sampler']);
    await expect(start('Stolen', halden.id, { template: template.id })).rejects.toThrow('That template does not exist.');

    await shelf.change(template.id, { clientId: null });
    const dressed = await start('From a shared one', halden.id, { template: template.id });
    expect(dressed.project.brand.name).toBe('Halden kit');
    expect(dressed.project.ad.product.name).toBe('Halden bottle');
    // The titles are part of the design that was shared on purpose. Kit, product and their files are not.
    const { sequences: _design, ...rest } = dressed.project;
    expect(JSON.stringify(rest)).not.toContain('OSMO');
    expect(existsSync(paths.project(dressed.project.id, 'media'))).toBe(false);

    // A template about one product is not made about another, and gets no pictures of it.
    const about = await shelf.save({ kind: 'template', projectId: (await start('Flask', halden.id, { product: null })).project.id, name: 'Plain', withMedia: false });
    const photo = await arrive(bottles.id, { name: 'mug.png' });
    await shelf.save({ ...product(bottles.id, 'Halden bottle', { imageAssetIds: [photo.id] }), replaces: (await shelf.list(bottles.id)).find((i) => i.kind === 'product')!.id });
    const second = await start('Plain one', halden.id, { template: about.id });
    expect([second.project.ad.product.name, Object.keys(second.project.assets)]).toEqual(['Halden bottle', [photo.id]]);
  });
});

describe('what belongs to one client', () => {
  it('never shows in a project of another, or of nobody', async () => {
    const { own } = await two();
    expect(await everything(own.id)).toContain('Halden');
    expect(await everything(own.id)).not.toContain('OSMO');
    const { project: plain } = await start('Plain');
    expect(await everything(plain.id)).not.toMatch(/OSMO|Halden/);
  });

  it('cannot be used there either, not even by its id', async () => {
    const { own, template } = await two();
    for (const item of (await shelf.list()).filter((i) => i.name.startsWith('OSMO'))) await expect(shelf.use(item.id, own.id)).rejects.toThrow('That saved item does not exist.');
    await expect(shelf.save({ ...brand(own.id, 'Mine'), replaces: template.id })).rejects.toThrow('something else');
  });

  it('does not show through the names of other things', async () => {
    const { own, theirs } = await two();
    const [first, second] = [await shelf.save(brand(theirs.id, 'Kit')), await shelf.save(brand(own.id, 'Kit'))];
    expect([first.name, second.name]).toEqual(['Kit', 'Kit']);
    expect((await shelf.save(brand(own.id, 'Kit'))).name).toBe('Kit 2');
  });

  it('is there for everybody once a person has said so, and gets a name of its own among the others', async () => {
    const { own, theirs, osmo } = await two();
    const warm = (projectId: string) => shelf.save({ kind: 'effects', projectId, name: 'Warm', content: [{ type: 'grain', enabled: true, params: {} }] });
    const [mine, other] = [await warm(own.id), await warm(theirs.id)];
    expect((await shelf.list(own.id)).map((i) => i.id)).not.toContain(other.id);
    expect(await shelf.change(other.id, { clientId: null })).not.toHaveProperty('clientId');
    expect((await shelf.list(own.id)).map((i) => i.id)).toEqual(expect.arrayContaining([mine.id, other.id]));
    expect((await shelf.change(mine.id, { clientId: null })).name).toBe('Warm 2');
    expect((await shelf.change(mine.id, { clientId: osmo.id })).clientId).toBe(osmo.id);
  });

  it('copied voices are only heard by the client they were copied for', async () => {
    const { own, theirs } = await two();
    const voice = (id: string, name: string): Voice => ({ id, provider: 'elevenlabs', name, about: '', labels: {} });
    await clients.keepVoice(theirs.id, voice('v1', 'Olga of OSMO'));
    const all = [voice('v1', 'Olga of OSMO'), voice('v2', 'Rachel')];
    restart();
    expect((await clients.voicesFor(own.id, all)).map((v) => v.id)).toEqual(['v2']);
    expect((await clients.voicesFor(theirs.id, all)).map((v) => v.id)).toEqual(['v1', 'v2']);
    expect((await clients.voicesFor((await start('Plain')).project.id, all)).map((v) => v.id)).toEqual(['v2']);
  });
});

describe('the place of a project', () => {
  it('is renamed, put away and moved without touching what is in it', async () => {
    const { halden, own } = await two();
    const before = await projects.open(own.id);
    await clients.place(own.id, { away: true });
    expect(events.at(-1)).toMatchObject({ type: 'clients', projectId: own.id, client: { id: halden.id } });
    expect((await clients.place(own.id, { clientId: null }))).toMatchObject({ id: own.id, away: true });
    expect((await projects.open(own.id)).rev).toBe(before.rev);
    const named = await clients.place(own.id, { name: 'Bottle ads, May', away: false });
    expect(named).toMatchObject({ name: 'Bottle ads, May', updatedAt: (await projects.list()).find((p) => p.id === own.id)!.updatedAt });
    expect(named).not.toHaveProperty('away');
    expect(named).not.toHaveProperty('clientId');
    restart();
    expect((await projects.open(own.id)).project.name).toBe('Bottle ads, May');
    await expect(clients.place('prj_0000000000', { away: true })).rejects.toThrow('That project does not exist.');
  });

  it('with a new client it can take on their kit and product, and leaves the files of the old ones behind', async () => {
    const { halden, theirs, logo, pack } = await two();
    const film = await arrive(theirs.id, { name: 'steam.png' });
    await clients.place(theirs.id, { clientId: halden.id, dress: true });
    const { project, client } = await projects.open(theirs.id);
    expect(client?.name).toBe('Halden');
    expect([project.brand.name, project.brand.avoid, project.ad.product.name]).toEqual(['Halden kit', [], 'Halden bottle']);
    expect(Object.keys(project.assets)).toEqual([film.id]);
    // Its earlier state is still there to go back to, with those files.
    const [earlier] = await projects.backups(theirs.id);
    expect(Object.keys((await projects.look(theirs.id, earlier!.id)).assets).sort()).toEqual([logo.id, pack.id].sort());
  });

  it('a copy belongs to the same client, and a deleted project leaves no trace', async () => {
    const { own, halden } = await two();
    const copy = await projects.duplicate(own.id);
    expect(copy.client?.id).toBe(halden.id);
    await projects.remove(copy.project.id);
    expect(readFileSync(paths.clients, 'utf8')).not.toContain(copy.project.id);
    expect(existsSync(paths.project(copy.project.id))).toBe(false);
  });
});

describe('finding projects', () => {
  it('by what is written and said in them, also when it changed meanwhile', async () => {
    const { own, theirs } = await two();
    const ids = async (query: string) => (await finder.find(query)).map((p) => p.id);
    expect(await finder.find('slowly')).toEqual([{ id: theirs.id, found: [{ where: 'title', text: 'OSMO, slowly' }] }]);
    expect(await ids('halden')).toEqual([own.id]);
    // The name of the client counts for every project of theirs.
    expect(await ids('tea sampler')).toEqual([theirs.id]);
    expect(await ids('sourdough')).toEqual([]);

    const { id } = await arrive(own.id, { name: 'talk.mov' });
    const words = 'Nobody bakes sourdough in a bottle.'.split(' ').map((text, i) => ({ text, start: i, end: i + 0.5 }));
    writeFileSync(paths.asset(own.id, id, 'transcript.json'), JSON.stringify({ assetId: id, language: 'en', provider: 'test', words }));
    await edit(own.id);
    expect(await finder.find('sourdough bottle')).toEqual([{ id: own.id, found: [{ where: 'said', text: 'Nobody bakes sourdough in a bottle.' }] }]);
    await edit(own.id, ['set_product', { name: 'Kettle' }]);
    expect(await ids('kettle')).toEqual([own.id]);
  });
});

describe('other assistants', () => {
  it('hear of one client at a time, and never of others by name', async () => {
    const { own, theirs, halden } = await two();
    await start('Plain');
    const desk = { openProject: own.id as string | null, hasWindow: true, seen: () => {}, call: async (_: string, name: string, input: unknown) => ({ text: `${name} ${JSON.stringify(input)}` }), shows: async () => true, wait: async () => ({ text: '' }) };
    const ask = async (name: string, input: object = {}) => (await callOutside({ desk, projects, clients, url: () => '', openBrowser: () => true } as unknown as Room, 'Claude Code', name, input)).text;

    const listed = await ask('list_projects');
    expect(listed).toContain('Projects of the client "Halden":');
    expect(listed).toContain('"Bottle ads" (ads)');
    expect(listed).toContain('2 more are not shown');
    expect(listed).not.toMatch(/OSMO|Plain/);
    expect(await ask('list_projects', { client: 'Osmo' })).toBe('No client is called "Osmo". Ask the person how it is written.');
    expect(await ask('list_projects', { client: 'osmo tea' })).toContain('"OSMO spring"');

    expect(await ask('create_project', { name: 'Mug ads', kind: 'ad' })).toContain('for the client "Halden"');
    expect((await clients.summaries()).filter((p) => p.clientId === halden.id)).toHaveLength(2);
    expect(await ask('open_project', { projectId: own.id })).not.toContain('not made for the client');
    expect(await ask('open_project', { projectId: theirs.id })).toContain('Nothing you know from there may go into it');

    desk.openProject = null;
    const free = await ask('list_projects');
    expect(free).toContain('"Plain"');
    expect(free).not.toMatch(/OSMO|Halden|Bottle/);
  });
});
