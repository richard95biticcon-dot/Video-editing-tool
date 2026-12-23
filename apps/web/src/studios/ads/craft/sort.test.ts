import { makeAsset, makeProject, runCommand, type Asset, type Project } from '@cutroom/core';
import { expect, it } from 'vitest';
import { sortFiles } from './sort';

const library = (names: string[], bins: Project['bins'] = {}): Project => {
  const kind = (name: string): Asset['kind'] => (/\.(mp4|mov)$/.test(name) ? 'video' : /\.(mp3|wav)$/.test(name) ? 'audio' : 'image');
  return { ...makeProject('Test', 'ad'), bins, assets: Object.fromEntries(names.map((name) => [name, makeAsset({ id: name, kind: kind(name), name, duration: kind(name) === 'image' ? 0 : 20 })])) };
};
/** Sorts everything there is, and says what the project looks like then. */
function sorted(project: Project) {
  const { edits, said } = sortFiles(project, Object.keys(project.assets));
  const after = edits.reduce((p, { name, input }) => runCommand(p, name, input).project, project);
  return { said, edits, pictures: after.ad.product.imageAssetIds, logo: after.brand.logoAssetId, music: after.ad.musicAssetId, roles: Object.fromEntries(Object.values(after.assets).map((a) => [a.id, a.role])), after };
}

it('takes a folder apart into logo, product, films and music, and says so', () => {
  const { pictures, logo, music, roles, said } = sorted(library(['bottle front.jpg', 'bottle tilted.jpg', 'desk b-roll.mp4', 'IMG_2201.mov', 'logo.png', 'quiet beat.mp3']));
  expect(pictures).toEqual(['bottle front.jpg', 'bottle tilted.jpg']);
  expect([logo, music]).toEqual(['logo.png', 'quiet beat.mp3']);
  expect(roles).toMatchObject({ 'bottle front.jpg': 'product', 'desk b-roll.mp4': 'broll', 'logo.png': 'logo', 'quiet beat.mp3': 'music' });
  expect(roles['IMG_2201.mov']).toBeUndefined();
  expect(said).toEqual(['2 pictures of the product.', '2 films for the storyboard.', '"logo.png" is your logo now.', '"quiet beat.mp3" is the music of the ads.']);
});

it('keeps the logo and the music that were chosen before', () => {
  const { after } = sorted(library(['logo.png', 'calm song.mp3']));
  const more = { ...after, assets: { ...after.assets, ...library(['logo white.png', 'loud song.mp3']).assets } };
  const { edits, said } = sortFiles(more, ['logo white.png', 'loud song.mp3']);
  expect(edits.map((e) => e.name)).toEqual(['set_asset', 'set_asset']);
  expect(said).toEqual(['1 logo in the library: the brand kit has one already.', '1 piece of music, to choose on the storyboard.']);
});

it('takes the plainest of several logos, and believes the name of a folder', () => {
  const project = library(['halden white on dark.png', 'halden.png', 'bottle.jpg', 'final v2.mp3'], { l: { id: 'l', name: 'Logo', parentId: null }, m: { id: 'm', name: 'Music', parentId: null } });
  for (const name of ['halden white on dark.png', 'halden.png']) project.assets[name]!.binId = 'l';
  project.assets['final v2.mp3']!.binId = 'm';
  const { logo, music, pictures, said } = sorted(project);
  expect([logo, music, pictures]).toEqual(['halden.png', 'final v2.mp3', ['bottle.jpg']]);
  expect(said).toContain('1 more logo in the library.');
});

it('has nothing to say about pictures of the product alone', () => {
  expect(sorted(library(['front.jpg', 'back.jpg'])).said).toEqual([]);
});
