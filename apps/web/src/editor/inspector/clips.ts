/** Facts about clips that several sections need. */
import { STILL, allClips, clipAtFrame, croppedBox, exactFps, layerBox, roughBox, type Asset, type Box, type Clip, type Project, type Sequence } from '@cutroom/core';
import { useTransport } from '../../state/transport';
import { localFrame } from '../properties';

export const KIND_NAMES: Record<Clip['kind'], string> = {
  video: 'Video', image: 'Image', audio: 'Sound', text: 'Title', shape: 'Shape', solid: 'Colour card', adjustment: 'Adjustment layer', caption: 'Caption', sequence: 'Nested sequence', card: 'Graphic',
};

export const assetOf = (project: Project, clip: Clip): Asset | undefined => (clip.assetId ? project.assets[clip.assetId] : undefined);

/** Shows media that has its own size, as opposed to things that are drawn. */
export const isMedia = (clip: Clip): boolean => clip.kind === 'video' || clip.kind === 'image' || clip.kind === 'sequence';

export const hasSound = (project: Project, clip: Clip): boolean => (clip.kind === 'sequence' ? !project.sequences[clip.sequenceId ?? '']?.scene : !!assetOf(project, clip)?.hasAudio);

/** Can play faster and slower. */
export const hasSpeed = (clip: Clip): boolean => clip.kind === 'video' || clip.kind === 'audio' || clip.kind === 'sequence';

/** What a clip is laid out in: the frame, or the surface it lies on, as if that were a frame of its own. */
export const groundFor = (seq: Sequence, { surface }: Clip): Sequence => (surface ? { ...seq, width: Math.round(1080 * surface.aspect), height: 1080 } : seq);

/** Seconds into a scene at which a piece of it has come, or all of them. */
export const arrival = (scene: Sequence, name?: string): number =>
  Math.max(0, ...allClips(scene).filter(({ clip }) => !name || clip.name === name).map(({ clip }) => (clip.start + (clip.motionIn?.duration ?? 0)) / exactFps(scene.fps)));

/** Where a clip rests at the playhead, in pixels of what it is laid out in, without the motion it comes and goes with. */
export function restingBox(project: Project, seq: Sequence, clip: Clip): Box | null {
  const now = clipAtFrame(clip, localFrame(clip));
  if (clip.surface) return roughBox(project, groundFor(seq, clip), now);
  const { scale, scaleX, scaleY } = now.transform;
  const canvas = document.querySelector<HTMLCanvasElement>('[data-stage] canvas');
  // What letters really take is only known where they have been drawn.
  const drawn = clip.text || clip.card ? useTransport.getState().layers.find((layer) => layer.clipId === clip.id)?.box : undefined;
  const [sx, sy] = [Math.abs(scale * scaleX), Math.abs(scale * scaleY)];
  if (!canvas || !drawn || !sx || !sy) return roughBox(project, seq, now);
  const k = seq.width / canvas.width;
  return drawn.width && drawn.height ? croppedBox(layerBox({ clip: now, motion: STILL }, { width: (drawn.width * k) / sx, height: (drawn.height * k) / sy }, seq), now.crop) : null;
}
