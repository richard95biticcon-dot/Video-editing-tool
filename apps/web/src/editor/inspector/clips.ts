/** Facts about clips that several sections need. */
import { STILL, allClips, clipAtFrame, croppedBox, exactFps, layerBox, roughBox, slowestTrue, type Asset, type Box, type Clip, type Project, type Sequence } from '@cutroom/core';
import { useTransport } from '../../state/transport';
import { localFrame } from '../properties';

export const KIND_NAMES: Record<Clip['kind'], string> = {
  video: 'Video', image: 'Image', audio: 'Sound', text: 'Title', shape: 'Shape', solid: 'Colour card', adjustment: 'Adjustment layer', caption: 'Caption', sequence: 'Nested sequence', card: 'Graphic',
};

export const assetOf = (project: Project, clip: Clip): Asset | undefined => (clip.assetId ? project.assets[clip.assetId] : undefined);

/** Shows media that has its own size, as opposed to things that are drawn. */
export const isMedia = (clip: Clip): boolean => clip.kind === 'video' || clip.kind === 'image' || clip.kind === 'sequence';

/** Can play faster and slower. */
export const hasSpeed = (clip: Clip): boolean => clip.kind === 'video' || clip.kind === 'audio' || clip.kind === 'sequence';

/** Speeds to choose from in menus. */
export const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 4];

/** The slowest speed at which a film that was shot with many pictures a second still has a new one for every picture of the video. Null for any other. */
export function slowestOf(clip: Clip, project: Project, fps: number): number | null {
  const film = clip.kind === 'video' ? assetOf(project, clip)?.fps : undefined;
  const speed = film ? slowestTrue(film, fps) : 1;
  // 59.94 pictures a second are twice 30 to everybody.
  return speed < 1 ? (SPEEDS.find((s) => Math.abs(s / speed - 1) < 0.02) ?? Math.ceil(speed * 1000) / 1000) : null;
}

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
