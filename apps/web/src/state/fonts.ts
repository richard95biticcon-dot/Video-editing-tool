/** Makes the font files of the open project usable, for the picture as well as for the page around it. */
import { fontsOf, registerFonts, type Asset } from '@cutroom/core';
import { mediaUrl } from '../lib/api';
import { useProjectStore } from './project';

const faces = new Map<string, FontFace>();

function register(assets: Record<string, Asset>): void {
  const files = Object.values(assets).filter((a) => a.font && a.status === 'ready' && mediaUrl(a, 'original'));
  for (const [id, face] of faces) {
    if (files.some((a) => a.id === id)) continue;
    document.fonts.delete(face);
    faces.delete(id);
  }
  for (const { id, font, ...asset } of files) {
    if (faces.has(id)) continue;
    const { family, weight, maxWeight, italic } = font!;
    const face = new FontFace(family, `url("${mediaUrl({ id, ...asset }, 'original')}")`, { weight: maxWeight ? `${weight} ${maxWeight}` : String(weight), style: italic ? 'italic' : 'normal' });
    document.fonts.add(face);
    faces.set(id, face);
  }
  registerFonts(fontsOf(assets));
}

useProjectStore.subscribe((now, before) => {
  if (now.project?.assets !== before.project?.assets) register(now.project?.assets ?? {});
});
