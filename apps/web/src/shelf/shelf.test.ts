import {
  captionPreset, DEFAULT_TEXT_STYLE, emptyBrand, emptyHistory, emptyProduct, headlineOf, makeAsset, makeClip, makeId, makeProject, makeSequence, makeTrack, neutralGrade, type CaptionStyle, type Clip, type Product, type Project, type Sequence, type ShelfItem,
  type ShelfItemOf,
} from '@cutroom/core';
import { beforeEach, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  // Just enough of a browser for the parts that listen to the window when they are loaded.
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/', search: '' }, history: { pushState() {}, replaceState() {} } });
});
const server = vi.hoisted(() => ({ items: [] as unknown[], used: [] as string[], assets: [] as unknown[], before: () => {} }));
vi.mock('../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));
vi.mock('../lib/api', async (original) => {
  const real = await original<typeof import('../lib/api')>();
  return { ...real, api: { ...real.api, shelf: async () => server.items, useFromShelf: async (id: string) => {
    server.used.push(id);
    server.before();
    return { item: server.items.find((item) => (item as ShelfItem).id === id), assets: server.assets };
  } } };
});

const { getProject, getSequence, run, undo, useProjectStore } = await import('../state/project');
const { addPiece, addSavedTitle, applyBrand, applyCaptionStyle, applyProduct, captionsIn, draftOf, restyleTitles, setHeadline, setUsualCaptions, toggleEffects, toggleLook } = await import('./actions');
const { fillPlaces } = await import('../editor/places');
const { useApp } = await import('../state/app');
const { lacks, take } = await import('./take');
const { wearsCaptions, wearsEffects, wearsHeadline, wearsLook, wearsProduct } = await import('./use');

const FAMILY = 'House Sans';
const font = makeAsset({ id: 'ast_font', kind: 'font', name: 'House.woff2', font: { family: FAMILY, weight: 700, italic: false }, files: { original: '/font' } });

const open = (project: Project): void => useProjectStore.setState({ status: 'ready', project, history: emptyHistory(), transcripts: {}, selection: [], focus: null });
const projectOf = (tracks: Sequence['tracks'], fps: Sequence['fps'] = 30, fields: Partial<Project> = {}): Project =>
  makeProject('Test', 'edit', { sequences: { seq_1: makeSequence({ id: 'seq_1', width: 1080, height: 1920, fps, tracks }) }, activeSequenceId: 'seq_1', ...fields });
const picture = (fields: Partial<Clip> = {}): Clip => makeClip('shape', { id: 'clp_a', start: 0, duration: 90, shape: { kind: 'rect', width: 100, height: 100, fill: '#ff0000', stroke: { color: '#000000', width: 0 }, radius: 0 } as unknown as Clip['shape'], ...fields });
const clip = (id: string): Clip => getSequence().tracks.flatMap((t) => t.clips).find((c) => c.id === id)!;
const saved = <K extends ShelfItem['kind']>(kind: K, content: ShelfItemOf<K>['content'], fields: Partial<ShelfItemOf<K>> = {}): ShelfItemOf<K> => {
  const item = { id: makeId('shf'), kind, name: 'Mine', createdAt: 1, updatedAt: 1, pictureUrl: null, files: 0, sizeBytes: 0, assets: [], content, ...fields } as ShelfItemOf<K>;
  server.items = [item];
  return item;
};
const steps = () => useProjectStore.getState().history.past.length;

beforeEach(() => {
  server.used = [];
  server.assets = [];
  server.before = () => {};
  useApp.setState({ toasts: [] });
  open(projectOf([makeTrack('video', { id: 'trk_1', clips: [picture()] })]));
});

const lines = ['one two three four five six seven eight', 'nine ten eleven twelve'].map((text, i) => ({ text, start: i * 4, end: i * 4 + 4 }));
const style: CaptionStyle = { ...captionPreset('punch'), font: 'Anton', weight: 400, maxWords: 2, y: 0.3, fill: '#ffd23f', fillTo: '#ff7a1a' };
const captions = () => getSequence().tracks.find((t) => t.kind === 'video' && t.role === 'captions')!;

it('gives captions exactly the saved style, laid out again for its number of words, in one step', async () => {
  run('write_captions', { lines, preset: 'clean' });
  const before = captions();
  expect(wearsCaptions(before.captionStyle, style)).toBe(false);
  const past = steps();
  expect(await applyCaptionStyle(saved('caption', style))).toBe(true);
  expect(captions().captionStyle).toEqual(style);
  expect(wearsCaptions(captions().captionStyle, style)).toBe(true);
  expect(Math.max(...captions().clips.map((c) => c.caption!.words.flatMap((w) => w.text.split(' ')).length))).toBe(2);
  expect(steps()).toBe(past + 1);
  undo();
  expect(captions()).toEqual(before);
});

it('keeps the place somebody chose for a caption style, and not the one the app found on this timeline', async () => {
  const kept = () => take('caption', getProject(), getSequence(), []).content as CaptionStyle;
  run('write_captions', { lines, preset: 'punch' });
  // As if a face had been in the way.
  const seated = { ...captions(), captionStyle: { ...captions().captionStyle!, y: 0.34 }, captionSeat: { wish: captionPreset('punch').y, y: 0.34 } };
  open(projectOf(getSequence().tracks.map((t) => (t.id === seated.id ? seated : t))));
  expect(kept()).toEqual(captionPreset('punch'));
  run('set_caption_style', { style: { y: 0.1 } });
  expect(kept()).toEqual({ ...captionPreset('punch'), y: 0.1 });
  await setUsualCaptions(saved('caption', kept()), 'clips');
  expect(getProject().clip.recipe.captionStyle!.y).toBe(0.1);
});

it('gives the headline of clips the letters and the movement of a saved title', async () => {
  const title = { text: 'Three things', style: { ...DEFAULT_TEXT_STYLE, font: 'Anton', weight: 400, size: 50 }, width: 0.7, x: 0.1, y: 0.3, scale: 2, in: { id: 'fade', seconds: 0.4, strength: 1 } };
  await setHeadline(saved('title', title), 'clips');
  expect(getProject().clip.recipe.headlineLook).toEqual({ own: { width: 0.7, style: { ...title.style, size: 100 }, in: title.in } });
  expect(wearsHeadline(getProject().clip.recipe.headlineLook!, title)).toBe(true);
  run('add_text', { text: 'Three things', beat: 'hook', at: 0, duration: 3 });
  await setHeadline(saved('title', title), 'clip');
  expect(headlineOf(getSequence())!.text).toMatchObject({ width: 0.7, room: { size: 100 }, style: { font: 'Anton' } });
  expect(headlineOf(getSequence())!.motionIn).toMatchObject({ id: 'fade', duration: 12 });
});

it('takes the second colour of a gradient off again when the saved style has none', async () => {
  run('write_captions', { lines, preset: 'clean' });
  await applyCaptionStyle(saved('caption', style));
  const { fillTo: _none, ...plain } = style;
  await applyCaptionStyle(saved('caption', plain));
  expect(captions().captionStyle).toEqual(plain);
});

it('leaves the lines of a subtitle file as they are', async () => {
  await captionsIn(saved('caption', style), 'Import', (o) => void run('write_captions', { lines, preset: style.preset }, o));
  expect(captions().clips).toHaveLength(2);
  expect(captions().captionStyle).toEqual(style);
});

it('adds a saved title with its place and movement, also at another frame rate, and restyles others without touching their words', async () => {
  run('add_text', { text: 'New *price*', at: 0, duration: 3, x: 0.1, y: -0.2, width: 0.6, style: { font: 'Anton', fill: '#ffd23f' }, in: { id: 'pop', seconds: 0.5 }, out: { id: 'fade', seconds: 0.2 } });
  const first = getSequence().tracks.flatMap((t) => t.clips).find((c) => c.text)!;
  run('set_clip', { clipIds: [first.id], scale: 1.4, rotation: -6 });
  const { content, name } = take('title', getProject(), getSequence(), [clip(first.id)]) as { content: ShelfItemOf<'title'>['content']; name: string };
  expect(name).toBe('New price');
  open(projectOf([], 60));
  const item = saved('title', content);
  await addSavedTitle(item, 'Hello there', { at: 1 });
  const [id] = useProjectStore.getState().selection;
  expect(take('title', getProject(), getSequence(), [clip(id!)]).content).toEqual({ ...content!, text: 'Hello there' });
  expect(clip(id!)).toMatchObject({ start: 60, motionIn: { id: 'pop', duration: 30 }, motionOut: { id: 'fade', duration: 12 } });

  run('add_text', { text: 'Another one', at: 5, duration: 2, x: 0, y: 0.4 });
  const other = getSequence().tracks.flatMap((t) => t.clips).find((c) => c.text?.text === 'Another one')!;
  await restyleTitles(item, [other.id]);
  expect(clip(other.id)).toMatchObject({ start: other.start, duration: other.duration, text: { text: 'Another one', style: content!.style, width: 0.6 }, transform: { x: 0, y: 0.4, scale: 1.4, rotation: -6 }, motionIn: { id: 'pop', duration: 30 } });
});

it('replaces the whole grade of a clip, and takes it off with the next click', async () => {
  run('set_color', { clipIds: ['clp_a'], saturation: -0.5, contrast: 0.4 });
  const grade = { ...neutralGrade(), temperature: 0.3, lut: 'teal-orange', lutMix: 0.5, gain: { ...neutralGrade().gain } };
  const item = saved('look', grade);
  await toggleLook(item, [clip('clp_a')], false);
  expect(clip('clp_a').color).toEqual(grade);
  expect(wearsLook([clip('clp_a')], grade)).toBe(true);
  await toggleLook(item, [clip('clp_a')], true);
  expect(clip('clp_a').color).toEqual(neutralGrade());
});

it('puts a set of effects on top of those that are there, with animation and switches, and takes only them off again', async () => {
  open(projectOf([makeTrack('video', { id: 'trk_1', clips: [picture(), picture({ id: 'clp_b', start: 90 })] })]));
  run('add_effect', { clipIds: ['clp_a'], type: 'grain' });
  const own = clip('clp_a').effects;
  const content = take('effects', getProject(), getSequence(), [clip('clp_a')]).content as NonNullable<ShelfItemOf<'effects'>['content']>;
  const effects = [{ ...content[0]!, enabled: false }, { type: 'blur', enabled: true, params: { ...content[0]!.params }, keys: {} }] as typeof content;
  run('add_effect', { clipIds: ['clp_b'], type: 'blur' });
  const [blur] = clip('clp_b').effects;
  const [param] = Object.keys(blur!.params);
  effects[1] = { type: 'blur', enabled: true, params: { ...blur!.params }, keys: { [param!]: [{ t: 0, v: 0, ease: 'linear' }, { t: 1, v: 5, ease: 'linear' }] } };
  run('remove_effects', { clipIds: ['clp_b'] });

  const item = saved('effects', effects);
  const past = steps();
  await toggleEffects(item, [clip('clp_a'), clip('clp_b')], false);
  expect(steps()).toBe(past + 1);
  for (const id of ['clp_a', 'clp_b']) {
    expect(take('effects', getProject(), getSequence(), [clip(id)]).content).toEqual(id === 'clp_a' ? [...content, ...effects] : effects);
    expect(wearsEffects([clip(id)], effects)).toBe(true);
  }
  // A clip that has them already does not get them twice.
  run('remove_effects', { clipIds: ['clp_b'] });
  await toggleEffects(item, [clip('clp_a'), clip('clp_b')], false);
  expect(clip('clp_a').effects).toHaveLength(3);
  await toggleEffects(item, [clip('clp_a'), clip('clp_b')], true);
  expect(clip('clp_a').effects).toEqual(own);
  expect(clip('clp_b').effects).toEqual([]);
  expect(Object.keys(clip('clp_a').keyframes)).toEqual([]);
});

it('adds a piece at the given moment and selects it', async () => {
  const { content, name } = take('piece', getProject(), getSequence(), [clip('clp_a')]);
  expect(name).toBeTruthy();
  open(projectOf([], 60));
  await addPiece(saved('piece', content as ShelfItemOf<'piece'>['content']), { at: 2 });
  const [id] = useProjectStore.getState().selection;
  expect(clip(id!)).toMatchObject({ start: 120, duration: 180, kind: 'shape' });
  undo();
  expect(getSequence().tracks.flatMap((t) => t.clips)).toEqual([]);
});

it('brings the files of a brand kit along before it is used', async () => {
  const brand = { ...emptyBrand(), name: 'House', headingFont: FAMILY, headingWeight: 700, colors: ['#ffffff', '#14213d', '#ff7a1a'], tone: 'Dry', show: { name: 'House Talk', by: 'Mia', artAssetId: null } };
  server.assets = [font];
  const item = saved('brand', brand, { files: 1 });
  expect(await applyBrand(item)).toBe(true);
  expect(server.used).toEqual([item.id]);
  expect(getProject().assets.ast_font).toBeTruthy();
  expect(getProject().brand).toEqual(brand);
  undo();
  expect(getProject().brand).toEqual(emptyBrand());
});

const pan: Product = {
  ...emptyProduct(), name: 'Halden pan', price: '$79', offer: '20% off until Sunday', benefits: ['Eggs slide off'], imageAssetIds: ['ast_pan'],
  proof: [{ id: 'prf_1', kind: 'stat', text: '4.8 out of 5', source: 'Shop page' }], audiences: [{ id: 'aud_1', name: 'Home cooks', pains: ['Eggs stick'], desires: [], language: [], awareness: 'problem' }],
};

it('brings a kept product with its pictures, and leaves nothing of the one before', async () => {
  run('set_product', { name: 'Osmo tea', features: ['Loose leaves'], objections: ['Too fiddly'], price: '$12' });
  const before = getProject().ad.product;
  server.assets = [makeAsset({ id: 'ast_pan', kind: 'image', name: 'pan.png', role: 'product', files: { original: '/pan' } })];
  const item = saved('product', pan, { name: 'Halden pan', files: 1 });
  expect(wearsProduct(before, pan)).toBe(false);
  const past = steps();
  await applyProduct(item);
  expect(getProject().ad.product).toMatchObject({ name: 'Halden pan', features: [], objections: [], price: '$79', proof: [{ text: '4.8 out of 5' }], audiences: [{ name: 'Home cooks', pains: ['Eggs stick'] }], imageAssetIds: ['ast_pan'] });
  expect(getProject().assets.ast_pan).toMatchObject({ role: 'product' });
  // Its people and proof have other numbers here, and it is the same product all the same.
  expect(getProject().ad.product.proof[0]!.id).not.toBe('prf_1');
  expect(wearsProduct(getProject().ad.product, pan)).toBe(true);
  expect(steps()).toBe(past + 1);
  expect(useApp.getState().toasts.at(-1)).toMatchObject({ title: 'This project sells "Halden pan" now.', detail: expect.stringContaining('Its price and offer may have changed') });
  undo();
  expect(getProject().ad.product).toEqual(before);
});

it('keeps a product under its name once it has one, without the pictures that are lost', () => {
  const assets = Object.fromEntries([makeAsset({ id: 'ast_pan', kind: 'image', name: 'pan.png' }), makeAsset({ id: 'ast_lost', kind: 'image', name: 'lost.png', status: 'offline' })].map((a) => [a.id, a]));
  open(projectOf([], 30, { assets }));
  run('set_product', { price: '$79', imageAssetIds: ['ast_pan', 'ast_lost'] });
  expect(() => draftOf('product')).toThrow('Give the product a name first.');
  run('set_product', { name: 'Halden 26 cm carbon steel pan with a lid and a brush' });
  expect(draftOf('product')).toMatchObject({ kind: 'product', name: 'Halden 26 cm carbon steel pan with a lid and a brush', content: { price: '$79', imageAssetIds: ['ast_pan'] } });
});

it('changes nothing when another project was opened while the files were on their way', async () => {
  const other = makeProject('Other', 'edit');
  server.before = () => open(other);
  expect(await applyBrand(saved('brand', { ...emptyBrand(), name: 'House' }, { files: 1 }))).toBe(false);
  expect(getProject().brand).toEqual(emptyBrand());
  expect(steps()).toBe(0);
});

it('says what is missing before something can be saved', () => {
  const plain = [clip('clp_a')];
  const missing = (kind: Parameters<typeof lacks>[0], clips = plain) => lacks(kind, getProject(), getSequence(), clips);
  expect([missing('caption'), missing('title'), missing('look'), missing('effects'), missing('piece', []), missing('brand', []), missing('product', [])]).toEqual([
    'Write captions first, and set them the way you like them', 'Select a title on the timeline first', 'This clip has no look and no colour correction yet', 'This clip has no effects yet', 'Select the clips on the timeline first', null, 'Give the product a name first',
  ]);
  expect(() => draftOf('title', plain)).toThrow('Select a title on the timeline first.');
  expect(missing('piece')).toBeNull();
});

it('fills the places a template left, all pieces of one shot together, one after the other through the file', () => {
  const place = (id: string, name: string, start: number, duration: number): Clip => makeClip('video', { id, name, start, duration });
  const film = (id: string, duration: number) => makeAsset({ id, kind: 'video', name: `${id}.mp4`, duration, width: 1080, height: 1920, status: 'ready', files: { original: `/${id}` } });
  const assets = Object.fromEntries([film('ast_talk', 10), film('ast_pour', 1), film('ast_more', 9)].map((a) => [a.id, a]));
  open(projectOf([makeTrack('video', { id: 'trk_1', clips: [place('clp_1', 'Your picture 1', 0, 90), place('clp_2', 'Your picture 2', 90, 60), place('clp_3', 'Your picture 1', 150, 60), place('clp_4', 'Your picture 1', 210, 180)] })], 30, { assets }));
  const now = () => ['clp_1', 'clp_2', 'clp_3', 'clp_4'].map((id) => { const c = clip(id); return [c.assetId, c.sourceIn, c.duration]; });

  fillPlaces(clip('clp_3'), ['ast_talk']);
  expect(now()).toEqual([['ast_talk', 0, 90], [undefined, 0, 60], ['ast_talk', 3, 60], ['ast_talk', 0, 180]]);
  expect(steps()).toBe(1);
  undo();
  expect(now().every(([assetId]) => assetId === undefined)).toBe(true);

  // Three files for two shots: the second one is too short for its place, and the third finds none.
  fillPlaces(clip('clp_2'), ['ast_pour', 'ast_talk', 'ast_more']);
  expect(now()).toEqual([['ast_talk', 0, 90], ['ast_pour', 0, 30], ['ast_talk', 3, 60], ['ast_talk', 0, 180]]);
  expect(steps()).toBe(1);
  expect(useApp.getState().toasts.map((t) => t.title)).toEqual(['"ast_pour.mp4" is only 1.00s, so the clip got shorter.', '1 file found no empty place.']);
});
