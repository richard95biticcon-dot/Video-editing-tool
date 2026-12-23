/** Everything on screen in its order, with scenes taken apart: each of those is a timeline of its own that lies on the film as one clip. */
import { STILL, clipAtFrame, clipEnd, clipSize, exactFps, halfway, layerBox, positionOfSourceTime, refScale, roughBox, sequenceDuration, shownPart, upright, visibleTracks, type Box, type Clip, type Sequence } from '@cutroom/core';
import type { Context, Placed } from './context';

/** Something on screen, and where it comes out in the film. */
export interface Layer extends Placed {
  /** The clip on the checked timeline: this one, or the scene that it is a piece of. */
  outer: Placed;
  /** That scene. */
  scene: Sequence | null;
  /** Frames of the checked timeline. */
  start: number;
  end: number;
  /** About where it rests, upright, in pixels of the frame. */
  box: Box | null;
  /** How much larger its letters come out than they are set. */
  scale: number;
}

/** Sizes are a guess. With letters a little smaller than they are, only what is clearly wrong is found. */
const LEAN = 0.93;
const lean = (clip: Clip): Clip => (clip.text ? { ...clip, text: { ...clip.text, style: { ...clip.text.style, size: clip.text.style.size * LEAN } } } : clip);

/** About where something rests, upright, in pixels of the frame. What moves is somewhere else at another frame of the timeline. */
export function boxOf({ project, seq }: Pick<Context, 'project' | 'seq'>, clip: Clip, frame?: number): Box | null {
  const then = frame === undefined ? halfway(clip) : clipAtFrame(clip, frame - clip.start);
  const box = clip.kind === 'image' ? shownPart(project, seq, then) : roughBox(project, seq, lean(then));
  return box && upright(box);
}

/** From the frame of a scene to the frame of the film. */
function through(out: Box, scene: Sequence, box: Box): Box {
  const [across, down] = [out.width / scene.width, out.height / scene.height];
  const turn = (out.rotation * Math.PI) / 180;
  const [x, y] = [(box.cx - scene.width / 2) * across, (box.cy - scene.height / 2) * down];
  return { cx: out.cx + x * Math.cos(turn) - y * Math.sin(turn), cy: out.cy + x * Math.sin(turn) + y * Math.cos(turn), width: box.width * across, height: box.height * down, rotation: box.rotation + out.rotation };
}

function piecesOn(c: Context, outer: Placed, scene: Sequence): Layer[] {
  const { clip } = outer;
  const out = layerBox({ clip, motion: STILL }, clipSize(clip, scene, c.seq), c.seq);
  const scale = Math.abs(out.height / scene.height) * (refScale(scene) / refScale(c.seq));
  const at = (frame: number) => Math.round(positionOfSourceTime(clip, frame / exactFps(scene.fps), c.seq.fps));
  const last = sequenceDuration(scene);
  return visibleTracks(scene).flatMap((track) => track.clips.filter((piece) => piece.enabled).flatMap((piece): Layer[] => {
    const start = at(piece.start);
    // The last picture of a scene stays for as long as its clip does.
    const end = clipEnd(piece) === last ? clipEnd(clip) : at(clipEnd(piece));
    const box = roughBox(c.project, scene, lean(piece));
    return end > start ? [{ clip: piece, track, outer, scene, start, end, box: box && upright(through(out, scene, box)), scale }] : [];
  }));
}

/** What people see, from the bottom up. Captions have rules of their own. */
export const layersOf = (c: Context): Layer[] => c.shown.filter(({ clip }) => !clip.caption).flatMap((outer): Layer[] => {
  const { clip } = outer;
  const nested = c.project.sequences[clip.sequenceId ?? ''];
  if (nested?.scene) return piecesOn(c, outer, nested);
  return [{ ...outer, outer, scene: null, start: clip.start, end: clipEnd(clip), box: boxOf(c, clip), scale: 1 }];
});
