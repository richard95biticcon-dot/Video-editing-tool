/** Sound that is on its way. A film can be seen and cut before its sound has been taken out of it, and without a word that looks like a fault. */
import { clipEnd, heardTracks, type Asset, type Project } from '@cutroom/core';

const isLate = (asset: Asset | undefined): asset is Asset => !!asset?.hasAudio && asset.status === 'processing' && !asset.files.audio;

/** The file that would be heard at this frame of the open timeline if its sound were there already. */
export function soundToCome(project: Project, frame: number): Asset | null {
  const { assets } = project;
  if (!Object.values(assets).some(isLate)) return null;
  for (const { clips } of heardTracks(project.sequences[project.activeSequenceId]!, assets)) {
    const clip = clips.find((c) => c.start <= frame && frame < clipEnd(c));
    const asset = clip?.enabled && !clip.audio.muted && clip.assetId ? assets[clip.assetId] : undefined;
    if (isLate(asset)) return asset;
  }
  return null;
}
