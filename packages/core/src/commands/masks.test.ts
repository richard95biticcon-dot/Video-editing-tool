import { beforeEach, describe, expect, it } from 'vitest';
import { evaluateScene, mediaNeeds, type Layer, type SceneItem } from '../evaluate';
import { boxAround, outlineOf, pointsInMask, pointsOnClip } from '../inside';
import type { MaskPoint } from '../types';
import { Editor } from './testing';

let e: Editor;
beforeEach(() => { e = new Editor(); });

const layer = (item: SceneItem | undefined): Layer => (item as { layer: Layer }).layer;
const shown = (frame: number) => evaluateScene(e.seq, frame).items.map((i) => {
  const at = layer(i);
  return at.within ? `${at.clip.id} in ${layer(at.within).clip.id}` : at.clip.id;
});

describe('a clip inside the layer above it', () => {
  const title = () => e.run('add_text', { text: 'SALE', at: 1, duration: 3 }).clipId;

  it('is seen through a title for as long as that is there, and in full before and after', () => {
    const film = e.run('add_clip', { assetId: 'ast_wide', at: 0, from: 0, to: 6, role: 'broll' }).clipId;
    const words = title();
    e.run('show_inside', { clipIds: [film], by: 'shape' });
    expect(shown(0)).toEqual([film]);
    expect(shown(45)).toEqual([`${film} in ${words}`]);
    expect(shown(150)).toEqual([film]);
    e.run('show_inside', { clipIds: [film], by: 'off' });
    expect(shown(45)).toEqual([film, words]);
    expect(e.clip(film).inside).toBeUndefined();
  });

  it('takes only the track right above, never captions further up', () => {
    const film = e.run('add_clip', { assetId: 'ast_wide', at: 0, from: 0, to: 6, role: 'main' }).clipId;
    const words = title();
    e.run('show_inside', { clipIds: [film], by: 'shape' });
    expect(shown(45)).toEqual([film, words]);
    expect(e.lastNotes.join()).toContain('Nothing lies on the track right above');
  });

  it('stops when the layer above is switched off or its track hidden', () => {
    const film = e.run('add_clip', { assetId: 'ast_wide', at: 0, from: 0, to: 6, role: 'broll' }).clipId;
    const words = title();
    e.run('show_inside', { clipIds: [film], by: 'shape' });
    e.run('set_clip', { clipIds: [words], enabled: false });
    expect(shown(45)).toEqual([film]);
    e.run('set_clip', { clipIds: [words], enabled: true });
    e.run('set_track', { trackId: e.track('overlay').id, hidden: true });
    expect(shown(45)).toEqual([film]);
  });

  it('asks for the pictures of both', () => {
    const film = e.run('add_clip', { assetId: 'ast_wide', at: 0, from: 0, to: 6, role: 'broll' }).clipId;
    const logo = e.run('add_clip', { assetId: 'ast_still', at: 0, duration: 6, role: 'overlay' }).clipId;
    e.run('show_inside', { clipIds: [film], by: 'bright' });
    expect(shown(10)).toEqual([`${film} in ${logo}`]);
    expect(mediaNeeds(e.project, e.seq, 10).map((n) => n.assetId)).toEqual(['ast_wide', 'ast_still']);
  });

  it('puts a film into letters on a track of its own, linked, and replaces it the next time', () => {
    const words = title();
    const tracks = e.seq.tracks.length;
    e.run('add_clip', { assetId: 'ast_still', at: 0, duration: 6, role: 'broll' });
    const first = e.run('fill_letters', { clipId: words, assetId: 'ast_tall', from: 2 }).clipId;
    expect(e.seq.tracks).toHaveLength(tracks + 1);
    expect(shown(45).at(-1)).toBe(`${first} in ${words}`);
    expect(e.clip(first)).toMatchObject({ start: 30, duration: 90, sourceIn: 2, inside: 'shape', linkId: e.clip(words).linkId });
    expect(e.clip(first).audio.muted).toBe(true);
    const second = e.run('fill_letters', { clipId: words, assetId: 'ast_wide' }).clipId;
    expect(e.seq.tracks).toHaveLength(tracks + 1);
    expect(shown(45).at(-1)).toBe(`${second} in ${words}`);
  });

  it('says so when the film ends before the words do', () => {
    const words = title();
    const made = e.run('fill_letters', { clipId: words, assetId: 'ast_tall', from: 8.5 });
    expect(made.end - made.start).toBeCloseTo(1.5, 1);
    expect(e.lastNotes.join()).toContain('is over after 1.5 s');
  });
});

