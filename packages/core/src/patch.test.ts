import { describe, expect, it } from 'vitest';
import { Editor } from './commands/testing';
import { redo, undo } from './history';
import { patchesBetween, withPatches, type Patch } from './patch';
import { clone } from './util';

const row = (...ids: string[]) => ids.map((id, i) => ({ id, start: i * 10, look: { x: 0 } }));
const there = <T extends object>(before: T, after: T): Patch[] => {
  const [patches, inverse] = patchesBetween(before, after);
  expect(withPatches(before, patches)).toEqual(after);
  expect(withPatches(after, inverse)).toEqual(before);
  return patches;
};

describe('what an edit has changed', () => {
  it('is nothing where both say the same', () => {
    expect(there({ a: 1, words: [{ text: 'Hi' }] }, { a: 1, words: [{ text: 'Hi' }] })).toEqual([]);
  });

  it('is every value for itself, however deep it lies', () => {
    expect(there({ a: { b: { c: 1, d: 2 } }, e: 3 }, { a: { b: { c: 1, d: 4 } }, f: 5 } as never)).toEqual([
      { op: 'set', path: ['a', 'b', 'd'], value: 4 }, { op: 'set', path: ['f'], value: 5 }, { op: 'unset', path: ['e'] },
    ]);
  });

  it('keeps the fields of a thing in their order', () => {
    const [before, after] = [{ clips: [{ id: 'a', x: 1, link: 'b', group: 'c', y: 2 }] }, { clips: [{ id: 'a', x: 1, fade: 3, y: 2, name: 'n' }] }];
    const [patches, inverse] = patchesBetween(before, after);
    expect(JSON.stringify(withPatches(before, patches))).toBe(JSON.stringify(after));
    expect(JSON.stringify(withPatches(after, inverse))).toBe(JSON.stringify(before));
    // Also in the project itself.
    expect(JSON.stringify(withPatches({ b: 2 }, patchesBetween({ b: 2 }, { a: 1, b: 2 })[0]))).toBe('{"a":1,"b":2}');
  });

  it('keeps the order also where a thing was written anew with its fields in another one', () => {
    const [before, after] = [{ clips: [{ id: 'z', x: 1 }, { id: 'a', x: 1, crop: { left: 0, top: 0, right: 0 } }] }, { clips: [{ id: 'a', x: 2, crop: { left: 0.1, right: 0, top: 0 } }] }];
    const [patches, inverse] = patchesBetween(before, after);
    expect(JSON.stringify(withPatches(before, patches))).toBe(JSON.stringify(after));
    expect(JSON.stringify(withPatches(after, inverse))).toBe(JSON.stringify(before));
    // By itself that is no change.
    expect(patchesBetween({ crop: { left: 0, top: 0 } }, { crop: { top: 0, left: 0 } })).toEqual([[], []]);
  });

  it('is one patch for a clip that was taken out, and one for everything that moved up', () => {
    const clips = row('a', 'b', 'c', 'd', 'e');
    const after = clips.filter(({ id }) => id !== 'b').map((c) => (c.id === 'a' ? c : { ...c, start: c.start - 10 }));
    expect(there({ clips }, { clips: after })).toEqual([
      { op: 'splice', path: ['clips'], at: 1, out: 1, put: [] }, { op: 'shift', path: ['clips'], from: 1, to: 4, field: 'start', by: -10 },
    ]);
  });

  it('leaves everything where it is when one is moved past it', () => {
    const [a, b, c, d] = row('a', 'b', 'c', 'd') as [never, never, never, never];
    expect(there({ clips: [a, b, c, d] }, { clips: [d, a, b, c] })).toHaveLength(2);
    expect(there({ clips: [a, b, c, d] }, { clips: [b, c, a, d] })).toHaveLength(2);
    expect(there({ clips: [a, b] }, { clips: [] })).toHaveLength(1);
  });

  it('keeps apart what moved by different amounts, and says the rest of a clip as well', () => {
    const clips = row('a', 'b', 'c', 'd');
    const after = clips.map((c, i) => ({ ...c, start: c.start + (i < 2 ? 5 : 6), ...(i === 1 ? { look: { x: 1 } } : {}) }));
    expect(there({ clips }, { clips: after })).toEqual([
      { op: 'set', path: ['clips', 1, 'look', 'x'], value: 1 },
      { op: 'shift', path: ['clips'], from: 0, to: 2, field: 'start', by: 5 }, { op: 'shift', path: ['clips'], from: 2, to: 4, field: 'start', by: 6 },
    ]);
  });

  it('never adds up what would come out a little different', () => {
    const [before, after] = [[0.1, 0.7, 1.1], [0.3, 0.9, 1.3]].map((all) => ({ clips: all.map((from, i) => ({ id: `c${i}`, from })) })) as [object, object];
    const [patches, inverse] = patchesBetween(before, after);
    expect([withPatches(before, patches), withPatches(after, inverse)].map((p) => JSON.stringify(p))).toEqual([after, before].map((p) => JSON.stringify(p)));
  });

  it('takes a row without ids as one value', () => {
    expect(there({ words: [{ text: 'a' }, { text: 'b' }] }, { words: [{ text: 'a' }, { text: 'c' }] })).toEqual([{ op: 'set', path: ['words'], value: [{ text: 'a' }, { text: 'c' }] }]);
    // Two things that say they are the same one.
    expect(there({ clips: row('a', 'a') }, { clips: row('a') })).toHaveLength(1);
  });

  it('holds for any change of any row', () => {
    let seed = 7;
    const random = (n: number): number => (seed = (seed * 48271) % 2147483647) % n;
    for (let round = 0; round < 400; round++) {
      const before = { tracks: Array.from({ length: 3 }, (_, t) => ({ id: `t${t}`, clips: row(...Array.from({ length: random(9) }, (__, i) => `c${t}${i}`)) })) };
      const after = clone(before);
      for (let i = random(6); i >= 0; i--) {
        const { clips } = after.tracks[random(3)]!;
        const at = random(clips.length + 1);
        const deed = random(5);
        if (deed === 0) clips.splice(at, random(3));
        else if (deed === 1) clips.splice(at, 0, { id: `n${round}${i}`, start: random(90), look: { x: random(2) } });
        else if (deed === 2) clips.splice(random(clips.length + 1), 0, ...clips.splice(at, 1));
        else if (deed === 3) for (const c of clips.slice(at)) c.start += 1 + (i % 2);
        else if (clips[at]) clips[at].look = { x: random(3) };
      }
      if (random(4) === 0) after.tracks.reverse();
      there(before, after);
    }
  });
});

