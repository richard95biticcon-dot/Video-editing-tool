import { describe, expect, it } from 'vitest';
import { Editor } from './commands/testing';
import { partOf } from './pieces';
import {
  changedSplit, layoutFor, linkedPictures, partName, pictureSize, sharingWords, SPLIT_CORNERS, splitAreas, splitOf, splitsIn, turnedSplit, usualSplit, type SplitLayout, type SplitLook,
} from './splitScreen';
import type { Area } from './types';

const FRAMES = { '9:16': { width: 1080, height: 1920 }, '1:1': { width: 1080, height: 1080 }, '16:9': { width: 1920, height: 1080 } } as const;
type Shape = keyof typeof FRAMES;
const SHAPES = Object.keys(FRAMES) as Shape[];

/** So many shots of different files that are there at the same moment, in a frame of this shape. */
function together(shape: Shape, count: number, input: object): { e: Editor; ids: string[] } {
  const e = new Editor();
  e.run('set_sequence', { aspect: shape });
  const ids = ['ast_wide', 'ast_tall', 'ast_still', 'ast_wide'].slice(0, count).map((assetId, i) =>
    e.run('add_clip', { assetId, from: i * 2, duration: 3, at: 0, role: i ? 'broll' : 'main', mode: 'place' }).clipId);
  e.run('split_screen', { clipIds: ids, ...input });
  return { e, ids };
}
const partsOf = (e: Editor, ids: readonly string[]): Area[] => ids.map((id) => partOf(e.clip(id), pictureSize(e.project, e.clip(id))!, e.seq));

describe('the parts of a frame', () => {
  const layouts: [SplitLayout, number][] = [['stack', 2], ['stack', 3], ['stack', 4], ['columns', 2], ['columns', 3], ['columns', 4], ['grid', 3], ['grid', 4]];

  it('fill it without a gap, or leave just the line between them, on whole pixels', () => {
    for (const shape of SHAPES) for (const [layout, count] of layouts) for (const [line, around] of [[0, false], [12, false], [12, true]] as const) {
      const canvas = FRAMES[shape];
      const parts = splitAreas({ ...usualSplit(layout, count), line, around }, count, canvas);
      const taken = parts.reduce((sum, p) => sum + p.width * p.height * canvas.width * canvas.height, 0);
      const [w, h] = [canvas.width - (around ? 24 : 0), canvas.height - (around ? 24 : 0)];
      const lines = layout === 'stack' ? (count - 1) * 12 * w : layout === 'columns' ? (count - 1) * 12 * h
        : count === 4 ? 12 * w + 12 * h - 144 : shape === '16:9' ? 12 * h + 12 * (parts[1]!.width * canvas.width) : 12 * w + 12 * (parts[1]!.height * canvas.height);
      expect(Math.round(taken), `${shape} ${layout} ${count} ${line} ${around}`).toBe(Math.round(w * h - (line ? lines : 0)));
      for (const p of parts) for (const edge of [p.x * canvas.width, (p.x + p.width) * canvas.width, p.y * canvas.height, (p.y + p.height) * canvas.height]) expect(Math.abs(edge - Math.round(edge))).toBeLessThan(1e-6);
    }
  });

  it('give the first one its share', () => {
    const [top, bottom] = splitAreas({ ...usualSplit('stack', 2), share: 0.7 }, 2, FRAMES['9:16']);
    expect([top!.height, bottom!.height].map((n) => Math.round(n * 1000) / 1000)).toEqual([0.7, 0.3]);
    const three = splitAreas({ ...usualSplit('grid', 3), share: 0.6 }, 3, FRAMES['9:16']);
    expect(three.map((p) => [p.x, p.y, p.width, p.height].map((n) => Math.round(n * 100) / 100))).toEqual([[0, 0, 1, 0.6], [0, 0.6, 0.5, 0.4], [0.5, 0.6, 0.5, 0.4]]);
  });

  it('have names that a person would use', () => {
    expect([0, 1, 2].map((i) => partName({ layout: 'stack' }, 3, i, FRAMES['9:16']))).toEqual(['top', 'middle', 'bottom']);
    expect([0, 1, 2, 3].map((i) => partName({ layout: 'columns' }, 4, i, FRAMES['16:9']))).toEqual(['left', '2 from the left', '3 from the left', 'right']);
    expect([0, 1, 2].map((i) => partName({ layout: 'grid' }, 3, i, FRAMES['16:9']))).toEqual(['left', 'top right', 'bottom right']);
    expect([0, 1].map((i) => partName({ layout: 'corner' }, 2, i, FRAMES['9:16']))).toEqual(['behind', 'in the corner']);
  });
});

