/** Moving pictures that go round, such as a GIF: a clip of one can be drawn out as far as one likes. */
import { beforeEach, describe, expect, it } from 'vitest';
import { makeAsset } from '../defaults';
import { describeAsset } from '../describe';
import { evaluateScene } from '../evaluate';
import { momentIn, sourceTimeAt } from '../timeline';
import { Editor } from './testing';

let e: Editor;
const gif = (duration: number, fields = {}) => makeAsset({ id: 'ast_gif', kind: 'video', name: 'wave.gif', duration, width: 240, height: 240, fps: 12.5, hasAlpha: true, loops: true, ...fields });
const add = (input = {}): string => e.run<{ clipId: string }>('add_clip', { assetId: 'ast_gif', at: 0, role: 'overlay', ...input }).clipId;

beforeEach(() => {
  e = new Editor();
  e.project = { ...e.project, assets: { ...e.project.assets, ast_gif: gif(1.5) } };
});

describe('a picture that goes round', () => {
  it('comes in with whole rounds, about as long as a still, and whole in the frame', () => {
    expect(e.clip(add())).toMatchObject({ duration: 90, sourceIn: 0, fit: 'contain' });
    const { clipId } = e.run('add_clip', { assetId: 'ast_gif', at: 10 });
    expect(e.track('overlay').clips.find((c) => c.id === clipId)?.transform.scale, 'one with holes lies over the film').toBe(0.5);
    e.project = { ...e.project, assets: { ...e.project.assets, ast_gif: gif(5, { hasAlpha: false }) } };
    expect(e.clip(add({ at: 15 }))).toMatchObject({ duration: 150, fit: 'cover', transform: { scale: 1 } });
    e.project = { ...e.project, assets: { ...e.project.assets, ast_gif: gif(0.96) } };
    expect(e.clip(add({ at: 25 })).duration).toBe(Math.round(4 * 0.96 * 30));
  });

  it('is as long as somebody asks for, without a word about where the file ends', () => {
    expect(e.clip(add({ duration: 20 })).duration).toBe(600);
    expect(e.lastNotes).toEqual([]);
  });

  it('can be drawn out at both ends, and is back at its beginning after each round', () => {
    const id = add({ at: 5 });
    e.run('trim_clip', { clipId: id, end: 12 });
    expect(e.clip(id).duration).toBe(210);
    e.run('trim_clip', { clipId: id, start: 4 });
    expect(e.clip(id)).toMatchObject({ start: 120, duration: 240 });
    expect(e.lastNotes).toEqual([]);
    const at = (frame: number): number => momentIn(e.project.assets.ast_gif!, sourceTimeAt(e.clip(id), frame, 30));
    expect(at(0)).toBeCloseTo(0.5 / 30);
    expect(at(45)).toBeCloseTo(0.5 / 30);
    expect(at(44)).toBeCloseTo(44.5 / 30);
    expect(at(230)).toBeCloseTo((230 % 45 + 0.5) / 30);
  });

  it('keeps its length when it is played faster in the same time, when it moves on in its round, and in place of a longer film', () => {
    const id = add({ duration: 6 });
    e.run('set_speed', { clipId: id, speed: 3, keep: 'duration' });
    expect(e.clip(id).duration).toBe(180);
    e.run('slip_clip', { clipId: id, by: 0.7 });
    expect(e.clip(id).sourceIn).toBeCloseTo(0.7);
    const film = e.run<{ clipId: string }>('add_clip', { assetId: 'ast_wide', at: 0, duration: 8 }).clipId;
    e.run('replace_media', { clipIds: [film], assetId: 'ast_gif' });
    expect(e.clip(film).duration).toBe(240);
  });

  it('is told to the copilot, and does not change what other films do', () => {
    expect(describeAsset(e.project.assets.ast_gif!)).toContain('any length');
    expect(momentIn(e.project.assets.ast_tall!, 12)).toBe(12);
    const id = e.run<{ clipId: string }>('add_clip', { assetId: 'ast_tall', at: 0, duration: 20 }).clipId;
    expect(e.clip(id).duration).toBe(300);
    expect(evaluateScene(e.seq, 299).items).toHaveLength(1);
  });
});
