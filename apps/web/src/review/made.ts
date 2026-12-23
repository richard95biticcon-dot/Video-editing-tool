/** What in a video was made with AI, in the sense that viewers and platforms want to know about. */
import { clipEnd, type AiShare, type Asset, type Capability, type Project, type Sequence } from '@cutroom/core';
import { usesOf } from './context';

/** Work that makes something new. Removing a background, cleaning a voice or taking a recording apart only changes what was recorded. */
const MAKING: ReadonlySet<string> = new Set<Capability>([
  'text-to-image', 'edit-image', 'text-to-video', 'image-to-video', 'edit-video', 'outpaint-video', 'erase-from-video', 'lipsync', 'avatar', 'voiceover', 'change-voice', 'clone-voice', 'sound-effect', 'music',
]);

/** Also what was made from something that was made. The free sounds, music and voice of this computer follow rules and were not trained. */
function isMade(asset: Asset, assets: Project['assets'], depth = 0): boolean {
  if (asset.syntheticPerson) return true;
  if (!asset.ai) return false;
  if (asset.ai.provider !== 'local' && MAKING.has(asset.ai.capability)) return true;
  return depth < 8 && (asset.ai.sourceAssetIds ?? []).some((id) => assets[id] && isMade(assets[id], assets, depth + 1));
}

/** How much of the pictures and sounds between two frames was made with AI. Null: none. */
export function aiShare(project: Project, seq: Sequence, { from, to }: { from: number; to: number }, sound = true): AiShare | null {
  const used = new Set(usesOf(project, seq).flatMap(({ asset, seen, heard, outer }) => (asset && (seen || (sound && heard)) && outer.start < to && clipEnd(outer) > from ? [asset] : [])));
  const made = [...used].filter((asset) => isMade(asset, project.assets)).length;
  return made ? (made === used.size ? 'all' : 'part') : null;
}
