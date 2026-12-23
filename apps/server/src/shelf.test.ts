import { captionPreset, emptyBrand, macroOf, makeAsset, neutralGrade, pieceOf, productOf, runCommand, type Asset, type FontFile, type Project, type SaveToShelfBody, type SavedPiece } from '@cutroom/core';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Library, type AssetRecord } from './library';
import { Paths } from './paths';
import { Projects } from './projects';
import { Shelf } from './shelf';
import { recorder, tempDir } from './testing';

let paths: Paths;
let events: ReturnType<typeof recorder>['events'];
let library: Library;
let projects: Projects;
let shelf: Shelf;

/** What a restart of the server does: everything is read from the disk again. */
function restart(): void {
  const { hub, events: heard } = recorder();
  events = heard;
  library = new Library(paths, hub);
  projects = new Projects(paths, library, { wake: async () => {}, stop: async () => {}, jobs: () => [], dropJobs: async () => {} });
  shelf = new Shelf(paths, library, projects, hub);
}

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  paths = new Paths(tempDir('shelf'));
  restart();
});

const created = async (name = 'Kettle'): Promise<Project> => (await projects.create({ name, kind: 'ad' })).project;

async function arrive(projectId: string, fields: Partial<Asset> = {}, extra: Partial<AssetRecord> = {}): Promise<Asset> {
  const asset = makeAsset({ kind: 'video', name: 'clip.mp4', duration: 4, width: 640, height: 360, sizeBytes: 5, mime: 'video/mp4', hasAudio: true, ...fields });
  await library.add(projectId, { asset, files: { original: 'original.mp4', poster: 'poster.jpg' }, edition: 2, ...extra });
  writeFileSync(paths.asset(projectId, asset.id, 'poster.jpg'), 'poster');
  if (!extra.linked) writeFileSync(paths.asset(projectId, asset.id, 'original.mp4'), `film ${asset.name}`);
  writeFileSync(paths.asset(projectId, asset.id, 'transcript.json'), '{"words":[]}');
  return library.asset(projectId, await library.find(projectId, asset.id));
}
const font = (family: string): FontFile => ({ family, weight: 700, italic: false });
const film = (projectId: string, assetId: string) => readFileSync(paths.asset(projectId, assetId, 'original.mp4'), 'utf8');

/** Runs edits on the project as it is open in a browser, and saves it. */
async function edit(projectId: string, ...steps: [name: string, input: unknown][]): Promise<Project> {
  const { project, rev } = await projects.open(projectId);
  const next = steps.reduce((now, [name, input]) => runCommand(now, name, input).project, project);
  await projects.save(projectId, { rev, project: next });
  return next;
}
const clipsOf = (project: Project) => project.sequences[project.activeSequenceId]!.tracks.flatMap((t) => t.clips);

const captionBody = (projectId: string, fields: Partial<SaveToShelfBody> = {}): SaveToShelfBody => ({ kind: 'caption', projectId, name: 'Loud', content: { ...captionPreset('slab'), font: 'Brandon' }, ...fields }) as SaveToShelfBody;

/** A project with a shot, a logo and a font of its own on the timeline. */
async function full() {
  const { id } = await created();
  const shot = await arrive(id, { name: 'shot.mp4', role: 'broll', tags: ['kitchen'], binId: null });
  const voice = await arrive(id, { name: 'voice.mp3', kind: 'audio', hasVideo: false });
  const logo = await arrive(id, { name: 'logo.png', kind: 'image', duration: 0, hasAudio: false });
  const type = await arrive(id, { name: 'Brandon.otf', kind: 'font', font: font('Brandon') });
  const project = await edit(id,
    ['add_clip', { assetId: shot.id, at: 0, to: 2 }], ['add_clip', { assetId: voice.id, at: 0, to: 2, role: 'voice' }], ['add_text', { text: 'New', at: 0, duration: 2, style: { font: 'Brandon' } }],
    ['set_brand', { name: 'Halden', logoAssetId: logo.id, headingFont: 'Brandon', colors: ['#ffffff', '#102030', '#ff8800'], captionPreset: 'clean' }]);
  return { id, project, shot, voice, logo, type };
}

