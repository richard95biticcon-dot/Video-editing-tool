import { describe, expect, it } from 'vitest';
import { beginFor, clientsByName, dressed, firstKit, fits, onlyProduct, type Client, type Owned } from './clients';
import { emptyBrand, emptyProduct, makeAsset, makeProject } from './defaults';

const kit = (id: string, createdAt: number, more: Partial<Owned> = {}) => ({ id, kind: 'brand' as const, createdAt, ...more });

describe('whose something is', () => {
  it('nothing of a client is seen in a project of another one, or of nobody', () => {
    for (const kind of ['caption', 'title', 'look', 'effects', 'piece', 'brand', 'product', 'template'] as const) {
      expect(fits({ kind, clientId: 'cli_halden' }, 'cli_halden')).toBe(true);
      expect(fits({ kind, clientId: 'cli_halden' }, 'cli_osmo')).toBe(false);
      expect(fits({ kind, clientId: 'cli_halden' }, null)).toBe(false);
      expect(fits({ kind }, null)).toBe(true);
    }
  });

  it('styles without an owner are there for everybody, brand kits and products only for projects without a client', () => {
    expect((['caption', 'title', 'look', 'effects', 'piece', 'template'] as const).every((kind) => fits({ kind }, 'cli_osmo'))).toBe(true);
    expect(fits({ kind: 'brand' }, 'cli_osmo')).toBe(false);
    expect(fits({ kind: 'product' }, 'cli_osmo')).toBe(false);
  });
});

it('offers clients in the order people count', () => {
  const named = (name: string): Client => ({ id: name, name, color: 'blue', createdAt: 1, updatedAt: 1 });
  expect(clientsByName(['Shop 10', 'zebra', 'Shop 2', 'Äpfel'].map(named)).map((c) => c.name)).toEqual(['Äpfel', 'Shop 2', 'Shop 10', 'zebra']);
});

describe('what a new project starts with', () => {
  it('a client starts with the chosen kit, else with its newest, and never with one of somebody else', () => {
    const kits = [kit('own', 1, { standard: true }), kit('old', 2, { clientId: 'cli_osmo' }), kit('new', 3, { clientId: 'cli_osmo' }), kit('halden', 9, { clientId: 'cli_halden' })];
    expect(firstKit(kits, 'cli_osmo')?.id).toBe('new');
    expect(firstKit([...kits, kit('chosen', 0, { clientId: 'cli_osmo', standard: true })], 'cli_osmo')?.id).toBe('chosen');
    expect(firstKit(kits, 'cli_other')).toBeNull();
    expect(firstKit(kits, null)?.id).toBe('own');
    expect(firstKit(kits.slice(1), null)).toBeNull();
  });

  it('only takes a product when there is no choice to make', () => {
    const bottle = { id: 'bottle', kind: 'product' as const, clientId: 'cli_halden' };
    const others = [{ id: 'nobody', kind: 'product' as const }, { id: 'tea', kind: 'product' as const, clientId: 'cli_osmo' }];
    expect(onlyProduct([bottle, ...others], 'cli_halden')?.id).toBe('bottle');
    expect(onlyProduct([bottle, { ...bottle, id: 'mug' }, ...others], 'cli_halden')).toBeNull();
    expect(onlyProduct(others, 'cli_halden')).toBeNull();
  });
});

describe('making a project another client\'s', () => {
  const halden = makeProject('Bottle ads', 'ad');
  halden.brand = { ...emptyBrand(), name: 'Halden', tone: 'Dry', avoid: ['cheap'] };
  halden.ad.product = { ...emptyProduct(), name: 'Halden bottle' };

  it('puts in what is named, empties what is null and leaves the rest', () => {
    const osmo = { ...emptyBrand(), name: 'Osmo Tea' };
    const both = dressed(halden, { brand: osmo, product: null });
    expect([both.brand.name, both.brand.tone, both.ad.product.name]).toEqual(['Osmo Tea', '', '']);
    expect(dressed(halden, { product: { ...emptyProduct(), name: 'Mug' } }).brand).toBe(halden.brand);
    expect(dressed(halden, {})).toEqual(halden);
    expect(JSON.stringify(dressed(halden, { brand: null, product: null }))).not.toMatch(/Halden|Dry|cheap/);
    expect(halden.brand.name).toBe('Halden');
  });

  it('the files that only the old kit and product needed go with them', () => {
    const files = [makeAsset({ id: 'ast_logo', kind: 'image', name: 'halden-logo.png' }), makeAsset({ id: 'ast_font', kind: 'font', name: 'HaldenSans.otf', font: { family: 'Halden Sans', weight: 700, italic: false } }), makeAsset({ id: 'ast_photo', kind: 'image', name: 'bottle.png' }), makeAsset({ id: 'ast_shot', kind: 'image', name: 'bottle-on-desk.png' }), makeAsset({ id: 'ast_film', kind: 'video', name: 'desk.mov' })];
    const full = {
      ...halden, assets: Object.fromEntries(files.map((a) => [a.id, a])), brand: { ...halden.brand, logoAssetId: 'ast_logo', headingFont: 'Halden Sans' },
      ad: { ...halden.ad, product: { ...halden.ad.product, imageAssetIds: ['ast_photo', 'ast_shot'] }, scripts: [{ beats: [{ assetId: 'ast_shot' }] }] as never },
    };
    // The picture that a script shows is part of the work.
    expect(Object.keys(dressed(full, { brand: null, product: null }).assets).sort()).toEqual(['ast_film', 'ast_shot']);
    expect(Object.keys(dressed(full, { product: null }).assets).sort()).toEqual(['ast_film', 'ast_font', 'ast_logo', 'ast_shot']);
    expect(dressed(full, {}).assets).toEqual(full.assets);
  });

  it('a shared template is given to a client without what it says about somebody else', () => {
    const written = { ...halden, ad: { ...halden.ad, step: 'variants' as const, platforms: ['tiktok'], hooks: [{ verbal: 'Halden keeps it cold' }] as never }, clip: { ...halden.clip, topic: 'Halden' } };
    const osmo = { ...emptyBrand(), name: 'Osmo Tea', captionPreset: 'clean' };
    const start = { kind: 'ad' as const, clientId: 'cli_osmo', brand: osmo, product: null };
    const given = beginFor({ ...start, template: { project: written, shared: true } });
    expect([given.brand.name, given.ad.product.name, given.ad.hooks, given.ad.step, given.ad.platforms, given.clip.topic]).toEqual(['Osmo Tea', '', [], 'product', ['tiktok'], '']);
    // The same without a brand kit of their own: an empty place is better than somebody else's.
    expect(beginFor({ ...start, brand: null, template: { project: written, shared: true } }).brand).toEqual(emptyBrand());
    // One of theirs stays about what it is about, and only gets the newest kit.
    const own = beginFor({ ...start, product: { ...emptyProduct(), name: 'Mug' }, template: { project: written, shared: false } });
    expect([own.brand.name, own.ad.product.name, own.ad.hooks.length]).toEqual(['Osmo Tea', 'Halden bottle', 1]);
    // For nobody in particular it stays as it was saved.
    expect(beginFor({ ...start, clientId: null, template: { project: written, shared: true } })).toBe(written);
    const fresh = beginFor(start);
    expect([fresh.brand.name, fresh.ad.captionPreset, fresh.clip.recipe.captionPreset]).toEqual(['Osmo Tea', 'clean', 'clean']);
  });
});