describe('reading how shots share the frame', () => {
  it('finds every layout again from where the clips lie', () => {
    const looks: Partial<SplitLook>[] = [{}, { share: 0.62 }, { line: 10, color: '#ff8800' }, { line: 10, color: '#112233', around: true, round: 30 }];
    for (const shape of SHAPES) for (const [layout, count] of [['stack', 2], ['stack', 3], ['columns', 2], ['columns', 4], ['grid', 3], ['grid', 4]] as const) for (const asked of looks) {
      const { e, ids } = together(shape, count, { layout, ...asked });
      const { look, parts } = splitOf(e.project, e.seq, ids[1]!)!;
      const wanted = { ...usualSplit(layout, count), ...asked };
      expect(parts.map((p) => p.clip.id), `${shape} ${layout} ${count}`).toEqual(ids);
      expect({ ...look, share: 0, color: '' }, `${shape} ${layout} ${count}`).toEqual({ ...wanted, share: 0, color: '' });
      expect(look!.share).toBeCloseTo(wanted.share, 2);
      if (asked.line) expect(look!.color).toBe(asked.color);
    }
  });

  it('knows the corner that small ones are in, and what they are cut to', () => {
    for (const shape of SHAPES) for (const corner of SPLIT_CORNERS) for (const cut of ['own', 'square', 'circle'] as const) {
      const { e, ids } = together(shape, 2, { layout: 'corner', corner, shape: cut, share: 0.3, line: 6, color: '#00ff00' });
      const { look } = splitOf(e.project, e.seq, ids[0]!)!;
      expect({ ...look, round: 0, share: 0 }, `${shape} ${corner} ${cut}`).toEqual({ layout: 'corner', corner, shape: cut, line: 6, color: '#00ff00', around: false, round: 0, share: 0 });
      expect(look!.share).toBeCloseTo(0.3, 2);
    }
  });

  it('makes several small ones fit above each other', () => {
    const { e, ids } = together('16:9', 4, { layout: 'corner', share: 0.6, shape: 'square' });
    const [, ...small] = partsOf(e, ids);
    expect(splitOf(e.project, e.seq, ids[0]!)!.look).toMatchObject({ layout: 'corner', corner: 'bottom-right', shape: 'square' });
    for (const [i, p] of small.entries()) {
      expect(p.y).toBeGreaterThan(0);
      if (i) expect(p.y + p.height).toBeLessThan(small[i - 1]!.y);
    }
  });

  it('calls what somebody has moved by hand just that', () => {
    const { e, ids } = together('9:16', 2, { layout: 'stack' });
    e.run('set_clip', { clipIds: [ids[1]], y: 0.1 });
    expect(splitOf(e.project, e.seq, ids[0]!)).toMatchObject({ look: null });
    const small = together('9:16', 2, { layout: 'corner' });
    small.e.run('set_clip', { clipIds: [small.ids[1]], x: 0, y: 0 });
    expect(splitOf(small.e.project, small.e.seq, small.ids[0]!)!.look).toMatchObject({ layout: 'corner', corner: null });
  });

  it('says to the assistant who is where', () => {
    const { e, ids } = together('9:16', 2, { layout: 'stack' });
    expect(sharingWords(e.project, e.seq).get(ids[1]!)).toBe(`shares the frame with ${ids[0]}, bottom`);
    expect(splitsIn(e.project, e.seq)).toHaveLength(1);
    e.run('link_clips', { clipIds: ids, action: 'unlink' });
    expect(linkedPictures(e.seq)).toEqual([]);
    expect(splitOf(e.project, e.seq, ids[0]!)).toBeNull();
  });
});

describe('a look for another number of shots or another frame', () => {
  it('keeps what means the same there', () => {
    const upright = FRAMES['9:16'];
    expect(layoutFor(2, upright)).toBe('stack');
    expect(layoutFor(2, FRAMES['16:9'])).toBe('columns');
    const grid: SplitLook = { ...usualSplit('grid', 3), line: 8, color: '#123456', round: 12 };
    expect(changedSplit(grid, 3, 2, upright)).toEqual({ ...grid, layout: 'stack', share: 0.5 });
    // An even split stays one, and a share that somebody has chosen stays as it is.
    expect(changedSplit(usualSplit('stack', 2), 2, 3, upright).share).toBeCloseTo(1 / 3);
    expect(changedSplit({ ...usualSplit('stack', 2), share: 0.7 }, 2, 3, upright).share).toBe(0.7);
    expect(changedSplit(grid, 3, 3, upright, { layout: 'corner' })).toEqual({ ...usualSplit('corner', 3), color: '#123456' });
  });

  it('turns with the frame', () => {
    const stack = usualSplit('stack', 2);
    expect(turnedSplit(stack, FRAMES['9:16'], FRAMES['16:9']).layout).toBe('columns');
    expect(turnedSplit(stack, FRAMES['9:16'], FRAMES['1:1']).layout).toBe('stack');
    const { e, ids } = together('9:16', 2, { layout: 'stack', line: 8, color: '#ffffff', focus: [{ clipId: '', x: 0.5, y: 0.5 }].slice(1) });
    e.run('set_sequence', { aspect: '16:9' });
    expect(splitOf(e.project, e.seq, ids[0]!)!.look).toMatchObject({ layout: 'columns', line: 8 });
    e.run('set_sequence', { aspect: '9:16' });
    expect(splitOf(e.project, e.seq, ids[0]!)!.look).toMatchObject({ layout: 'stack', line: 8 });
  });
});