describe('saving', () => {
  it('takes along the media something needs, and survives a restart', async () => {
    const { id, type } = await full();
    const item = await shelf.save(captionBody(id, { note: 'For gyms' }));
    expect(item).toMatchObject({ kind: 'caption', name: 'Loud', note: 'For gyms', files: 1, sizeBytes: 5, pictureUrl: null, content: { font: 'Brandon' }, assets: [{ id: type.id, files: { original: `/api/shelf/${item.id}/media/${type.id}/original.mp4?v=2` } }] });
    expect(events).toContainEqual({ type: 'shelf' });
    restart();
    expect(await shelf.list()).toEqual([item]);
    expect(await shelf.get(item.id)).toEqual(item);
  });

  it('leaves large things out of the list', async () => {
    const { id, project, shot } = await full();
    const clip = clipsOf(project).find((c) => c.assetId === shot.id)!;
    const piece = pieceOf(project, project.sequences[project.activeSequenceId]!, [clip.id])!;
    const { id: itemId } = await shelf.save({ kind: 'piece', projectId: id, name: 'Opening', content: piece, picture: `data:image/webp;base64,${Buffer.from('picture').toString('base64')}` });
    const [listed] = await shelf.list();
    expect(listed).toMatchObject({ files: 1, assets: [], content: null, facts: { seconds: 2, clips: 1, width: 1080, height: 1920 }, pictureUrl: expect.stringMatching(new RegExp(`^/api/shelf/${itemId}/picture`)) });
    expect(await shelf.get(itemId)).toMatchObject({ content: JSON.parse(JSON.stringify(piece)), assets: [{ name: 'shot.mp4', tags: ['kitchen'] }] });
    const { path, mime } = await shelf.picture(itemId);
    expect([readFileSync(path, 'utf8'), mime]).toEqual(['picture', 'image/webp']);
  });

  it('takes along what a macro adds to a video, under the id its steps know it by', async () => {
    const { id, project, shot, logo } = await full();
    const made = [['set_clip', { clipIds: [clipsOf(project)[0]!.id], scale: 1.2 }], ['add_clip', { assetId: logo.id, at: 0, duration: 1 }]].map(([name, input]) => ({ name: name as string, input, output: {}, before: project }));
    const { steps } = macroOf([{ made }]);
    const item = await shelf.save({ kind: 'macro', projectId: id, name: 'Logo and push', content: { steps } });
    expect(item).toMatchObject({ files: 1, assets: [{ id: logo.id }], content: { steps: [{ name: 'set_clip', half: 'picture' }, { name: 'add_clip', input: { assetId: logo.id } }] } });
    expect(JSON.stringify(item.content)).not.toContain(shot.id);
    const other = await created('Mug');
    const { assets } = await shelf.use(item.id, other.id);
    expect(assets.map((a) => [a.id, a.name])).toEqual([[logo.id, 'logo.png']]);
  });

  it('gives two things of one kind two names', async () => {
    const { id } = await created();
    const plain = (name: string): SaveToShelfBody => ({ kind: 'look', projectId: id, name, content: neutralGrade() });
    await shelf.save(plain('Warm'));
    const second = await shelf.save(plain('Warm'));
    await shelf.save(captionBody(id, { name: 'Warm' }));
    expect((await shelf.list()).map((i) => i.name).sort()).toEqual(['Warm', 'Warm', 'Warm 2']);
    expect((await shelf.change(second.id, { name: 'Warm' })).name).toBe('Warm 2');
    expect((await shelf.change(second.id, { name: 'warm' })).name).toBe('warm 2');
    expect(await shelf.change(second.id, { name: 'Cold', note: 'Night' })).toMatchObject({ name: 'Cold', note: 'Night' });
  });

  it('can take the place of an older one', async () => {
    const { id } = await full();
    const old = await shelf.save(captionBody(id));
    const next = await shelf.save(captionBody(id, { replaces: old.id, content: captionPreset('comic') } as Partial<SaveToShelfBody>));
    expect(await shelf.list()).toEqual([next]);
    expect(next).toMatchObject({ name: 'Loud', createdAt: old.createdAt, content: { preset: 'comic' }, files: 0 });
    expect(readdirSync(paths.shelf)).toEqual([next.id]);
    await expect(shelf.save({ kind: 'look', projectId: id, name: 'Loud', content: neutralGrade(), replaces: next.id })).rejects.toMatchObject({ code: 'invalid' });
  });

  it('says what is missing, and leaves nothing half done behind', async () => {
    const { id, project, shot } = await full();
    const piece = pieceOf(project, project.sequences[project.activeSequenceId]!, clipsOf(project).map((c) => c.id))!;
    const body: SaveToShelfBody = { kind: 'piece', projectId: id, name: 'Opening', content: piece };
    await library.change(id, shot.id, (r) => void (r.asset.status = 'processing'));
    await expect(shelf.save(body)).rejects.toMatchObject({ code: 'busy', message: expect.stringContaining('shot.mp4') });
    await library.change(id, shot.id, (r) => void (r.asset.status = 'ready'));
    rmSync(paths.asset(id, shot.id, 'original.mp4'));
    await expect(shelf.save(body)).rejects.toMatchObject({ code: 'not_found', message: expect.stringContaining('shot.mp4') });
    await expect(shelf.save(captionBody('prj_nothere0001'))).rejects.toMatchObject({ code: 'not_found' });
    await expect(shelf.save(captionBody(id, { picture: 'data:image/svg+xml;base64,PHN2Zz4=' }))).rejects.toMatchObject({ code: 'invalid' });
    expect(readdirSync(paths.shelf)).toEqual([]);
    expect(await shelf.list()).toEqual([]);
  });

  it('copies a file that was only linked, so that it can go', async () => {
    const outside = join(paths.dataDir, 'drive');
    mkdirSync(outside);
    writeFileSync(join(outside, 'big.mp4'), 'first version');
    const { id } = await created();
    const linked = await arrive(id, { name: 'big.mp4', linkedPath: join(outside, 'big.mp4') }, { linked: { path: join(outside, 'big.mp4'), sizeBytes: 13, mtimeMs: 1 } });
    const project = await edit(id, ['add_clip', { assetId: linked.id, at: 0, to: 1 }]);
    const item = await shelf.save({ kind: 'piece', projectId: id, name: 'Shot', content: pieceOf(project, project.sequences[project.activeSequenceId]!, clipsOf(project).map((c) => c.id))! });
    writeFileSync(join(outside, 'big.mp4'), 'changed later');
    rmSync(outside, { recursive: true });
    const other = await created('Other');
    const { assets } = await shelf.use(item.id, other.id);
    expect(film(other.id, linked.id)).toBe('first version');
    expect(assets[0]).not.toHaveProperty('linkedPath');
    expect(await library.find(other.id, linked.id)).not.toHaveProperty('linked');
  });
});