describe('a project with such patches', () => {
  it('shares everything they do not touch', () => {
    const before = { a: { x: 1 }, clips: row('a', 'b', 'c') };
    const after = withPatches(before, [{ op: 'set', path: ['clips', 1, 'look', 'x'], value: 2 }]);
    expect(after.a).toBe(before.a);
    expect(after.clips.map((c, i) => c === before.clips[i])).toEqual([true, false, true]);
    expect(before.clips[1]!.look.x).toBe(0);
    expect([after, after.clips, after.clips[1]!.look].every(Object.isFrozen)).toBe(true);
  });

  it('is not made up where the place is gone', () => {
    expect(() => withPatches({ clips: [] }, [{ op: 'set', path: ['clips', 2, 'start'], value: 3 }])).toThrow('There is nothing at clips/2 to change.');
  });

  it('gives back the very clips that were there, so that nothing has to be drawn again', () => {
    const e = new Editor();
    for (let i = 0; i < 4; i++) e.run('add_clip', { assetId: 'ast_wide', from: i, to: i + 1, mode: 'append' });
    const before = e.project;
    const clips = () => e.layout('main').length;
    e.run('delete_clips', { clipIds: [e.track('main')!.clips[1]!.id], ripple: 'all' });
    const [step, after] = [e.history.past.at(-1)!, e.project];
    expect(step.patches.map(({ op }) => op).sort()).toEqual(['set', 'shift', 'splice']);
    expect(clips()).toBe(3);
    const back = undo(after, e.history)!;
    expect(back.project).toEqual(before);
    const [was, is] = [before, back.project].map((p) => p.sequences[p.activeSequenceId]!.tracks.flatMap((t) => t.clips)) as [object[], object[]];
    expect(is.slice(0, 2)).toEqual(was.slice(0, 2));
    expect([is[0] === was[0], is[1] === was[1]]).toEqual([true, true]);
    expect(redo(back.project, back.history)!.project).toEqual(after);
  });
});
