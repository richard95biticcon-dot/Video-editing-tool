import { makeProject, makeSequence, runCommand, type CommandInput, type CommandName } from '@cutroom/core';
import { expect, it } from 'vitest';
import { onPiece, sceneIn } from './pieces';

it('finds only what stands on a scene, and only while it is there', () => {
  let project = makeProject('Test', 'edit', { sequences: { seq: makeSequence({ id: 'seq', width: 1000, height: 1000, fps: 30 }) }, activeSequenceId: 'seq' });
  const act = <N extends CommandName>(name: N, input: CommandInput<N>) => {
    const result = runCommand(project, name, input);
    ({ project } = result);
    return result.output as { clipId: string };
  };
  const { clipId } = act('add_scene', {
    at: 2, duration: 4,
    elements: [{ name: 'Panel', shape: 'rect', x: -0.25, y: 0.25, width: 0.2, height: 0.1 }, { name: 'Later', shape: 'ellipse', x: 0.3, y: -0.3, width: 0.1, height: 0.1, at: 2, moves: [{ of: 'x', keys: [{ t: 2, v: 0.3, ease: 'linear' }, { t: 4, v: -0.3 }] }] }],
  });
  const { clipId: plain } = act('add_shape', { shape: 'rect', at: 0, duration: 1 });
  const seq = project.sequences.seq!;
  const scene = sceneIn(project, seq, clipId)!;
  const on = (seconds: number, x: number, y: number) => onPiece(project, seq, clipId, scene, seconds * 30, { x, y });
  expect(sceneIn(project, seq, plain)).toBeUndefined();
  expect([on(3, 0.25, 0.75), on(3, 0.5, 0.5), on(3, 0.8, 0.2)]).toEqual([true, false, false]);
  expect([on(4, 0.8, 0.2), on(5, 0.8, 0.2), on(5, 0.5, 0.2)]).toEqual([true, false, true]);
});
