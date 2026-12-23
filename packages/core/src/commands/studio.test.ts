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

describe('a line that was said in its own shot', () => {
  const filmed = (e: Editor): string => {
    e.run('add_hooks', { hooks: [HOOK] });
    const { id } = e.project.ad.hooks[0]!;
    e.run('set_hook', { hookId: id, assetId: 'ast_wide', voAssetId: 'ast_wide', sourceIn: 2, sourceOut: 5.5 });
    return id;
  };

  it('loses its voice to another picture, and the AI hears how to keep it', () => {
    const e = new Editor({ actor: 'ai' });
    const hookId = filmed(e);
    expect(e.lastNotes).toEqual([]);
    e.run('set_hook', { hookId, assetId: 'ast_still' });
    expect(e.project.ad.hooks[0]).toMatchObject({ assetId: 'ast_still', voAssetId: null });
    const [, voAssetId, voPart] = /voAssetId "(\w+)" and voPart (\{.*\})/.exec(e.lastNotes.join(' '))!;
    e.run('set_hook', { hookId, voAssetId, voPart: JSON.parse(voPart!) });
    expect(e.project.ad.hooks[0]).toMatchObject({ assetId: 'ast_still', voAssetId: 'ast_wide', voPart: { assetId: 'ast_wide', start: 2, end: 5.5 } });
    expect(e.lastNotes).toEqual([]);
  });

  it('is no longer said when its words change, which holds for every recording', () => {
    const e = new Editor({ actor: 'ai' });
    const { scriptId, beats } = e.run<{ scriptId: string; beats: { id: string }[] }>('add_script', { title: 'PAS', beats: [{ role: 'demo', vo: 'Look.', seconds: 2 }] });
    e.run('set_beat', { scriptId, beatId: beats[0]!.id, voAssetId: 'ast_voice' });
    e.run('set_beat', { scriptId, beatId: beats[0]!.id, vo: 'Look at this.' });
    expect(e.lastNotes).toEqual(['It has no voice now: what was recorded says the old words.']);
  });

  it('is seen without a voice by a person, who is told nothing', () => {
    const e = new Editor();
    e.run('set_hook', { hookId: filmed(e), assetId: 'ast_still' });
    expect(e.lastNotes).toEqual([]);
  });
});
