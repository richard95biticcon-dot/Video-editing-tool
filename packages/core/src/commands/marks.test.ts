import { beforeEach, describe, expect, it } from 'vitest';
import { DRAWN, drawnMark, penStrokes } from '../drawn';
import { undo } from '../history';
import { refScale } from '../layout';
import type { Clip, DrawnShape } from '../types';
import { runCommand } from './index';
import { placeMark } from './marks';
import { Editor } from './testing';

let e: Editor;
beforeEach(() => { e = new Editor(); });

const TALL = { width: 1080, height: 1920 };
const WIDE = { width: 1920, height: 1080 };

/** Where a point of the mark's box ends up in the frame, as fractions from its centre. */
function inFrame(placed: ReturnType<typeof placeMark>, seq: typeof TALL, x: number, y: number) {
  const ref = refScale(seq);
  const [w, h] = [(placed.width * seq.width) / ref, (placed.height * seq.height) / ref];
  const turn = (placed.rotation * Math.PI) / 180;
  const [dx, dy] = [x - w / 2, (y - h / 2) * (placed.flipY ? -1 : 1)];
  return { x: placed.x + ((dx * Math.cos(turn) - dy * Math.sin(turn)) * ref) / seq.width, y: placed.y + ((dx * Math.sin(turn) + dy * Math.cos(turn)) * ref) / seq.height };
}

const shaft = (id: DrawnShape, placed: ReturnType<typeof placeMark>, seq: typeof TALL) => {
  const ref = refScale(seq);
  const { ink } = penStrokes({ shape: id, thickness: placed.thickness, hand: 1 }, (placed.width * seq.width) / ref, (placed.height * seq.height) / ref)[0]!;
  return [ink[0]!, ink.at(-1)!].map(([ax, ay, bx, by]) => inFrame(placed, seq, (ax + bx) / 2, (ay + by) / 2)) as [{ x: number; y: number }, { x: number; y: number }];
};

describe('where a mark goes', () => {
  it('brings the tip of every arrow exactly where it should point, from every side', () => {
    for (const seq of [TALL, WIDE]) {
      for (const id of ['drawn-arrow', 'curved-arrow', 'looped-arrow'] as const) {
        for (const [from, to] of [[{ x: -0.3, y: -0.2 }, { x: 0.2, y: 0.1 }], [{ x: 0.4, y: 0.1 }, { x: -0.1, y: 0.15 }], [{ x: 0, y: -0.3 }, { x: 0, y: 0.1 }], [{ x: 0.1, y: 0.2 }, { x: 0.05, y: -0.05 }]] as const) {
          const [tail, tip] = shaft(id, placeMark(drawnMark(id)!, seq, { from, to }), seq);
          expect(Math.hypot(tip.x - to.x, tip.y - to.y), `${id} to ${JSON.stringify(to)}`).toBeLessThan(0.006);
          expect(Math.hypot(tail.x - from.x, tail.y - from.y), `${id} from ${JSON.stringify(from)}`).toBeLessThan(0.006);
        }
      }
    }
  });

  it('lets an arrow come to a thing from the side with more room, stops short of it, and stays in the frame', () => {
    for (const seq of [TALL, WIDE]) {
      for (const [x, y] of [[-0.3, -0.25], [0.3, 0.2], [0.25, -0.3], [0, 0]] as const) {
        const around = { x, y, width: 0.2, height: 0.12 };
        const [tail, tip] = shaft('curved-arrow', placeMark(drawnMark('curved-arrow')!, seq, { around }), seq);
        expect(Math.sign(tail.x - x), `${x}, ${y}`).toBe(x > 0 ? -1 : 1);
        expect(Math.sign(tail.y - y), `${x}, ${y}`).toBe(y > 0 ? -1 : 1);
        expect(Math.max(Math.abs(tail.x), Math.abs(tail.y))).toBeLessThan(0.5);
        expect(((tip.x - x) / 0.1) ** 2 + ((tip.y - y) / 0.06) ** 2, `the tip lies on the thing at ${x}, ${y}`).toBeGreaterThan(0.9);
        expect(Math.hypot(tip.x - x, tip.y - y)).toBeLessThan(0.2);
      }
    }
  });

  it('goes around, under and over the thing it is about', () => {
    const around = { x: 0.1, y: -0.2, width: 0.4, height: 0.1 };
    const placed = (id: DrawnShape) => placeMark(drawnMark(id)!, TALL, { around });
    for (const id of ['circled', 'boxed', 'brackets', 'burst'] as const) {
      const { width, height, x, y } = placed(id);
      expect([x, y], id).toEqual([0.1, -0.2]);
      expect(width > 0.4 && height > 0.1, id).toBe(true);
    }
    for (const id of ['underline', 'double-underline', 'squiggle'] as const) {
      const { y, height, width } = placed(id);
      expect(y - height / 2, id).toBeGreaterThan(-0.15);
      expect(y - height / 2, id).toBeLessThan(-0.13);
      expect(width, id).toBeCloseTo(0.42);
    }
    expect(placed('highlighter')).toMatchObject({ y: -0.2, height: 0.1, thickness: 192 });
    const { x, y } = placed('sparks');
    expect(x > 0.28 && y < -0.24).toBe(true);
  });

  it('stays in the frame around something at its edge', () => {
    for (const seq of [TALL, WIDE]) {
      for (const around of [{ x: 0.4, y: 0.42, width: 0.2, height: 0.14 }, { x: 0, y: 0, width: 1, height: 0.5 }, { x: -0.45, y: -0.4, width: 0.3, height: 0.3 }]) {
        for (const id of ['circled', 'boxed', 'brackets', 'burst'] as const) {
          const { x, y, width, height } = placeMark(drawnMark(id)!, seq, { around });
          expect(Math.max(Math.abs(x) + width / 2, Math.abs(y) + height / 2), `${id} around ${JSON.stringify(around)}`).toBeLessThan(0.5);
          expect(width > around.width * 0.6 && height > around.height * 0.6, `${id} around ${JSON.stringify(around)}`).toBe(true);
        }
      }
    }
  });

  it('draws small things with a finer pen, unless it is told how thick', () => {
    const { thickness } = placeMark(drawnMark('circled')!, TALL, { around: { x: 0, y: 0, width: 0.1, height: 0.05 } });
    expect(thickness).toBeLessThan(drawnMark('circled')!.thickness * 0.7);
    expect(placeMark(drawnMark('circled')!, TALL, { thickness: 30, around: { x: 0, y: 0, width: 0.1, height: 0.05 } }).thickness).toBe(30);
  });
});

