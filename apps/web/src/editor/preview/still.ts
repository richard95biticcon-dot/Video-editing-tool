import { timecode } from '@cutroom/core';
import { api } from '../../lib/api';
import { toast } from '../../state/app';
import { getProject, getSequence, importAssets } from '../../state/project';
import { currentFrame, getPlayer } from '../../state/transport';
import { showInLibrary } from '../../state/view';

/** Saves the frame under the playhead at full size into the media library: thumbnails, end cards, references for the AI. */
export async function saveStill(): Promise<string | null> {
  const player = getPlayer();
  if (!player) return null;
  const seq = getSequence();
  const frame = currentFrame();
  const [blob] = await player.stills([frame], { width: seq.width, type: 'image/png' });
  if (!blob) return null;
  const name = `${seq.name} ${timecode(frame, seq.fps).replaceAll(':', '-')}.png`;
  const result = await api.upload(getProject().id, blob, name);
  importAssets(result.assets, result.bins);
  const id = result.assets[0]?.id ?? null;
  toast('Frame saved to your media.', { tone: 'ok', ...(id ? { action: { label: 'Show', run: () => showInLibrary(id) } } : {}) });
  return id;
}
