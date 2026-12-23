/** Covers as pictures: small ones to look at and to measure, and the finished one for the library, the download and the export. */
import { coverScene, withAiNote, type Cover, type Project, type Sequence } from '@cutroom/core';
import { renderPixels, renderStills } from '@cutroom/engine';
import { mediaUrl } from '../../lib/api';
import { aiShare } from '../../review/made';

interface Options {
  /** Shorter side in pixels. More than the video has is never drawn. */
  side: number;
  /** Also shows the texts and graphics of the video. */
  words?: boolean | undefined;
  signal?: AbortSignal | undefined;
}

/** Some moments as a cover would show them, without a title. */
export function coverPixels(project: Project, seq: Sequence, frames: readonly number[], { side, words, signal }: Options): Promise<ImageData[]> {
  const { frame: _, ...scene } = coverScene(project, seq.id, { at: 0, ...(words ? { words: true } : {}) });
  const share = Math.min(1, side / Math.min(seq.width, seq.height));
  return renderPixels({ ...scene, mediaUrl, frames: [...frames], width: Math.round(seq.width * share), ...(signal ? { signal } : {}) });
}

/** The finished cover as a JPG, as large as the video. With `aiNote` the file says when AI made what it shows. */
export async function coverPicture(project: Project, sequenceId: string, cover: Cover, { aiNote = true, signal }: { aiNote?: boolean; signal?: AbortSignal } = {}): Promise<Blob> {
  const { frame, ...scene } = coverScene(project, sequenceId, cover);
  const shown = scene.project.sequences[sequenceId]!;
  const [picture] = await renderStills({ ...scene, mediaUrl, frames: [frame], width: shown.width, type: 'image/jpeg', ...(signal ? { signal } : {}) });
  const share = aiNote && aiShare(scene.project, shown, { from: frame, to: frame + 1 }, false);
  return share ? new Blob([withAiNote(new Uint8Array(await picture!.arrayBuffer()), share)], { type: picture!.type }) : picture!;
}
