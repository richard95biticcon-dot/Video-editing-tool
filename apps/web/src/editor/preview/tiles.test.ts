import { findClip, makeAsset, makeProject, partOf, pictureSize, runCommand, splitOf, type Aim, type CommandInput, type Project } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { closer, draggedTo, seamOf, seatsOf, shareAt, tileOf } from './tiles';

/** Films that share a frame. Each of them is wide, so an upright part shows a piece of it. */
function together(count: number, wanted: Omit<CommandInput<'split_screen'>, 'clipIds'>, aspect: '9:16' | '16:9' = '9:16') {
  let project: Project = makeProject('Test', 'edit', { assets: { film: makeAsset({ id: 'film', kind: 'video', name: 'film', duration: 60, width: 1920, height: 1080, fps: 30 }) } });
  const run = (name: string, input: unknown): unknown => {
    const result = runCommand(project, name, input);
    ({ project } = result);
    return result.output;
  };
  run('set_sequence', { aspect });
  const ids = Array.from({ length: count }, (_, i) => (run('add_clip', { assetId: 'film', from: i * 10, duration: 4, at: 0, role: i ? 'broll' : 'main' }) as { clipId: string }).clipId);
  run('split_screen', { clipIds: ids, ...wanted });
  const seq = () => project.sequences[project.activeSequenceId]!;
  const clip = (i: number) => findClip(seq(), ids[i]!)!.clip;
  return {
    run, ids, clip, seq, project: () => project, tile: (i: number) => tileOf(project, seq(), clip(i)), split: () => splitOf(project, seq(), ids[0]!)!,
    part: (i: number) => partOf(clip(i), pictureSize(project, clip(i))!, seq()), show: (i: number, aim: Aim) => run('split_screen', { clipIds: [ids[i]], focus: [{ clipId: ids[i], ...aim }] }),
  };
}

describe('a shot in its part of the frame', () => {
  it('moves with the pointer, up to the edge of its picture', () => {
    const { tile, show } = together(2, { layout: 'stack' });
    const one = tile(1)!;
    expect([one.small, ...[one.part.x, one.part.y, one.part.width, one.part.height].map((n) => Math.round(n * 1000) / 1000)]).toEqual([false, 0, 0.5, 1, 0.5]);
    // Dragged a tenth of the frame to the right: what was a tenth of the part to the left of the middle is in the middle now.
    const aim = draggedTo(one, { x: 0.1, y: 0 });
    expect(aim.x).toBeCloseTo(one.piece.x + one.piece.width / 2 - 0.1 * one.piece.width, 5);
    show(1, aim);
    expect(tile(1)!.aim.x).toBeCloseTo(aim.x, 3);
    expect(draggedTo(tile(1)!, { x: 9, y: 9 }).x).toBeCloseTo(one.piece.width / 2, 5);
  });

  it('follows the pointer also when it is mirrored', () => {
    const { tile, run, ids } = together(2, { layout: 'stack' });
    run('set_clip', { clipIds: [ids[1]], flipX: true });
    const one = tile(1)!;
    expect(draggedTo(one, { x: 0.1, y: 0 }).x).toBeGreaterThan(one.aim.x);
  });

  it('comes closer, and never leaves a gap', () => {
    const { tile } = together(2, { layout: 'columns' });
    expect(closer(tile(0)!, 1.5).zoom).toBeCloseTo(1.5);
    expect([closer(tile(0)!, 0.2).zoom, closer(tile(0)!, 99).zoom]).toEqual([1, 8]);
  });

  it('is not what fills the frame behind small ones, nor what somebody has put there by hand', () => {
    const corner = together(2, { layout: 'corner' });
    expect(corner.split().parts.map((p) => tileOf(corner.project(), corner.seq(), p.clip)?.small ?? null)).toEqual([null, true]);
    const hand = together(2, { layout: 'stack' });
    hand.run('set_clip', { clipIds: [hand.ids[1]], y: 0.1 });
    expect(hand.tile(0)).toBeNull();
  });
});

describe('the line between the first shot and the others', () => {
  it('lies where the first part ends, in every layout', () => {
    const at = (count: number, layout: 'stack' | 'columns' | 'grid', aspect: '9:16' | '16:9') => {
      const { project, seq, split } = together(count, { layout }, aspect);
      const seam = seamOf(project(), seq(), split())!;
      return [seam.upright, Math.round(seam.at * 100) / 100];
    };
    expect([at(2, 'stack', '9:16'), at(3, 'stack', '9:16'), at(2, 'columns', '16:9'), at(3, 'grid', '9:16'), at(3, 'grid', '16:9'), at(4, 'grid', '16:9')])
      .toEqual([[false, 0.5], [false, 0.33], [true, 0.5], [false, 0.5], [true, 0.5], [false, 0.5]]);
    const corner = together(2, { layout: 'corner' });
    expect(seamOf(corner.project(), corner.seq(), corner.split())).toBeNull();
  });

  it('gives the first one as much more as it was dragged, and leaves something for the others', () => {
    const { project, seq, split, run, ids, part } = together(2, { layout: 'stack', line: 20, around: true });
    const { look } = split();
    const seam = seamOf(project(), seq(), split())!;
    const before = part(0);
    run('split_screen', { clipIds: [ids[0]], share: shareAt(look!, seam, 0.1) });
    expect(part(0).height - before.height).toBeCloseTo(0.1, 2);
    expect([shareAt(look!, seam, -2), shareAt(look!, seam, 2)]).toEqual([0.15, 0.85]);
  });
});

it('knows the places of a small picture in all four corners', () => {
  const { project, seq, split } = together(2, { layout: 'corner', corner: 'top-left' });
  const [, small] = split().parts;
  const seats = seatsOf(project(), seq(), small!.clip);
  expect(seats.map(({ x, y }) => [Math.sign(x), Math.sign(y)])).toEqual([[-1, -1], [1, -1], [-1, 1], [1, 1]]);
  const { x, y, width, height } = partOf(small!.clip, pictureSize(project(), small!.clip)!, seq());
  expect([seats[0]!.x, seats[0]!.y].map((n) => Math.round(n * 100))).toEqual([x + width / 2 - 0.5, y + height / 2 - 0.5].map((n) => Math.round(n * 100)));
  expect(seatsOf(project(), seq(), split().parts[0]!.clip)).toEqual([]);
});