describe('add_mark', () => {
  it('puts every mark on the picture, drawing itself, in the colour of the brand', () => {
    for (const { id, name } of DRAWN) {
      const { clipId } = e.run('add_mark', { mark: id, at: 1 });
      const clip = e.clip(clipId);
      expect(clip).toMatchObject({ kind: 'shape', name, start: 30, duration: 75, motionIn: { id: 'draw' }, shape: { shape: id, drawn: 1, hand: 1, fill: '#d7f64a' } });
      expect(clip.motionIn!.duration).toBeLessThan(clip.duration);
    }
  });

  it('marks words from behind, under the title and above the film', () => {
    e.run('add_clip', { assetId: 'ast_tall', at: 0, role: 'main' });
    const title = e.run('add_text', { text: 'Read this', at: 0, duration: 3 }).clipId;
    const { clipId } = e.run('add_mark', { mark: 'highlighter', at: 0, duration: 3, behind: title });
    const row = (id: string) => e.seq.tracks.findIndex((t) => t.clips.some((c) => c.id === id));
    expect(row(clipId)).toBe(row(title) - 1);
    expect(row(clipId)).toBeGreaterThan(e.seq.tracks.findIndex((t) => t.role === 'main'));
    expect(e.clip(clipId).blend).toBe('normal');
    // The next one shares that track when there is room.
    const count = e.seq.tracks.length;
    const later = e.run('add_text', { text: 'And this', at: 4, duration: 2, trackId: e.seq.tracks[row(title)]!.id }).clipId;
    const second = e.run('add_mark', { mark: 'highlighter', at: 4, duration: 2, behind: later }).clipId;
    expect([row(second), e.seq.tracks.length]).toEqual([row(clipId), count]);
  });

  it('pulls the marker once for every line of a title, where the words are, in a colour they can be read on', () => {
    const title = e.run('add_text', { text: 'One line here\nand another one', at: 0, duration: 3, y: 0.1, style: { size: 80, lineHeight: 1.2, fill: '#ffffff' } }).clipId;
    const mark = e.clip(e.run('add_mark', { mark: 'highlighter', at: 0, duration: 3, behind: title }).clipId);
    expect(mark.transform.y).toBeCloseTo(0.1);
    expect(mark.shape!.width).toBeGreaterThan(0.4);
    expect(mark.shape!.thickness).toBeCloseTo(96, 0);
    expect(penStrokes(mark.shape!, mark.shape!.width * 1080, mark.shape!.height * 1920)).toHaveLength(2);
    // Lime and yellow are both too close to white letters.
    expect(mark.shape!.fill).toBe('#111111');
    const dark = e.run('add_text', { text: 'Dark words', at: 4, duration: 3, style: { fill: '#111111' } }).clipId;
    expect(e.clip(e.run('add_mark', { mark: 'highlighter', at: 4, behind: dark, color: '#ff00aa' }).clipId).shape!.fill).toBe('#ff00aa');
  });

  it('tints what is below a highlighter instead of covering it, and never with a dark colour', () => {
    e.project = { ...e.project, brand: { ...e.project.brand, colors: ['#111111', '#ffffff', '#3a1d6e'] } };
    expect(e.clip(e.run('add_mark', { mark: 'highlighter', at: 0 }).clipId)).toMatchObject({ blend: 'multiply', shape: { fill: '#ffe14a' } });
    expect(e.clip(e.run('add_mark', { mark: 'circled', at: 0 }).clipId)).toMatchObject({ blend: 'normal', shape: { fill: '#3a1d6e' } });
  });

  it('keeps the pen of the marks before it', () => {
    e.run('add_mark', { mark: 'tick', at: 0, color: '#ff3b30' });
    e.run('add_mark', { mark: 'highlighter', at: 0, color: '#aaff00' });
    expect(e.clip(e.run('add_mark', { mark: 'drawn-arrow', at: 3 }).clipId).shape!.fill).toBe('#ff3b30');
    expect(e.clip(e.run('add_mark', { mark: 'highlighter', at: 3 }).clipId).shape!.fill).toBe('#aaff00');
  });

  it('puts a ring behind the sticker at the corner of the same thing, and a cross over it', () => {
    const around = { x: 0, y: 0, width: 0.4, height: 0.4 };
    const place = (id: string) => e.seq.tracks.findIndex((t) => t.clips.some((c) => c.id === id));
    const { clipId: sticker } = e.run('add_sticker', { sticker: 'seal', at: 1, duration: 3, on: around });
    const { clipId: ring } = e.run('add_mark', { mark: 'circled', at: 1, duration: 3, around });
    const { clipId: cross } = e.run('add_mark', { mark: 'cross', at: 1, duration: 3, around });
    const { clipId: elsewhere } = e.run('add_mark', { mark: 'circled', at: 1, duration: 3, around: { x: -0.3, y: 0.4, width: 0.1, height: 0.05 } });
    expect(place(ring)).toBeLessThan(place(sticker));
    expect(place(cross)).toBeGreaterThan(place(sticker));
    expect(place(elsewhere)).toBeGreaterThan(place(sticker));
  });

  it('is gone after one undo', () => {
    const before = e.project.sequences;
    e.run('add_mark', { mark: 'tick', at: 0 });
    expect(undo(e.project, e.history)!.project.sequences).toEqual(before);
  });
});

