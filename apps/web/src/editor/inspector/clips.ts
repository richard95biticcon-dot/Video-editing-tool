/** Facts about clips that several sections need. */
import { STILL, cardSize, clipAtFrame, clipSize, croppedBox, layerBox, refScale, type Asset, type Box, type Clip, type Project, type Sequence, type Size } from '@cutroom/core';
import { useTransport } from '../../state/transport';
import { localFrame } from '../properties';

export const KIND_NAMES: Record<Clip['kind'], string> = {
  video: 'Video', image: 'Image', audio: 'Sound', text: 'Title', shape: 'Shape', solid: 'Colour card', adjustment: 'Adjustment layer', caption: 'Caption', sequence: 'Nested sequence', card: 'Graphic',
};

export const assetOf = (project: Project, clip: Clip): Asset | undefined => (clip.assetId ? project.assets[clip.assetId] : undefined);

/** Shows media that has its own size, as opposed to things that are drawn. */
export const isMedia = (clip: Clip): boolean => clip.kind === 'video' || clip.kind === 'image' || clip.kind === 'sequence';

export const hasSound = (project: Project, clip: Clip): boolean => clip.kind === 'sequence' || !!assetOf(project, clip)?.hasAudio;

/** Can play faster and slower. */
export const hasSpeed = (clip: Clip): boolean => clip.kind === 'video' || clip.kind === 'audio' || clip.kind === 'sequence';

/** About how much room a title takes, for when nothing has measured it. */
function titleSize(clip: Clip, seq: Sequence): Size {
  const { text, style, width } = clip.text!;
  const letter = style.size * (style.uppercase ? 0.66 : 0.54) * refScale(seq);
  const wrap = width * seq.width;
  const lines = text.replace(/\*/g, '').split('\n').map((line) => line.length * letter);
  const count = lines.reduce((n, length) => n + Math.max(1, Math.ceil(length / wrap)), 0);
  const [padX, padY] = style.box.mode === 'none' ? [0, 0] : [style.box.padX, style.box.padY];
  return { width: Math.min(wrap, Math.max(...lines)) + padX * 2 * refScale(seq), height: (count * style.size * style.lineHeight + padY * 2) * refScale(seq) };
}

/** Where a clip rests in the frame at the playhead, in pixels of the sequence, without the motion it comes and goes with. */
export function restingBox(project: Project, seq: Sequence, clip: Clip): Box | null {
  const now = clipAtFrame(clip, localFrame(clip));
  const { transform: t, crop } = now;
  let size: Size;
  if (clip.kind === 'text' || clip.kind === 'card') {
    const canvas = document.querySelector<HTMLCanvasElement>('[data-stage] canvas');
    const drawn = useTransport.getState().layers.find((layer) => layer.clipId === clip.id)?.box;
    const k = canvas && drawn ? seq.width / canvas.width : 0;
    const [sx, sy] = [Math.abs(t.scale * t.scaleX), Math.abs(t.scale * t.scaleY)];
    size = k && sx && sy ? { width: (drawn!.width * k) / sx, height: (drawn!.height * k) / sy } : clip.card ? cardSize(clip.card, seq) : titleSize(clip, seq);
  } else {
    const source = clip.kind === 'sequence' ? project.sequences[clip.sequenceId ?? ''] : assetOf(project, clip);
    size = clipSize(now, source ? { width: source.width, height: source.height } : null, seq);
  }
  return size.width && size.height ? croppedBox(layerBox({ clip: now, motion: STILL }, size, seq), crop) : null;
}