describe('a mask drawn by hand', () => {
  const triangle: MaskPoint[] = [{ x: 0.5, y: 0.2 }, { x: 0.8, y: 0.7 }, { x: 0.2, y: 0.7 }];

  it('is kept as an outline in its own box, so it can move as a whole', () => {
    const film = e.run('add_clip', { assetId: 'ast_wide', at: 0, from: 0, to: 6 }).clipId;
    e.run('draw_mask', { clipId: film, points: triangle, feather: 0.1 });
    const { mask } = e.clip(film);
    expect(mask).toMatchObject({ shape: 'path', feather: 0.1, rotation: 0 });
    expect([mask.x, mask.y, mask.width, mask.height].map((v) => Math.round(v * 1000) / 1000)).toEqual([0.5, 0.45, 0.6, 0.5]);
    expect(mask.path!.map((p) => [p.x, p.y].map((v) => Math.round(v * 100) / 100))).toEqual([[0, -0.5], [0.5, 0.5], [-0.5, 0.5]]);
  });

  it('gets a new outline without losing what it follows', () => {
    const film = e.run('add_clip', { assetId: 'ast_wide', at: 0, from: 0, to: 6 }).clipId;
    e.run('draw_mask', { clipId: film, points: triangle });
    e.run('set_keyframes', { clipId: film, path: 'mask.x', keys: [{ t: 0, v: 0.5 }, { t: 2, v: 0.7 }] });
    const keys = e.clip(film).keyframes['mask.x'];
    e.run('draw_mask', { clipId: film, points: [...triangle.map((p) => ({ ...p, x: p.x + 0.2 })), { x: 0.4, y: 0.4 }], at: 2 });
    expect(e.clip(film).keyframes['mask.x']).toEqual(keys);
    expect(e.clip(film).mask.path!.slice(0, 3).map((p) => [p.x, p.y].map((v) => Math.round(v * 100) / 100))).toEqual([[0, -0.5], [0.5, 0.5], [-0.5, 0.5]]);
  });

  it('goes along with what is in it, and keeps its outline', () => {
    const film = e.run('add_clip', { assetId: 'ast_wide', at: 0, from: 0, to: 2 }).clipId;
    const runs = [Array.from({ length: 21 }, (_, i) => ({ t: i / 10, x: 0.5 + i / 100, y: 0.45, width: 0.6, height: 0.5, turn: 0 }))];
    expect(() => e.run('follow_with_mask', { clipId: film, runs, grow: 1, shape: 'path' })).toThrow(/No outline was drawn/);
    e.run('draw_mask', { clipId: film, points: triangle });
    const { path } = e.clip(film).mask;
    e.run('follow_with_mask', { clipId: film, runs, grow: 1, shape: 'path' });
    expect(e.clip(film).mask).toMatchObject({ shape: 'path', path });
    expect(e.clip(film).keyframes['mask.x']!.at(-1)!.v).toBeCloseTo(0.695, 2);
  });

  it('goes to the clip and back, also when it is turned', () => {
    const mask = { x: 0.3, y: 0.6, width: 0.4, height: 0.2, rotation: 33 };
    const size = { width: 1920, height: 1080 };
    const there = pointsOnClip(pointsInMask(triangle, mask, size), mask, size);
    there.forEach((p, i) => {
      expect(p.x).toBeCloseTo(triangle[i]!.x, 9);
      expect(p.y).toBeCloseTo(triangle[i]!.y, 9);
    });
  });

  it('bends through round points and stays straight between corners', () => {
    const circle = outlineOf([[0, -1], [1, 0], [0, 1], [-1, 0]].map(([x, y]) => ({ x: x!, y: y!, round: true })));
    expect(circle).toHaveLength(48);
    for (const [x, y] of circle) expect(Math.hypot(x, y)).toBeCloseTo(1, 1);
    expect(outlineOf(triangle)).toEqual(triangle.map((p) => [p.x, p.y]));
    expect(outlineOf(Array.from({ length: 64 }, (_, i) => ({ x: Math.sin(i / 10), y: Math.cos(i / 10), round: true }))).length).toBeLessThanOrEqual(128);
    expect(boxAround(triangle)).toMatchObject({ rotation: 0 });
  });
});
