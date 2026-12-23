/** What the files are for that somebody brings. A folder often holds the logo, the product, films and music, and only the product belongs among its pictures. */
import { soundRole, type Asset, type AssetRole, type Project } from '@cutroom/core';
import { guessRole } from '../../../editor/panels/media/tidy/guess';
import { plural } from '../../../lib/format';

/** Folders that say what is in them, and nothing else. */
const FOLDERS: [RegExp, AssetRole][] = [[/^logos?$/i, 'logo'], [/^(music|songs?|soundtracks?)$/i, 'music'], [/^b[ _-]?rolls?$/i, 'broll']];

/** By its name, by that of its folder, or by what somebody has said about it. Undefined when nothing tells. */
function roleOf(asset: Asset, folder: string): AssetRole | undefined {
  const inside = FOLDERS.find(([name]) => name.test(folder))?.[1];
  if (asset.role) return asset.role;
  if (asset.kind === 'audio') return inside === 'music' ? inside : soundRole(asset);
  const guess = guessRole(asset);
  return guess?.sure ? guess.role : inside;
}

export interface Sorting {
  edits: { name: 'set_product' | 'set_brand' | 'set_ad_settings' | 'set_asset'; input: Record<string, unknown> }[];
  /** What becomes of them, in short sentences. Empty when all of them are pictures of the product, which are seen at once. */
  said: string[];
}

export function sortFiles({ assets, bins, brand, ad }: Project, assetIds: readonly string[]): Sorting {
  const files = assetIds.flatMap((id) => assets[id] ?? []).map((asset) => ({ asset, role: roleOf(asset, bins[asset.binId ?? '']?.name ?? '') }));
  const those = (fits: (kind: Asset['kind'], role: AssetRole | undefined) => boolean): Asset[] => files.filter(({ asset, role }) => fits(asset.kind, role)).map((f) => f.asset);
  // The plain one before "logo white on dark".
  const logos = those((kind, role) => kind === 'image' && role === 'logo').sort((a, b) => a.name.length - b.name.length);
  const product = those((kind, role) => kind === 'image' && (!role || role === 'product' || role === 'cutout'));
  const films = those((kind) => kind === 'video');
  const music = those((kind, role) => kind === 'audio' && role === 'music');
  const others = files.length - logos.length - product.length - films.length - music.length;

  const logo = brand.logoAssetId && assets[brand.logoAssetId] ? undefined : logos[0];
  const tune = music.length === 1 && !(ad.musicAssetId && assets[ad.musicAssetId]) ? music[0] : undefined;
  const pictures = [...new Set([...ad.product.imageAssetIds, ...product.map((a) => a.id)])];
  const unnamed = files.flatMap(({ asset, role = product.includes(asset) ? 'product' : undefined }) => (role && !asset.role ? [{ id: asset.id, role }] : []));
  const spare = logos.length - (logo ? 1 : 0);
  return {
    edits: [
      ...(pictures.length > ad.product.imageAssetIds.length ? [{ name: 'set_product' as const, input: { imageAssetIds: pictures } }] : []),
      ...[...new Set(unnamed.map((u) => u.role))].map((role) => ({ name: 'set_asset' as const, input: { assetIds: unnamed.filter((u) => u.role === role).map((u) => u.id), role } })),
      ...(logo ? [{ name: 'set_brand' as const, input: { logoAssetId: logo.id } }] : []),
      ...(tune ? [{ name: 'set_ad_settings' as const, input: { musicAssetId: tune.id } }] : []),
    ],
    said: product.length === files.length ? [] : [
      product.length > 0 && `${plural(product.length, 'picture')} of the product.`,
      films.length > 0 && `${plural(films.length, 'film')} for the storyboard.`,
      logo && `"${logo.name}" is your logo now.`,
      spare > 0 && (logo ? `${plural(spare, 'more logo')} in the library.` : `${plural(spare, 'logo')} in the library: the brand kit has one already.`),
      tune && `"${tune.name}" is the music of the ads.`,
      music.length > 0 && !tune && `${plural(music.length, 'piece')} of music, to choose on the storyboard.`,
      others > 0 && `${plural(others, 'other file')} in the library.`,
    ].filter((part) => typeof part === 'string'),
  };
}