describe('changing a mark', () => {
  const mark = (id: DrawnShape = 'circled'): Clip => e.clip(e.run('add_mark', { mark: id, at: 0 }).clipId);

  it('changes the pen, the hand and how much is there', () => {
    const { id } = mark();
    e.run('set_shape', { clipIds: [id], thickness: 30, hand: 5, drawn: 0.5, alive: true });
    expect(e.clip(id).shape).toMatchObject({ thickness: 30, hand: 5, drawn: 0.5, alive: true });
    e.run('set_shape', { clipIds: [id], alive: false });
    expect(e.clip(id).shape).not.toHaveProperty('alive');
    e.run('set_keyframes', { clipId: id, path: 'shape.drawn', keys: [{ t: 0, v: 0 }, { t: 1, v: 1 }] });
    expect(e.clip(id).keyframes['shape.drawn']).toHaveLength(2);
  });

  it('becomes another mark of the same width, in a box that suits it', () => {
    const { id, shape } = mark('circled');
    e.run('set_shape', { clipIds: [id], shape: 'boxed' });
    expect(e.clip(id).shape).toMatchObject({ shape: 'boxed', width: shape!.width, height: shape!.height });
    e.run('set_shape', { clipIds: [id], shape: 'underline' });
    expect(e.clip(id).shape!.width).toBe(shape!.width);
    expect(e.clip(id).shape!.height).toBeLessThan(0.03);
    expect(e.clip(id).name).toBe('Underline');
    e.run('set_clip', { clipIds: [id], name: 'Under the price' });
    e.run('set_shape', { clipIds: [id], shape: 'tick' });
    expect(e.clip(id).name).toBe('Under the price');
  });

  it('turns a plain shape into a mark, but gives no pen to one that stays plain', () => {
    const { clipId } = e.run('add_shape', { shape: 'ellipse', at: 0 });
    expect(() => e.run('set_shape', { clipIds: [clipId], thickness: 20 })).toThrow(/only marks drawn by hand/);
    expect(() => e.run('set_keyframes', { clipId, path: 'shape.drawn', keys: [{ t: 0, v: 0 }] })).toThrow(/cannot be animated/);
    e.run('set_shape', { clipIds: [clipId], shape: 'circled', thickness: 20 });
    expect(e.clip(clipId).shape).toMatchObject({ shape: 'circled', thickness: 20, drawn: 1, hand: 1 });
  });

  it('becomes a plain shape, which has no pen and cannot draw itself', () => {
    const { id, shape } = mark('underline');
    e.run('set_motion', { clipIds: [id], in: { id: 'draw' }, out: { id: 'fade' } });
    e.run('set_keyframes', { clipId: id, path: 'shape.drawn', keys: [{ t: 0, v: 0 }, { t: 1, v: 1 }] });
    e.run('set_shape', { clipIds: [id], shape: 'star' });
    const star = e.clip(id);
    expect(star.name).toBe('Star');
    expect(star.shape).toEqual({ shape: 'star', width: shape!.width, height: expect.closeTo((shape!.width * e.seq.width) / e.seq.height), fill: shape!.fill, stroke: shape!.stroke, radius: shape!.radius });
    expect([star.motionIn, star.motionOut?.id, star.keyframes]).toEqual([undefined, 'fade', {}]);
    expect(() => e.run('set_shape', { clipIds: [id], shape: 'arrow', thickness: 12 })).toThrow(/only marks drawn by hand/);
  });

  it('keeps the box of a plain shape that becomes one of about the same form', () => {
    const { clipId } = e.run('add_shape', { shape: 'rect', at: 0, width: 0.6, height: 0.1 });
    e.run('set_shape', { clipIds: [clipId], shape: 'ellipse' });
    expect(e.clip(clipId).shape).toMatchObject({ shape: 'ellipse', width: 0.6, height: 0.1 });
    e.run('set_shape', { clipIds: [clipId], shape: 'line' });
    expect(e.clip(clipId).shape).toMatchObject({ shape: 'line', width: 0.6, height: 0.006 });
  });

  it('is as large in a copy of another shape as it was', () => {
    const { shape } = mark('circled');
    const { project, output } = runCommand(e.project, 'duplicate_sequence', { sequenceId: e.seq.id, aspect: '1:1' });
    const copy = project.sequences[(output as { sequenceId: string }).sequenceId]!;
    const same = copy.tracks.flatMap((t) => t.clips).find((c) => c.shape)!.shape!;
    expect([same.width * copy.width, same.height * copy.height].map(Math.round)).toEqual([shape!.width * 1080, shape!.height * 1920].map(Math.round));
  });
});

describe('a line that draws itself', () => {
  it('says so where there is no line', () => {
    const film = e.run('add_clip', { assetId: 'ast_wide', at: 0, role: 'main' }).clipId;
    e.run('set_motion', { clipIds: [film], in: { id: 'draw' } });
    expect(e.lastNotes.join()).toContain('only works on marks drawn by hand');
    const { clipId } = e.run('add_mark', { mark: 'tick', at: 0, out: { id: 'draw' } });
    expect(e.lastNotes).toEqual([]);
    expect(e.clip(clipId).motionOut?.id).toBe('draw');
  });
});
