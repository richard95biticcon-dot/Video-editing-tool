import { makeAsset, makeProject, runCommand, type Asset, type Project, type SavedSearch } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { NO_FILTERS, askedFor, binPath, binsInside, childBins, filesInside, filterNames, listLibrary, listSearches, questionOf, rightsState, sameQuestion, searchName, summariseUses, usedKey, usesOf, type Filters } from './listing';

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

describe('the newest first', () => {
  const minute = 60_000;
  const made = { provider: 'local', model: 'local/flat-background', capability: 'remove-background', prompt: '', costUsd: 0 };
  const project = library();
  project.assets = Object.fromEntries([
    file('ast_logo', { name: 'logo.png', createdAt: minute }),
    // Four takes added together, ready in any order.
    file('ast_10', { name: 'IMG_10.MOV', createdAt: 5 * minute + 100 }), file('ast_9', { name: 'IMG_9.MOV', createdAt: 5 * minute + 900 }), file('ast_11', { name: 'IMG_11.MOV', createdAt: 5 * minute + 14_000 }), file('ast_8', { name: 'IMG_8.MOV', createdAt: 5 * minute + 30_000 }),
    file('ast_cut_a', { name: 'a cutout.png', createdAt: 9 * minute, ai: made }), file('ast_cut_b', { name: 'b cutout.png', createdAt: 9 * minute + 3000, ai: made }),
  ].map((a) => [a.id, a]));

  it('keeps by name what came in together, and one after the other what was made', () => {
    expect(look(project, { sort: 'newest' }).files).toEqual(['ast_cut_b', 'ast_cut_a', 'ast_8', 'ast_9', 'ast_10', 'ast_11', 'ast_logo']);
    expect(look(project, { sort: 'oldest' }).files).toEqual(['ast_logo', 'ast_8', 'ast_9', 'ast_10', 'ast_11', 'ast_cut_a', 'ast_cut_b']);
  });
});

describe('the order of filming', () => {
  const trip = (): Project => {
    const project = library();
    project.assets = Object.fromEntries([
      file('ast_drone', { binId: 'bin_a', createdAt: 1, filmedAt: '2026-12-13T08:00:00' }),
      file('ast_logo', { createdAt: 2 }),
      file('ast_phone', { binId: 'bin_a', createdAt: 3, filmedAt: '2026-12-12T10:15:00' }),
      file('ast_sent', { createdAt: 4, filmedAt: '2026-12-13' }),
      file('ast_card', { createdAt: 5 }),
    ].map((a) => [a.id, a]));
    return project;
  };

  it('is that of the clock, and what has no date comes last as it was added', () => {
    expect(look(trip(), { sort: 'filmed', query: 'ast' }).files).toEqual(['ast_phone', 'ast_sent', 'ast_drone', 'ast_logo', 'ast_card']);
  });

  it('is kept when a folder goes onto the timeline, which otherwise goes by name', () => {
    expect(filesInside(trip(), ['bin_a'], 'filmed')).toEqual(['ast_phone', 'ast_drone']);
    expect(filesInside(trip(), ['bin_a'], 'newest')).toEqual(['ast_drone', 'ast_phone']);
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
    // A file that stays with a clip as another take of it is no waste either.
    const clip = project.sequences[project.activeSequenceId]!.tracks.flatMap((t) => t.clips).find((c) => c.assetId === 'ast_1')!;
    ({ project } = runCommand(project, 'set_takes', { clipId: clip.id, assetIds: ['ast_1', 'ast_2'] }));
    expect(summariseUses(usesOf(project, new Set(['ast_2'])))).toEqual([`Another take of "${clip.name}" in "${project.sequences[project.activeSequenceId]!.name}"`]);
    expect(usedKey(project)).toBe('ast_1 ast_2 ast_3');
  });
});

describe('colours and saved searches', () => {
  const kept = (project: Project, fields: Omit<SavedSearch, 'id' | 'filter' | 'query'> & Partial<SavedSearch>): Project => runCommand(project, 'save_search', fields).project;

  it('filter by colour and put what has one first', () => {
    const teal = runCommand(library(), 'set_asset', { assetIds: ['ast_1', 'ast_4'], label: 'teal' }).project;
    const { project } = runCommand(teal, 'set_asset', { assetIds: ['ast_2'], label: 'red' });
    expect(look(project, { filters: only({ label: 'teal' }) }).files).toEqual(['ast_1', 'ast_4']);
    expect(look(project, { filters: only({ use: 'unused' }), sort: 'label' }).files).toEqual(['ast_2', 'ast_1', 'ast_4', 'ast_3']);
    expect(filterNames(only({ label: 'teal', role: 'broll' })).map(([, name]) => name)).toEqual(['B-roll', 'Teal']);
  });

  it('are named after what is asked, and only keep that', () => {
    expect(searchName(' bottle ', only({ role: 'broll', use: 'unused' }))).toBe('Bottle, b-roll, not used yet');
    expect(searchName('', only({ favorite: true }))).toBe('Favourites');
    expect(askedFor(only({ favorite: true }))).toEqual({ favorite: true });
  });

  it('stand beside the folders at the top, and answer to their name', () => {
    const project = kept(kept(library(), { name: 'Unused shots', filter: { use: 'unused' } }), { name: 'Bottle', query: 'bottle', binId: 'bin_a' });
    const names = (fields: Partial<{ binId: string; query: string; filters: Filters }> = {}, open: string | null = null) => listSearches(project, { binId: null, query: '', filters: NO_FILTERS, ...fields }, open).map((s) => s.name);
    expect(names()).toEqual(['Bottle', 'Unused shots']);
    expect(names({ query: 'unus' })).toEqual(['Unused shots']);
    expect(names({ binId: 'bin_a' })).toEqual([]);
    expect(names({ filters: only({ ai: true }) })).toEqual([]);
  });

  it('ask the same again, also after their folder is gone', () => {
    const project = kept(library(), { name: 'Bottle', query: 'bottle', binId: 'bin_a' });
    const [search] = Object.values(project.searches!);
    const question = questionOf(search!, project.bins);
    expect(question).toEqual({ query: 'bottle', filters: NO_FILTERS, binId: 'bin_a' });
    expect(sameQuestion(question, { ...question, query: 'bottle ' })).toBe(true);
    expect(sameQuestion(question, { ...question, filters: only({ ai: true }) })).toBe(false);
    expect(questionOf(search!, {}).binId).toBeNull();
  });
});
