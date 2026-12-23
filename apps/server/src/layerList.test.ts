import type { ImportResult, LayerInfo, LayersOfFile } from '@cutroom/core';
import { execFileSync } from 'node:child_process';
import { createReadStream, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { isFinished } from './jobs';
import { listLayers } from './layerList';
import { openLayers } from './layers';
import { apiRoutes } from './routes';
import { createServices, type MediaServices } from './services';
import { photoshop, pixel, tempDir, testConfig, trusted, until } from './testing';
import { layered, named, type Design, type Named } from './testingPsd';

const dir = tempDir('layerList');
let files = 0;
const write = (design: Design, name = `${++files}.psd`) => layered(join(dir, name), design);
const solid = (...colour: number[]) => () => colour;
const facts = (head: number[], values: Named) => Buffer.concat([...head.map((n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; }), named(values)]);

async function list(design: Design): Promise<LayersOfFile> {
  const psd = await openLayers(write(design));
  try {
    return listLayers(psd);
  } finally {
    await psd.close();
  }
}
const flat = (layers: LayerInfo[]): LayerInfo[] => layers.flatMap((l) => [l, ...flat(l.layers ?? [])]);
const byName = ({ layers }: LayersOfFile, name: string) => flat(layers).find((l) => l.name === name)!;

/** A bottle with a shadow in a group, a headline above it, and a background below. */
const POSTER: Design = {
  width: 40, height: 20,
  layers: [
    { name: 'Background', paint: solid(1, 1, 1) },
    { name: 'Product', opacity: 128, layers: [
      { name: 'Shadow', at: [10, 14, 10, 4], paint: solid(0, 0, 0), blend: 'mul ', opacity: 128 },
      // Only the inner part of its rectangle can be seen.
      { name: 'Bottle', at: [8, 4, 14, 12], paint: (x, y) => [1, 0, 0, x > 1 && x < 12 && y > 0 ? 1 : 0] },
      { name: 'Old bottle', at: [0, 0, 8, 8], paint: solid(0, 1, 0), hidden: true },
    ] },
    { name: 'Warmer', blocks: [['phfl', Buffer.alloc(4)]] },
    { name: '50% off / today', at: [24, 2, 12, 4], paint: solid(0, 0, 1), blocks: [['TySh', Buffer.alloc(2)]] },
  ],
};

describe('the list of the layers', () => {
  it('stands as in Photoshop, from the top down, with what each one is', async () => {
    const found = await list(POSTER);
    expect(found).toMatchObject({ width: 40, height: 20 });
    expect(found.layers.map((l) => [l.name, l.kind])).toEqual([['50% off / today', 'text'], ['Warmer', 'adjustment'], ['Product', 'group'], ['Background', 'picture']]);
    expect(byName(found, 'Product').layers!.map((l) => [l.name, l.shown])).toEqual([['Old bottle', false], ['Bottle', true], ['Shadow', true]]);
    expect(byName(found, 'Shadow')).toMatchObject({ blend: 'Multiply', opacity: 128 / 255, width: 10, height: 4 });
    expect(byName(found, 'Bottle')).not.toHaveProperty('blend');
    expect(byName(found, 'Product')).toMatchObject({ width: 14, height: 14 });
    expect(byName(found, 'Product')).not.toHaveProperty('reason');
  });

  it('says why there can be no picture of something', async () => {
    const found = await list({
      width: 20, height: 20,
      layers: [
        { name: 'Paper', paint: solid(1, 1, 1) }, { name: 'Sky', blocks: [['GdFl', facts([16], {})]] }, { name: 'Nothing' }, { name: 'Far away', at: [30, 0, 5, 5], paint: solid(0, 0, 0) },
        { name: 'Curve', blocks: [['curv', Buffer.alloc(4)]] }, { name: 'All off', layers: [{ name: 'Hidden', paint: solid(0, 0, 0), hidden: true }] }, { name: 'Only curves', layers: [{ name: 'More', blocks: [['curv', Buffer.alloc(4)]] }] },
      ],
    });
    const why = (name: string) => byName(found, name).reason;
    expect(why('Paper')).toBeUndefined();
    expect(why('Sky')).toMatch(/gradient or pattern/);
    expect(why('Nothing')).toBe('It is empty.');
    expect(why('Far away')).toBe('It lies outside of the design.');
    expect(why('Curve')).toMatch(/colours of what is below/);
    expect(why('All off')).toMatch(/nothing in it that is switched on/);
    expect(why('Only curves')).toMatch(/Nothing in it can be a picture/);
    expect(found.notes).toEqual([expect.stringContaining('“Curve”, “More” change the colours')]);
  });

  it('names what a picture of a group will not have', async () => {
    const shadow = facts([0, 16], { DrSh: { enab: true } });
    const found = await list({
      width: 20, height: 20,
      layers: [{ name: 'Set', blend: 'pass', layers: [
        { name: 'Bottle', paint: solid(1, 0, 0), blocks: [['lfx2', shadow]] }, { name: 'Glow', paint: solid(1, 1, 0), blend: 'vLit' }, { name: 'Darker', blocks: [['levl', Buffer.alloc(4)]] },
        { name: 'Off', paint: solid(0, 0, 0), hidden: true, blocks: [['lfx2', facts([0, 16], { FrFX: { enab: true } })]] },
      ] }],
    });
    expect(byName(found, 'Bottle').lacks).toEqual(['drop shadow']);
    expect(byName(found, 'Glow').lacks).toEqual(['Vivid Light (Hard Light instead)']);
    // Inside of the picture of the group it is mixed the right way.
    expect(byName(found, 'Set').lacks).toEqual(['drop shadow', 'the adjustment “Darker”', 'Vivid Light of “Glow”']);
  });

  it('warns about colours for print', async () => {
    expect((await list({ width: 4, height: 4, mode: 4, layers: [{ name: 'Ink', paint: solid(1, 1, 1, 1) }] })).notes).toEqual([expect.stringContaining('CMYK')]);
  });
});

describe('artboards', () => {
  const board = (left: number, right: number, type: number, colour: Named = {}): [string, Buffer][] => [['artb', facts([16], { artboardRect: { Left: left, 'Top ': 0, Rght: right, Btom: 20 }, artboardBackgroundType: type, 'Clr ': colour })]];
  const two: Design = {
    width: 50, height: 20,
    layers: [
      { name: 'Square', blend: 'pass', blocks: board(0, 20, 4, { 'Rd  ': 0, 'Grn ': 255, 'Bl  ': 0 }), layers: [{ name: 'Logo', at: [15, 5, 10, 10], paint: solid(1, 0, 0) }] },
      { name: 'Story', blend: 'pass', blocks: board(30, 50, 3), layers: [{ name: 'Claim', at: [35, 10, 10, 5], paint: solid(0, 0, 1) }] },
    ],
  };

  it('are listed as designs of their own, with the colour behind them', async () => {
    const found = await list(two);
    expect(found.layers.map((l) => [l.name, l.kind, l.width, l.height])).toEqual([['Story', 'board', 10, 5], ['Square', 'board', 20, 20]]);
    expect(byName(found, 'Square').layers!.map((l) => [l.name, l.kind])).toEqual([['Logo', 'picture'], ['Background', 'fill']]);
    // Half of it lies between the two designs, where nothing is seen.
    expect(byName(found, 'Logo')).toMatchObject({ width: 5, height: 10 });
    expect(byName(found, 'Story').layers).toHaveLength(1);
  });

  it('give their layers a place in the one design they are on', async () => {
    const { assets: [file] } = await services.intake.upload(projectId, createReadStream(write(two, 'boards.psd')), { name: 'boards.psd' });
    const { layers } = await services.layers.list(projectId, file!.id);
    const take = async (name: string) => (await services.layers.take(projectId, file!.id, flat(layers).find((l) => l.name === name)!.id)).assets[0]!;
    const [logo, claim, square] = [await take('Logo'), await take('Claim'), await take('Square')];
    expect(logo).toMatchObject({ width: 5, height: 10, layer: { aspect: 1, area: { x: 0.75, y: 0.25, width: 0.25, height: 0.5 }, board: expect.any(Number) } });
    expect(claim).toMatchObject({ width: 10, height: 5, layer: { area: { x: 0.25, y: 0.5, width: 0.5, height: 0.25 } } });
    expect(claim.layer!.board).not.toBe(logo.layer!.board);
    const picture = await services.media.file(projectId, square.id, 'original');
    expect([pixel(picture, 2, 2), pixel(picture, 17, 7)]).toEqual([[0, 255, 0, 255], [255, 0, 0, 255]]);
  });
});

let services: MediaServices;
let projectId: string;
beforeAll(async () => {
  services = await createServices(testConfig(join(dir, 'data')));
  await services.open();
  projectId = (await services.projects.create({ name: 'Test', kind: 'edit' })).project.id;
});
afterAll(() => services.close());

const settled = () => until(() => services.jobs.list(projectId).every((job) => isFinished(job.status)), 'all jobs to end', 25_000);

describe('a file in the library', () => {
  const shown = async (design: Design, name: string) => {
    const { assets: [file] } = await services.intake.upload(projectId, createReadStream(write(design, name)), { name });
    await settled();
    const asset = await services.media.asset(projectId, file!.id);
    const picture = await services.media.file(projectId, file!.id, 'mezzanine');
    return { asset, at: (x: number, y: number) => pixel(picture, x, y) };
  };
  const design: Design = { width: 24, height: 12, layers: [{ name: 'Bottle', at: [4, 2, 12, 8], paint: solid(1, 0, 0) }] };

  it('that was saved without a picture of the whole shows its layers instead of a blank page', async () => {
    const { asset, at } = await shown(design, 'small file.psd');
    expect(asset).toMatchObject({ status: 'ready', mime: 'image/psd', width: 24, height: 12, hasAlpha: true });
    expect([at(10, 6), at(1, 1)[3]]).toEqual([[255, 0, 0, 255], 0]);
  });

  it('shows its layers when ffmpeg cannot read the picture of the whole that another program wrote', async () => {
    const { asset, at } = await shown({ ...design, whole: solid(0, 0, 1), idle: true }, 'from elsewhere.psd');
    expect(asset).toMatchObject({ status: 'ready', hasAlpha: true });
    expect(at(10, 6)).toEqual([255, 0, 0, 255]);
  });

  it('in the format for very large files is drawn from its layers, because ffmpeg does not know it', async () => {
    const { asset, at } = await shown({ ...design, large: true, whole: solid(0, 0, 1) }, 'huge.psb');
    expect(asset).toMatchObject({ status: 'ready', mime: 'image/psd', width: 24, height: 12, hasAlpha: true });
    expect([at(10, 6), at(1, 1)[3]]).toEqual([[255, 0, 0, 255], 0]);
    const flattened = write({ width: 8, height: 8, large: true, layers: [], whole: solid(0, 0, 1) }, 'flat.psb');
    const { assets, skipped } = await services.intake.upload(projectId, createReadStream(flattened), { name: 'flat.psb' });
    expect([assets, skipped]).toEqual([[], [{ name: 'flat.psb', reason: expect.stringMatching(/\(PSB\).+no layers.+save it as PSD, TIFF or PNG/) }]]);
  });

  it('in the format for very large files says so when its layers are damaged, because nothing else can show it', async () => {
    const broken = write({ ...design, large: true, layers: [{ ...design.layers[0]!, raw: Buffer.from([0, 9]) }] }, 'broken.psb');
    const { assets: [file] } = await services.intake.upload(projectId, createReadStream(broken), { name: 'broken.psb' });
    const asset = () => services.media.asset(projectId, file!.id);
    await until(async () => (await asset()).status === 'error', 'the failure to show');
    expect((await asset()).error).toBe('This Photoshop file is damaged. Open it in Photoshop, save it again, and import the new one.');
  });

  it('shows the picture of the whole when there is one, because only Photoshop can draw everything', async () => {
    const { asset, at } = await shown({ ...design, whole: solid(0, 0, 1) }, 'with everything.psd');
    expect(asset).toMatchObject({ status: 'ready', width: 24, height: 12, hasAlpha: false });
    expect(at(10, 6)[2]).toBeGreaterThan(240);
    expect(at(10, 6)[0]).toBeLessThan(12);
  });
});

describe('taking a file apart', () => {
  it('makes pictures that are cut to what is seen, in a folder with the name of the file', async () => {
    const { assets: [file] } = await services.intake.upload(projectId, createReadStream(write(POSTER)), { name: 'Poster final.psd', path: 'From the designer' });
    const { layers } = await services.layers.list(projectId, file!.id);
    const take = (name: string) => services.layers.take(projectId, file!.id, flat(layers).find((l) => l.name === name)!.id);

    const { assets: [bottle], bins, skipped } = await take('Bottle');
    expect(skipped).toEqual([]);
    expect(bottle).toMatchObject({
      name: 'Bottle.png', kind: 'image', mime: 'image/png', width: 10, height: 11,
      layer: { fileId: file!.id, area: { x: 10 / 40, y: 5 / 20, width: 10 / 40, height: 11 / 20 }, aspect: 2, opacity: 128 / 255, blend: 'normal' },
    });
    expect(bottle!.layer).not.toHaveProperty('off');
    expect(bins).toMatchObject([{ name: 'Poster final', parentId: file!.binId }]);
    expect(bottle!.binId).toBe(bins[0]!.id);

    const text = await take('50% off / today');
    expect(text.assets[0]).toMatchObject({ name: '50% off - today.png', binId: bins[0]!.id });
    expect(text.assets[0]!.layer!.order).toBeGreaterThan(bottle!.layer!.order);
    expect((await take('Old bottle')).assets[0]).toMatchObject({ layer: { off: true } });
    expect((await take('Shadow')).assets[0]).toMatchObject({ layer: { blend: 'multiply', opacity: (128 / 255) ** 2 } });

    // How strong a layer is goes to the timeline as a setting, where it can still be changed. The picture itself is not faded.
    const picture = await services.media.file(projectId, bottle!.id, 'original');
    expect([pixel(picture, 0, 0), pixel(picture, 9, 10)]).toEqual([[255, 0, 0, 255], [255, 0, 0, 255]]);

    const group = (await take('Product')).assets[0]!;
    expect(group).toMatchObject({ width: 10, height: 13, layer: { area: { y: 5 / 20 } } });
    expect(bottle!.layer!.groups).toEqual([group.layer!.order]);
    expect(group.layer).not.toHaveProperty('groups');
    await settled();
    expect(await services.media.asset(projectId, group.id)).toMatchObject({ status: 'ready', hasAlpha: true });
    expect(readdirSync(services.paths.project(projectId, 'incoming'))).toEqual([]);
  });

  it('says so when a layer turns out to be invisible, or was never there', async () => {
    const design: Design = { width: 10, height: 10, layers: [{ name: 'Clear', at: [2, 2, 4, 4], paint: solid(1, 0, 0, 0) }] };
    const { assets: [file] } = await services.intake.upload(projectId, createReadStream(write(design, 'clear.psd')), { name: 'clear.psd' });
    expect(await services.layers.take(projectId, file!.id, 1)).toEqual({ assets: [], bins: [], skipped: [{ name: 'Clear', reason: 'Nothing of it can be seen in the design.' }] });
    await expect(services.layers.take(projectId, file!.id, 9)).rejects.toThrow('no such layer');
    expect(readdirSync(services.paths.project(projectId, 'incoming'))).toEqual([]);
  });

  it('is only for Photoshop files, and one without layers has none', async () => {
    const png = join(dir, 'plain.png');
    execFileSync(trusted.ffmpeg, ['-v', 'error', '-f', 'lavfi', '-i', 'color=red:s=8x8', '-frames:v', '1', png]);
    const { assets: [plain] } = await services.intake.upload(projectId, createReadStream(png), { name: 'plain.png' });
    await expect(services.layers.list(projectId, plain!.id)).rejects.toMatchObject({ code: 'invalid', message: '"plain.png" is not a Photoshop file.' });
    const { assets: [one] } = await services.intake.upload(projectId, createReadStream(photoshop(join(dir, 'one.psd'), [9, 9, 9])), { name: 'one.psd' });
    expect((await services.layers.list(projectId, one!.id)).layers).toEqual([]);
  });

  it('works through the addresses of the server', async () => {
    const app = apiRoutes(services);
    const { assets: [file] } = await services.intake.upload(projectId, createReadStream(write(POSTER, 'routes.psd')), { name: 'routes.psd' });
    const base = `/projects/${projectId}/assets/${file!.id}/layers`;
    const { layers } = (await (await app.request(base)).json()) as LayersOfFile;
    const bottle = flat(layers).find((l) => l.name === 'Bottle')!;
    const small = await app.request(`${base}/${bottle.id}`);
    expect(small.headers.get('content-type')).toBe('image/png');
    expect(Buffer.from(await small.arrayBuffer()).subarray(1, 4).toString()).toBe('PNG');
    const made = (await (await app.request(`${base}/${bottle.id}`, { method: 'POST' })).json()) as ImportResult;
    expect(made.assets).toMatchObject([{ name: 'Bottle.png' }]);
    expect(existsSync(await services.media.file(projectId, made.assets[0]!.id, 'original'))).toBe(true);
  });
});
