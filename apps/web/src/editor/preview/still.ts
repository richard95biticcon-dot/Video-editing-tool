import { timecode, type Asset } from '@cutroom/core';
import { renderStills } from '@cutroom/engine';
import { footageColors } from '../../ai/colors';
import { api, mediaUrl } from '../../lib/api';
import { withKeys } from '../../lib/shortcuts';
import { toast } from '../../state/app';
import { getProject, getSequence, importAssets, useProjectStore } from '../../state/project';
import { currentFrame } from '../../state/transport';
import { showInLibrary } from '../../state/view';

/**
 * Saves a frame of the open sequence at full size into the media library: to compare later frames with, as a thumbnail, an end card or a reference for the AI. It has the
 * role of a reference, because a finished frame with its titles is no footage for the next video.
 */
export async function keepFrame(frame: number): Promise<Asset | null> {
  const project = getProject();
  const seq = getSequence();
  const [[blob], colors] = await Promise.all([renderStills({ project, sequenceId: seq.id, mediaUrl, width: seq.width, frames: [frame], type: 'image/png' }), footageColors(frame)]);
  const result = await api.upload(project.id, blob!, `${seq.name} ${timecode(frame, seq.fps).replaceAll(':', '-')}.png`, { role: 'reference' });
  // Another project can have been opened in the meantime. The picture is in the one it was taken from.
  if (useProjectStore.getState().project?.id !== project.id) return null;
  importAssets(result.assets.map((asset) => ({ ...asset, still: { sequenceId: seq.id, frame, ...(colors ? { colors } : {}) } })), result.bins);
  return result.assets[0] ?? null;
}

export async function saveStill(): Promise<void> {
  const made = await keepFrame(currentFrame());
  if (made) toast('Frame saved to your media.', { tone: 'ok', detail: `You can lay it over the preview${withKeys('edit.compare')} to compare.`, action: { label: 'Show', run: () => showInLibrary(made.id) } });
}
