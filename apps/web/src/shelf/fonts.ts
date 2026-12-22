/** The fonts that came along with things on the shelf, for showing them. Each goes by a name of its own, so that it cannot take the place of a font of the open project with the same name. */
import type { Asset } from '@cutroom/core';
import { mediaUrl } from '../lib/api';
import { addFace } from '../state/fonts';

const known = new Set<string>();

/** The name to use on the page for a font of a saved thing. */
export function shownFont(family: string, assets: readonly Asset[]): string {
  const files = assets.filter((a) => a.font?.family === family && a.id && mediaUrl(a, 'original'));
  if (!files.length) return family;
  const name = `shelf ${files.map((a) => a.id).join(' ')}`;
  if (!known.has(name)) for (const file of files) addFace(file, name);
  known.add(name);
  return name;
}
