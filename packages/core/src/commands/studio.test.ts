import { describe, expect, it } from 'vitest';
import { CommandError } from './index';
import { Editor } from './testing';

const HOOK = { verbal: 'Stop scrubbing pans.', onScreen: 'STOP', visual: 'A burned pan', trigger: 'pain', formula: 'command' };
const failure = (run: () => unknown): CommandError => {
  try {
    run();
  } catch (error) {
    return error as CommandError;
  }
  throw new Error('It worked.');
};

describe('ideas for an ad', () => {
  it('open on the picture that was named together with them', () => {
    const e = new Editor();
    e.run('add_hooks', { hooks: [{ ...HOOK, assetId: 'ast_wide', sourceIn: 3 }, HOOK] });
    expect(e.project.ad.hooks.map(({ assetId, sourceIn }) => [assetId, sourceIn])).toEqual([['ast_wide', 3], [null, 0]]);
    expect(() => e.run('add_hooks', { hooks: [{ ...HOOK, assetId: 'ast_gone' }] })).toThrow('ast_gone');
    expect(e.project.ad.hooks).toHaveLength(2);
  });

  it('may be an angle of somebody\'s own, and one that is not there is told from those that are', () => {
    const e = new Editor();
    e.run('add_angles', { angles: [{ title: 'Three weeks', premise: 'The old one lasted three weeks.' }] });
    const [angle] = e.project.ad.angles;
    expect(angle).toMatchObject({ patternId: 'custom', title: 'Three weeks' });
    expect(failure(() => e.run('set_angle', { angleId: 'ang_gone', picked: true }))).toMatchObject({ message: 'No angle "ang_gone".', hint: `Angles: ${angle!.id}.` });
    expect(failure(() => new Editor().run('set_angle', { angleId: 'ang_gone', picked: true })).hint).toContain('none yet; use add_angles');
  });
});