describe('using', () => {
  it('brings the media into the project, once, and works after the project it came from is gone', async () => {
    const { id, project, shot, type } = await full();
    const item = await shelf.save({ kind: 'piece', projectId: id, name: 'Opening', content: pieceOf(project, project.sequences[project.activeSequenceId]!, clipsOf(project).map((c) => c.id))! });
    await projects.remove(id);
    const other = await created('Other');
    const use = await shelf.use(item.id, other.id);
    expect(use.assets.map((a) => a.name).sort()).toEqual(['Brandon.otf', 'shot.mp4', 'voice.mp3']);
    expect(use.assets.find((a) => a.id === shot.id)).toMatchObject({ status: 'ready', role: 'broll', files: { original: `/media/${other.id}/${shot.id}/original.mp4?v=2` } });
    expect(film(other.id, shot.id)).toBe('film shot.mp4');
    expect(readFileSync(paths.asset(other.id, shot.id, 'transcript.json'), 'utf8')).toBe('{"words":[]}');
    // The way the browser goes on: it takes in the media, then puts the piece on the timeline.
    const { from, sequences } = use.item.content as SavedPiece;
    const next = await edit(other.id, ['add_assets', { assets: use.assets }], ['add_piece', { from, sequences, at: 1 }]);
    expect(clipsOf(next).map((c) => c.start)).toEqual([30, 30, 30]);

    await shelf.remove(item.id);
    expect(film(other.id, shot.id)).toBe('film shot.mp4');
    restart();
    expect((await projects.open(other.id)).project.assets[type.id]).toMatchObject({ status: 'ready', font: { family: 'Brandon' } });
  });

  it('does not copy again what the project has, not even what was just thrown away there', async () => {
    const { id, type } = await full();
    const item = await shelf.save(captionBody(id));
    await library.change(id, type.id, (r) => void Object.assign(r.asset, { name: 'My font' }));
    events.length = 0;
    expect((await shelf.use(item.id, id)).assets).toMatchObject([{ id: type.id, name: 'My font' }]);
    expect(events).toEqual([]);
    await library.change(id, type.id, (r) => void (r.trashedAt = Date.now()));
    await Promise.all([shelf.use(item.id, id), shelf.use(item.id, id)]);
    expect((await library.find(id, type.id)).trashedAt).toBeUndefined();
    expect((await library.find(id, type.id)).asset.name).toBe('My font');
  });

  it('repairs media that is broken in the project', async () => {
    const { id, type } = await full();
    const item = await shelf.save(captionBody(id));
    rmSync(paths.asset(id, type.id, 'original.mp4'));
    await library.change(id, type.id, (r) => void Object.assign(r.asset, { status: 'offline', name: 'My font' }));
    expect((await shelf.use(item.id, id)).assets).toMatchObject([{ id: type.id, status: 'ready', name: 'My font' }]);
    expect(film(id, type.id)).toBe('film Brandon.otf');
  });

  it('says so when it is gone, or its files are', async () => {
    const { id, type } = await full();
    const item = await shelf.save(captionBody(id));
    const other = await created('Other');
    rmSync(paths.saved(item.id, 'media', type.id), { recursive: true });
    await expect(shelf.use(item.id, other.id)).rejects.toMatchObject({ code: 'damaged', message: expect.stringContaining('Brandon.otf') });
    await shelf.remove(item.id);
    for (const bad of [item.id, '../../projects', 'prj_0000000001']) await expect(shelf.use(bad, other.id), bad).rejects.toMatchObject({ code: 'not_found', status: 404 });
    await expect(shelf.remove(item.id)).rejects.toMatchObject({ code: 'not_found' });
  });
});

