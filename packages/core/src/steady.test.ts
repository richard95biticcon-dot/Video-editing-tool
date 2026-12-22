import { describe, expect, it } from 'vitest';
import { makeClip } from './defaults';
import { applyMap, pictureInBox } from './picture';
import { correctionAt, fitSteady, neededZoom, packShake, unmeasured } from './steady';
import type { Clip } from './types';

const FPS = 30;
const ASPECT = 16 / 9;

/** Movement between frames, from where the picture is at each of them. */
const film = (at: (t: number) => { x: number; y: number; turn?: number }, frames = 120, cuts: number[] = []) =>
  packShake(ASPECT, Array.from({ length: frames }, (_, i) => {
    const [a, b] = [at((i - 1) / FPS), at(i / FPS)];
    const fresh = i === 0 || cuts.includes(i);
    return { t: i / FPS, x: fresh ? 0 : b.x - a.x, y: fresh ? 0 : b.y - a.y, turn: fresh ? 0 : (b.turn ?? 0) - (a.turn ?? 0), cut: cuts.includes(i) };
  }));

const clip = (shake: ReturnType<typeof film>, strength = 0.5, zoom = 1): Clip => makeClip('video', { id: 'c', assetId: 'a', start: 0, duration: 120, steady: { enabled: true, strength, zoom, assetId: 'a', shake } });

/** How unevenly something moves that stands still in the world, in thousandths of the width. */
const jitter = (c: Clip, at: (t: number) => { x: number }, frames = 120, steadied = true): number => {
  const x = Array.from({ length: frames }, (_, i) => {
    const place = 0.5 + at(i / FPS).x;
    return steadied ? applyMap(pictureInBox(c, (i + 0.5) / FPS), place, 0.5)[0] : place;
  });
  const bends = x.slice(2).map((v, i) => v - 2 * x[i + 1]! + x[i]!);
  return Math.sqrt(bends.reduce((a, b) => a + b * b, 0) / bends.length) * 1000;
};

const hand = (t: number) => ({ x: 0.006 * Math.sin(t * 40) + 0.004 * Math.sin(t * 23 + 1), y: 0.005 * Math.cos(t * 31), turn: 0.3 * Math.sin(t * 27) });

describe('steadying', () => {
  it('takes most of a shaking hand out', () => {
    const c = clip(film(hand));
    expect(jitter(c, hand)).toBeLessThan(jitter(c, hand, 120, false) / 12);
  });

  it('leaves an even pan alone, also where it begins and ends', () => {
    const pan = (t: number) => ({ x: 0.1 * t, y: 0 });
    const shake = film(pan);
    for (let i = 0; i < 120; i++) expect(Math.abs(correctionAt(clip(shake), (i + 0.5) / FPS)!.x)).toBeLessThan(1e-4);
    expect(neededZoom(shake, 0.5, { start: 0, end: 4 })).toBeLessThan(1.001);
  });

  it('does not mix the movement of two shots', () => {
    const jump = (t: number) => ({ x: t < 2 ? 0 : 0.4, y: 0 });
    const shake = film(jump, 120, [60]);
    expect(shake.cuts).toEqual([60]);
    for (let i = 0; i < 120; i++) expect(correctionAt(clip(shake, 1), (i + 0.5) / FPS)!.x).toBeCloseTo(0, 6);
  });

  it('shows no edge with the zoom it asks for, and one with less', () => {
    const shake = film(hand);
    const zoom = neededZoom(shake, 0.5, { start: 0, end: 4 });
    expect(zoom).toBeGreaterThan(1.01);
    const uncovered = (z: number) => Array.from({ length: 120 }, (_, i) => {
      const map = pictureInBox(clip(shake, 0.5, z), (i + 0.5) / FPS);
      const corners = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([x, y]) => applyMap(map, x!, y!));
      // Small angles: every corner of the picture has to lie outside of the frame on both axes.
      return corners.some(([x, y], k) => (k === 0 || k === 3 ? x > 1e-9 : x < 1 - 1e-9) || (k < 2 ? y > 1e-9 : y < 1 - 1e-9));
    }).filter(Boolean).length;
    expect(uncovered(zoom + 0.002)).toBe(0);
    expect(uncovered(1 + (zoom - 1) / 2)).toBeGreaterThan(0);
  });

  it('gives up strength rather than going too close', () => {
    const wild = (t: number) => ({ x: 0.2 * Math.sin(t * 6), y: 0 });
    const shake = film(wild);
    const fit = fitSteady(shake, 0.9, { start: 0, end: 4 }, 1.2);
    expect(fit.zoom).toBeLessThanOrEqual(1.201);
    expect(fit.strength).toBeLessThan(0.9);
    expect(fit.strength).toBeGreaterThan(0);
  });

  it('is the same for a moment of the file, wherever the clip was cut', () => {
    const shake = film(hand);
    const [whole, half] = [clip(shake), { ...clip(shake), sourceIn: 2, duration: 60 }];
    expect(correctionAt(half, 2.5)).toEqual(correctionAt(whole, 2.5));
  });

  it('knows when a clip was made longer than what was measured', () => {
    const shake = film(hand);
    expect(unmeasured(shake, { start: 0, end: 4 })).toBe(false);
    expect(unmeasured(shake, { start: 0, end: 5 })).toBe(true);
  });
});
