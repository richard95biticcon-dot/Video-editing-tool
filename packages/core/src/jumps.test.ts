import { describe, expect, it } from 'vitest';
import { Editor } from './commands/testing';
import { jumpsOn } from './jumps';
import type { Clip } from './types';

/** One take of 60 s with two pauses and a long part taken out: 0-4, 5-9, 9.5-12, 50-55. */
function talk() {
  const e = new Editor();
  for (const [from, to] of [[0, 4], [5, 9], [9.5, 12], [50, 55]]) e.run('add_clip', { assetId: 'ast_wide', from, to, mode: 'append' });
  return e;
}
const main = (e: Editor): Clip[] => e.track('main').clips;
const types = (e: Editor) => main(e).map((c) => c.transitionIn?.type ?? null);
const found = (e: Editor, within = Infinity) => jumpsOn(e.track('main'), e.project.assets, e.seq.fps, within).map((j) => Math.round(j.missing * 100) / 100);

describe('jumps inside one shot', () => {
  it('are cuts with something missing, and nothing else', () => {
    const e = talk();
    expect(found(e)).toEqual([1, 0.5, 38]);
    expect(found(e, 30)).toEqual([1, 0.5]);
    // Splitting takes nothing away, so nothing jumps there.
    e.run('split_clip', { clipIds: [main(e)[0]!.id], at: 2 });
    expect(found(e, 30)).toEqual([1, 0.5]);
    // Another shot of the same file, and another file.
    e.project = { ...e.project, assets: { ...e.project.assets, ast_wide: { ...e.project.assets.ast_wide!, scenes: [4.6] } } };
    expect(found(e, 30)).toEqual([0.5]);
    e.run('add_clip', { assetId: 'ast_tall', from: 0, to: 2, mode: 'append' });
    expect(found(e, 30)).toEqual([0.5]);
    // Going back is a choice, such as a teaser in front of the beginning.
    e.run('add_clip', { assetId: 'ast_tall', from: 0, to: 1, mode: 'append' });
    expect(found(e)).toEqual([0.5, 38]);
  });

  it('a change of size hides one already', () => {
    const e = talk();
    e.run('set_clip', { clipIds: [main(e)[1]!.id], scale: 1.2 });
    expect(found(e)).toEqual([38]);
    e.run('set_clip', { clipIds: [main(e)[1]!.id], scale: 1 });
    e.run('punch_ins', {});
    expect(found(e)).toEqual([]);
  });
});

describe('smooth_jumps', () => {
  it('smooths what is near, and leaves chosen transitions alone', () => {
    const e = talk();
    e.run('set_transition', { clipIds: [main(e)[1]!.id], type: 'flash' });
    expect(e.run('smooth_jumps', {})).toEqual({ smoothed: 1, jumps: 3 });
    expect(types(e)).toEqual([null, 'flash', 'smooth', null]);
    expect(main(e)[2]!.transitionIn).toMatchObject({ duration: 8, align: 'center' });
    // A second time it changes the length of its own.
    e.run('smooth_jumps', { seconds: 0.5, within: 60 });
    expect(types(e)).toEqual([null, 'flash', 'smooth', 'smooth']);
    expect(main(e)[2]!.transitionIn!.duration).toBe(15);
  });

  it('keeps to the clips it was given, and says why nothing happened', () => {
    const e = talk();
    const [a, b, c, d] = main(e).map((clip) => clip.id) as [string, string, string, string];
    e.run('smooth_jumps', { clipIds: [a, b] });
    expect(types(e)).toEqual([null, 'smooth', null, null]);
    expect(() => e.run('smooth_jumps', { clipIds: [c, d] })).toThrow('More than 30 s of the recording are missing');
    expect(() => e.run('smooth_jumps', { clipIds: [b, d] })).toThrow('No jumps were found');
    e.run('set_transition', { clipIds: [b], type: 'flash' });
    expect(() => e.run('smooth_jumps', { clipIds: [a, b] })).toThrow('has a transition of its own already');
  });
});
