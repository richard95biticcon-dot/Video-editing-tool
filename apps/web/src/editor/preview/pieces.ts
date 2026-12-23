/** Small moving graphics on the picture. Most of their frame is see-through, so only what stands on them can be pressed. */
import { boxContains, evaluateScene, findClip, makeLayer, nestedFrame, roughBox, type Project, type Sequence } from '@cutroom/core';
import type { Place } from './trace';

/** The scene that a clip shows, if it shows one. */
export function sceneIn({ sequences }: Project, seq: Sequence, clipId: string): Sequence | undefined {
  const scene = sequences[findClip(seq, clipId)?.clip.sequenceId ?? ''];
  return scene?.scene && scene;
}

/** Whether one of its pieces stands here while the film is at this frame. `at` is in fractions of the scene, from its top left corner. */
export function onPiece(project: Project, seq: Sequence, clipId: string, scene: Sequence, frame: number, at: Place): boolean {
  const { clip, track } = findClip(seq, clipId)!;
  return evaluateScene(scene, nestedFrame(makeLayer(clip, track, frame, seq.fps), scene)).items.some((item) => {
    const box = item.type === 'layer' && roughBox(project, scene, item.layer.clip);
    return box && boxContains(box, at.x * scene.width, at.y * scene.height);
  });
}