describe('brand kits', () => {
  it('one of them can be what every new project starts with, logo and fonts included', async () => {
    const { id, project, logo, type } = await full();
    const save = (name: string) => shelf.save({ kind: 'brand', projectId: id, name, content: { ...project.brand, name } });
    const [first, second] = [await save('Halden'), await save('Osmo')];
    await shelf.change(first.id, { standard: true });
    await shelf.change(second.id, { standard: true });
    expect((await shelf.list()).filter((i) => i.standard).map((i) => i.name)).toEqual(['Osmo']);
    await shelf.change(second.id, { standard: false });
    expect((await created('Without')).brand).toEqual(emptyBrand());
    await shelf.change(first.id, { standard: true });
    restart();
    const fresh = await created('With');
    expect(fresh.brand).toMatchObject({ name: 'Halden', logoAssetId: logo.id, headingFont: 'Brandon', colors: ['#ffffff', '#102030', '#ff8800'] });
    expect(Object.keys(fresh.assets).sort()).toEqual([logo.id, type.id].sort());
    expect(fresh.assets[type.id]).toMatchObject({ status: 'ready', files: { original: `/media/${fresh.id}/${type.id}/original.mp4?v=2` } });
    expect([fresh.ad.captionPreset, fresh.clip.recipe.captionPreset]).toEqual(['clean', 'clean']);
    // The first thing a person does must not find a project that is in the way.
    expect(await projects.save(fresh.id, { rev: 1, project: fresh })).toEqual({ rev: 2 });
    // A newer version of the kit goes on being the standard.
    const next = await shelf.save({ kind: 'brand', projectId: id, name: 'Halden', content: { ...project.brand, website: 'halden.example' }, replaces: first.id });
    expect(next.standard).toBe(true);
    expect((await created('Again')).brand.website).toBe('halden.example');
  });

  it('nothing else can', async () => {
    const { id } = await full();
    const item = await shelf.save(captionBody(id));
    await expect(shelf.change(item.id, { standard: true })).rejects.toMatchObject({ code: 'invalid' });
  });
});

describe('products', () => {
  it('come with their pictures into another ad, also after the first one is gone', async () => {
    const { id } = await created();
    const pan = await arrive(id, { name: 'pan.png', kind: 'image', role: 'product', duration: 0, hasAudio: false });
    const box = await arrive(id, { name: 'box.png', kind: 'image', role: 'product', duration: 0, hasAudio: false });
    const project = await edit(id, ['set_product', {
      name: 'Halden pan', price: '$79', offer: '20% off until Sunday', benefits: ['Eggs slide off'], proof: [{ kind: 'stat', text: '4.8 out of 5', source: 'Shop page' }], audiences: [{ name: 'Home cooks', pains: ['Eggs stick'] }],
      imageAssetIds: [pan.id, box.id],
    }]);
    const item = await shelf.save({ kind: 'product', projectId: id, name: 'Halden pan', content: productOf(project) });
    expect(item).toMatchObject({ kind: 'product', files: 2, content: { price: '$79', audiences: [{ pains: ['Eggs stick'] }] } });
    expect((await shelf.list())[0]).toMatchObject({ content: { name: 'Halden pan' }, assets: [{ id: pan.id }, { id: box.id }] });
    await projects.remove(id);
    restart();
    const other = await created('Other');
    const { item: used, assets } = await shelf.use(item.id, other.id);
    const next = await edit(other.id, ['add_assets', { assets }], ['set_product', used.content]);
    expect(next.ad.product).toMatchObject({ name: 'Halden pan', offer: '20% off until Sunday', proof: [{ text: '4.8 out of 5', source: 'Shop page' }], imageAssetIds: [pan.id, box.id] });
    expect([film(other.id, pan.id), film(other.id, box.id)]).toEqual(['film pan.png', 'film box.png']);
  });

  it('are what a new project may start with only when they are chosen', async () => {
    const { id, project } = await full();
    const item = await shelf.save({ kind: 'product', projectId: id, name: 'Halden pan', content: productOf(project) });
    await expect(shelf.change(item.id, { standard: true })).rejects.toMatchObject({ code: 'invalid' });
    expect((await created('Next')).ad.product.name).toBe('');
  });
});

