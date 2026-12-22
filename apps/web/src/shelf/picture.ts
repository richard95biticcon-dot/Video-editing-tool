/** Small pictures of pieces and templates, made once when they are saved. */
import { tellingFrame, type Project, type Sequence } from '@cutroom/core';
import { renderStills } from '@cutroom/engine';
import { mediaUrl } from '../lib/api';
import { toBase64 } from '../lib/base64';
import { fontsBeside } from '../state/fonts';

/** The long side in pixels: enough for a card on a sharp screen. */
const SIDE = 560;

/** As a data address. Undefined when there is nothing to see or it cannot be drawn: the card then shows a sign for its kind, and saving goes on. */
export async function pictureOf(project: Project, seq: Sequence): Promise<string | undefined> {
  if (!seq.tracks.some((t) => t.kind === 'video' && t.clips.length)) return undefined;
  const scale = SIDE / Math.max(seq.width, seq.height);
  const done = fontsBeside(project.assets);
  try {
    const [blob] = await renderStills({
      project: { ...project, sequences: { ...project.sequences, [seq.id]: seq } }, sequenceId: seq.id, mediaUrl, frames: [tellingFrame(seq)], width: seq.width * scale, height: seq.height * scale, type: 'image/webp', quality: 0.85,
    });
    return blob && `data:${blob.type};base64,${await toBase64(blob)}`;
  } catch {
    return undefined;
  } finally {
    done();
  }
}
