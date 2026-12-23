import type { Project } from '@cutroom/core';
import { createMoments, type Moment } from '../src/moments';
import { assert, test } from './harness';
import { clip, edit, mediaUrl, numberIn, pause, videoAsset, videoTrack } from './playback-kit';

const n30 = videoAsset('n30.mp4');

function board() {
  const moments = createMoments({ mediaUrl });
  const canvases = Array.from({ length: 4 }, () => Object.assign(document.createElement('canvas'), { width: 320, height: 180 }));
  document.body.replaceChildren(...canvases);
  const at = (frames: number[]): Moment[] => frames.map((frame, i) => ({ frame, canvas: canvases[i]! }));
  const numbers = (count: number) => canvases.slice(0, count).map((c) => numberIn(c, 320, 180));
  /** Shows these frames and waits until the numbers in them are the right ones. */
  const show = async (project: Project, frames: number[], wanted: (number | null)[]): Promise<void> => {
    moments.show(project, project.activeSequenceId, at(frames));
    const started = performance.now();
    while (performance.now() - started < 3000) {
      await pause(20);
      if (JSON.stringify(numbers(frames.length)) === JSON.stringify(wanted)) return;
    }
    throw new Error(`expected ${wanted.join(', ')}, but they show ${numbers(frames.length).join(', ')}`);
  };
  return { moments, at, show };
}

test('both sides of a cut, each on its own canvas', async () => {
  const { project } = edit([n30], [videoTrack([clip(n30, 0, 20, { sourceIn: 1 }), clip(n30, 20, 40, { sourceIn: 4 })])]);
  const { moments, show } = board();
  await show(project, [19, 20], [49, 120]);
  moments.dispose();
});

test('the four pictures around one clip, two of them from the same file', async () => {
  const { project } = edit([n30], [videoTrack([clip(n30, 0, 20), clip(n30, 20, 30, { sourceIn: 2 }), clip(n30, 50, 10, { sourceIn: 4.5 })])]);
  const { moments, show } = board();
  await show(project, [19, 20, 49, 50], [19, 60, 89, 135]);
  moments.dispose();
});

test('while a cut is dragged the newest place wins', async () => {
  const { moments, at, show } = board();
  const moved = (by: number) => edit([n30], [videoTrack([clip(n30, 0, 40 + by), clip(n30, 40 + by, 60, { sourceIn: 3 + by / 30 })])]).project;
  let shown = 0;
  for (let by = 0; by < 20; by++) {
    const project = moved(by);
    moments.show(project, project.activeSequenceId, at([39 + by, 40 + by]), () => shown++);
    await pause(16);
  }
  await show(moved(20), [59, 60], [59, 110]);
  assert(shown > 0, 'nothing was seen on the way');
  moments.dispose();
});

test('nothing is drawn where there is no video', async () => {
  const { project } = edit([n30], [videoTrack([clip(n30, 0, 20)])]);
  const { moments, show } = board();
  await show(project, [5, 6], [5, 6]);
  await show(project, [-1, 0, 19, 20], [null, 0, 19, null]);
  moments.dispose();
});