describe('templates', () => {
  const save = (projectId: string, withMedia: boolean) => shelf.save({ kind: 'template', projectId, name: withMedia ? 'Whole' : 'Bare', withMedia });

  it('without media start a project with places to fill, and the brand', async () => {
    const { id, logo, type } = await full();
    const item = await save(id, false);
    expect(item).toMatchObject({ files: 2, facts: { project: 'ad', clips: 2, places: 1, seconds: 2 } });
    await projects.remove(id);
    const { project } = await projects.create({ name: 'Pan', kind: 'edit', template: item.id });
    expect(project).toMatchObject({ name: 'Pan', kind: 'ad', brand: { name: 'Halden', logoAssetId: logo.id } });
    expect(project.id).not.toBe(id);
    expect(Object.keys(project.assets).sort()).toEqual([logo.id, type.id].sort());
    expect(clipsOf(project).map((c) => [c.kind, c.name, c.assetId])).toEqual([['video', 'Your picture 1', undefined], ['text', 'New', undefined]]);
  });

  it('with media start a project with everything in it, as often as wanted', async () => {
    const { id, project: source, shot } = await full();
    const item = await save(id, true);
    expect(item.facts).not.toHaveProperty('places');
    const [one, two] = [(await projects.create({ name: 'One', kind: 'ad', template: item.id })).project, (await projects.create({ name: 'Two', kind: 'ad', template: item.id })).project];
    expect(one.id).not.toBe(two.id);
    expect(clipsOf(one)).toEqual(clipsOf(source));
    expect(one.assets[shot.id]).toMatchObject({ status: 'ready', files: { original: `/media/${one.id}/${shot.id}/original.mp4?v=2` } });
    await shelf.remove(item.id);
    await projects.remove(id);
    await projects.remove(one.id);
    expect(film(two.id, shot.id)).toBe('film shot.mp4');
  });

  it('come before the standard brand kit', async () => {
    const { id, project } = await full();
    const item = await save(id, false);
    const brand = await shelf.save({ kind: 'brand', projectId: id, name: 'Osmo', content: { ...project.brand, name: 'Osmo' } });
    await shelf.change(brand.id, { standard: true });
    expect((await projects.create({ name: 'Pan', kind: 'ad', template: item.id })).project.brand.name).toBe('Halden');
  });

  it('leave no broken project behind when one cannot be started', async () => {
    const { id, type } = await full();
    const item = await save(id, false);
    rmSync(paths.saved(item.id, 'media', type.id), { recursive: true });
    await expect(projects.create({ name: 'Pan', kind: 'ad', template: item.id })).rejects.toMatchObject({ code: 'damaged' });
    const look = await shelf.save({ kind: 'look', projectId: id, name: 'Warm', content: neutralGrade() });
    for (const bad of [look.id, 'shf_nothere', '../x']) await expect(projects.create({ name: 'Pan', kind: 'ad', template: bad }), bad).rejects.toBeInstanceOf(Error);
    expect((await projects.list()).map((p) => p.name)).toEqual(['Kettle']);
    expect(readdirSync(paths.projects)).toEqual([id]);
  });
});

describe('damage', () => {
  it('to one item leaves the others alone, and leftovers of a crash are cleared away', async () => {
    const { id } = await full();
    const [fine, broken] = [await shelf.save(captionBody(id)), await shelf.save(captionBody(id, { name: 'Broken' }))];
    writeFileSync(paths.saved(broken.id, 'item.json'), '{"item":');
    mkdirSync(join(paths.shelf, 'shf_abcdefg.tmp', 'media'), { recursive: true });
    restart();
    expect((await shelf.list()).map((i) => i.id)).toEqual([fine.id]);
    expect(readdirSync(paths.shelf).sort()).toEqual([fine.id, broken.id].sort());
    expect(existsSync(paths.saved(broken.id, 'media'))).toBe(true);
  });
});
