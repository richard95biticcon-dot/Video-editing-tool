/** Makes the font files of the open project usable, for the picture as well as for the page around it. */
import { fontsOf, registerFonts, type Asset } from '@cutroom/core';
import { mediaUrl } from '../lib/api';
import { useProjectStore } from './project';

const faces = new Map<string, FontFace>();

/** `family` is the name to use it by. */
export function addFace(asset: Asset, family = asset.font!.family): FontFace {
  const { weight, maxWeight, italic } = asset.font!;
  const face = new FontFace(family, `url("${mediaUrl(asset, 'original')}")`, { weight: maxWeight ? `${weight} ${maxWeight}` : String(weight), style: italic ? 'italic' : 'normal' });
  document.fonts.add(face);
  return face;
}

function register(assets: Record<string, Asset>): void {
  const files = Object.values(assets).filter((a) => a.font && a.status === 'ready' && mediaUrl(a, 'original'));
  for (const [id, face] of faces) {
    if (files.some((a) => a.id === id)) continue;
    document.fonts.delete(face);
    faces.delete(id);
  }
  for (const asset of files) if (!faces.has(asset.id)) faces.set(asset.id, addFace(asset));
  registerFonts(fontsOf(assets));
}

type Assets = Record<string, Asset>;
let open: Assets = {};
const beside = new Set<Assets>();
const registerAll = () => register(Object.assign({}, ...beside, open) as Assets);

useProjectStore.subscribe((now, before) => {
  if (now.project?.assets === before.project?.assets) return;
  open = now.project?.assets ?? {};
  registerAll();
});

/** The same for something that is shown beside the open project, such as an earlier version of it. The result ends it. */
export function fontsBeside(assets: Assets): () => void {
  beside.add(assets);
  registerAll();
  return () => {
    beside.delete(assets);
    registerAll();
  };
}
