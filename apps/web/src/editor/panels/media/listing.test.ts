import { makeAsset, makeProject, runCommand, type Asset, type Project } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { NO_FILTERS, binPath, binsInside, childBins, filesInside, listLibrary, rightsState, summariseUses, usedKey, usesOf, type Filters } from './listing';

const file = (id: string, fields: Partial<Asset> = {}): Asset => makeAsset({ id, name: `${id}.mp4`, kind: 'video', status: 'ready', duration: 5, width: 1080, height: 1920, hasVideo: true, ...fields });

function library(): Project {
  const project = makeProject('Test', 'edit');
  project.bins = { bin_a: { id: 'bin_a', name: 'Shoot', parentId: null }, bin_b: { id: 'bin_b', name: 'Day 2', parentId: 'bin_a' }, bin_c: { id: 'bin_c', name: 'Day 10', parentId: 'bin_a' }, bin_lost: { id: 'bin_lost', name: 'Lost', parentId: 'bin_gone' } };
  for (const asset of [
    file('ast_1', { name: 'Kitchen take 10.mov', binId: 'bin_a', createdAt: 1, tags: ['pan'] }),
    file('ast_2', { name: 'Kitchen take 2.mov', binId: 'bin_b', createdAt: 2, description: 'She fries an egg' }),
    file('ast_3', { name: 'logo.png', kind: 'image', createdAt: 3, role: 'logo', favorite: true }),
    file('ast_4', { name: 'lost.mov', binId: 'bin_gone', createdAt: 4, status: 'offline' }),
  ]) project.assets[asset.id] = asset;
  return project;
}

const look = (project: Project, fields: Partial<Parameters<typeof listLibrary>[2]> = {}, used = new Set<string>()) => {
  const shown = listLibrary(project, used, { binId: null, query: '', filters: NO_FILTERS, sort: 'name', ...fields });
  return { files: shown.assets.map((a) => a.id), folders: shown.bins.map((b) => b.id) };
};
const only = (fields: Partial<Filters>): Filters => ({ ...NO_FILTERS, ...fields });

describe('folders', () => {
  it('sorts names the way people count, and keeps lost folders and files reachable', () => {
    const { bins } = library();
    expect(childBins(bins, 'bin_a').map((b) => b.name)).toEqual(['Day 2', 'Day 10']);
    expect(childBins(bins, null).map((b) => b.id)).toEqual(['bin_lost', 'bin_a']);
    expect(look(library()).files).toEqual(['ast_3', 'ast_4']);
  });

  it('knows the way down and everything inside', () => {
    const project = library();
    expect(binPath(project.bins, 'bin_b').map((b) => b.name)).toEqual(['Shoot', 'Day 2']);
    expect([...binsInside(project.bins, 'bin_a')].sort()).toEqual(['bin_a', 'bin_b', 'bin_c']);
    expect(filesInside(project, ['bin_a'])).toEqual(['ast_2', 'ast_1']);
  });

  it('survives folders that contain each other', () => {
    const bins = { x: { id: 'x', name: 'x', parentId: 'y' }, y: { id: 'y', name: 'y', parentId: 'x' } };
    expect(binPath(bins, 'x')).toHaveLength(2);
    expect(binsInside(bins, 'x').size).toBe(2);
  });
});

describe('searching', () => {
  it('looks at names, tags, descriptions and roles, in all folders below', () => {
    const project = library();
    expect(look(project, { query: 'kitchen' }).files).toEqual(['ast_2', 'ast_1']);
    expect(look(project, { query: 'pan TAKE' }).files).toEqual(['ast_1']);
    expect(look(project, { query: 'egg' }).files).toEqual(['ast_2']);
    project.assets.ast_1!.subclips = [{ id: 'sub_1', name: 'Best smile', in: 1, out: 2 }];
    expect(look(project, { query: 'smile' }).files).toEqual(['ast_1']);
    expect(look(project, { query: 'kitchen', binId: 'bin_b' }).files).toEqual(['ast_2']);
    expect(look(project, { query: 'day' }).folders).toEqual(['bin_b', 'bin_c']);
  });

  it('filters', () => {
    const project = library();
    expect(look(project, { filters: only({ kind: 'image' }) }).files).toEqual(['ast_3']);
    expect(look(project, { filters: only({ role: 'logo', favorite: true }) }).files).toEqual(['ast_3']);
    expect(look(project, { filters: only({ use: 'unused' }) }, new Set(['ast_1', 'ast_2', 'ast_3'])).files).toEqual(['ast_4']);
    expect(look(project, { filters: only({ trouble: true }) }).files).toEqual(['ast_4']);
  });
});

describe('rights', () => {
  const asset = file('ast_r', { rights: { source: 'Creator', expires: '2026-05-10' } });
  it('last until the end of the day', () => {
    expect(rightsState(asset, new Date('2026-05-10T20:00:00').getTime())).toBe('soon');
    expect(rightsState(asset, new Date('2026-05-11T00:10:00').getTime())).toBe('over');
    expect(rightsState(asset, new Date('2026-01-01T00:00:00').getTime())).toBeNull();
  });
});

describe('where media is used', () => {
  it('names every place that deleting it would change', () => {
    let project = library();
    for (const at of [0, 6]) ({ project } = runCommand(project, 'add_clip', { assetId: 'ast_1', at }));
    ({ project } = runCommand(project, 'set_brand', { logoAssetId: 'ast_3' }));
    const uses = usesOf(project, new Set(['ast_1', 'ast_3']));
    expect(summariseUses(uses)).toEqual([`2 clips in "${project.sequences[project.activeSequenceId]!.name}"`, 'Logo in Brand kit']);
    expect(usesOf(project, new Set(['ast_2']))).toEqual([]);
    expect(usedKey(project)).toBe('ast_1');
    ({ project } = runCommand(project, 'add_card', { template: 'review', at: 0, fields: { picture: 'ast_3' } }));
    expect(summariseUses(usesOf(project, new Set(['ast_3'])))).toEqual([`The picture on 1 graphic in "${project.sequences[project.activeSequenceId]!.name}"`, 'Logo in Brand kit']);
    expect(usedKey(project)).toBe('ast_1 ast_3');
  });
});
