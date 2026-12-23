import { outlineOf, type MaskPoint } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { acrossBox, bends, closest, into, outOf, traced, withPoint, type Place } from './trace';

const around = (from: number, to: number, r = 120, step = 0.04): Place[] => Array.from({ length: Math.round((to - from) / step) }, (_, i) => ({ x: 300 + r * Math.cos(from + i * step), y: 200 + r * Math.sin(from + i * step) }));
/** A hand is not a machine: whole pixels, and now and then one beside. */
const byHand = (way: Place[]): Place[] => way.map((p, i) => ({ x: Math.round(p.x + Math.sin(i * 7.3) * 0.8), y: Math.round(p.y + Math.cos(i * 5.1) * 0.8) }));
const line = (a: Place, b: Place): Place[] => Array.from({ length: 30 }, (_, i) => ({ x: a.x + ((b.x - a.x) * i) / 30, y: a.y + ((b.y - a.y) * i) / 30 }));
const farthest = (points: MaskPoint[], way: Place[]): number => Math.max(...way.map((p) => closest(points, p).off));

describe('an outline that was drawn in one go', () => {
  it('needs few points for a circle, also when the hand went past the place where it began', () => {
    const points = traced(byHand(around(0.3, 0.3 + 2 * Math.PI + 0.35)));
    expect(points.every((p) => p.round)).toBe(true);
    expect(points.length).toBeLessThanOrEqual(8);
    for (const [x, y] of outlineOf(points)) expect(Math.abs(Math.hypot(x - 300, y - 200) - 120)).toBeLessThan(3.5);
  });

  it('keeps corners, and gives a box just four', () => {
    const corners = [{ x: 100, y: 80 }, { x: 420, y: 95 }, { x: 400, y: 300 }, { x: 90, y: 280 }];
    const points = traced(byHand(corners.flatMap((c, i) => line(c, corners[(i + 1) % 4]!))));
    expect(points).toHaveLength(4);
    expect(points.some((p) => p.round)).toBe(false);
    for (const c of corners) expect(Math.min(...points.map((p) => Math.hypot(p.x - c.x, p.y - c.y)))).toBeLessThan(5);
  });

  it('follows something with bends and corners closely', () => {
    // A drop: round below, with a tip.
    const way = byHand([...line({ x: 300, y: 20 }, { x: 420, y: 200 }), ...around(0, Math.PI), ...line({ x: 180, y: 200 }, { x: 300, y: 20 })]);
    const points = traced(way);
    expect(points.filter((p) => !p.round)).toHaveLength(1);
    expect(points.length).toBeLessThan(14);
    expect(farthest(points, way)).toBeLessThan(3);
  });
});

describe('points that were clicked', () => {
  it('are corners where the way turns sharply, and bent everywhere else', () => {
    expect(bends([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 6 }, { x: 0, y: 6 }]).some((p) => p.round)).toBe(false);
    expect(bends(around(0, 2 * Math.PI, 120, Math.PI / 4)).every((p) => p.round)).toBe(true);
  });

  it('can be added to without changing a straight line', () => {
    const box = bends([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 6 }, { x: 0, y: 6 }]);
    const { side, at, off } = closest(box, { x: 4, y: 7 });
    expect([side, at, off]).toEqual([2, { x: 4, y: 6 }, 1]);
    expect(withPoint(box, side, at)).toEqual([...box.slice(0, 3), { x: 4, y: 6 }, box[3]]);
  });
});

it('finds the way from a turned clip to the picture and back', () => {
  const box = { cx: 200, cy: 120, width: -300, height: 100, rotation: 25 };
  expect(outOf(box, { x: 0.5, y: 0.5 })).toEqual({ x: 200, y: 120 });
  const there = outOf(box, { x: 0.9, y: 0.1, round: true });
  expect(into(box, there)).toEqual({ x: expect.closeTo(0.9, 9), y: expect.closeTo(0.1, 9), round: true });
});

describe('the line of a straight mask', () => {
  const box = { width: 400, height: 200 };
  const lengths = (x: number, y: number, degrees: number) => acrossBox(box, { x, y }, degrees).map((n) => Math.round(n));

  it('runs from edge to edge of the clip', () => {
    expect(lengths(0.25, 0.5, 0)).toEqual([-100, 300]);
    expect(lengths(0.25, 0.5, 180)).toEqual([-300, 100]);
    expect(lengths(0.5, 0.25, 90)).toEqual([-50, 150]);
    expect(lengths(0.5, 0.5, 45)).toEqual([-141, 141]);
  });

  it('stays in reach when it has left the clip', () => {
    expect(lengths(0.5, 1.2, 0)).toEqual([-60, 60]);
    expect(lengths(1.4, 1.4, 135)).toEqual([-60, 60]);
  });
});
