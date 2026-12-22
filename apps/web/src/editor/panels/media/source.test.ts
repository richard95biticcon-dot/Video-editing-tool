import { describe, expect, it } from 'vitest';
import { NO_MARKS, mark, panWindow, placeRange, zoomWindow } from './source';

const file = (inAt: number | null, out: number | null) => ({ in: inAt, out, duration: 20 });
const line = (inAt: number | null, out: number | null) => ({ in: inAt, out, playhead: 7 });

describe('marks', () => {
  it('never run backwards', () => {
    expect(mark({ in: null, out: 5 }, 'in', 8)).toEqual({ in: 8, out: null });
    expect(mark({ in: 6, out: null }, 'out', 4)).toEqual({ in: null, out: 4 });
    expect(mark({ in: 2, out: 9 }, 'in', 3)).toEqual({ in: 3, out: 9 });
    expect(mark(NO_MARKS, 'out', 4)).toEqual({ in: null, out: 4 });
  });
});

describe('three-point editing', () => {
  it('puts the marked part, or the whole file, at the playhead', () => {
    expect(placeRange(file(2, 5), line(null, null))).toEqual({ at: 7, from: 2, to: 5 });
    expect(placeRange(file(null, null), line(null, null))).toEqual({ at: 7, from: 0, to: 20 });
    expect(placeRange(file(2, 5), line(1, null))).toEqual({ at: 1, from: 2, to: 5 });
  });

  it('fills a range marked on the timeline', () => {
    expect(placeRange(file(3, null), line(10, 14))).toEqual({ at: 10, from: 3, to: 7 });
    expect(placeRange(file(null, null), line(10, 14))).toEqual({ at: 10, from: 0, to: 4 });
    expect(placeRange(file(3, 4), line(10, 14))).toEqual({ at: 10, from: 3, to: 7 });
    expect(placeRange(file(18, null), line(10, 14))).toEqual({ at: 10, from: 18, to: 20 });
  });

  it('works backwards from out marks', () => {
    expect(placeRange(file(null, 9), line(10, 14))).toEqual({ at: 10, from: 5, to: 9 });
    expect(placeRange(file(null, 3), line(10, 14))).toEqual({ at: 11, from: 0, to: 3 });
    expect(placeRange(file(2, 5), line(null, 14))).toEqual({ at: 11, from: 2, to: 5 });
    expect(placeRange(file(2, 10), line(null, 3))).toEqual({ at: 0, from: 7, to: 10 });
  });
});

describe('the strip', () => {
  it('zooms around the pointer and stays inside the file', () => {
    expect(zoomWindow({ from: 0, to: 100 }, 100, 0.5, 80)).toEqual({ from: 40, to: 90 });
    expect(zoomWindow({ from: 40, to: 90 }, 100, 4, 80)).toEqual({ from: 0, to: 100 });
    expect(zoomWindow({ from: 98, to: 100 }, 100, 0.01, 100)).toEqual({ from: 99, to: 100 });
    expect(zoomWindow({ from: 0, to: 0.4 }, 0.4, 0.5, 0.1)).toEqual({ from: 0, to: 0.4 });
  });

  it('moves along without running over the ends', () => {
    expect(panWindow({ from: 10, to: 20 }, 100, -30)).toEqual({ from: 0, to: 10 });
    expect(panWindow({ from: 10, to: 20 }, 100, 300)).toEqual({ from: 90, to: 100 });
  });
});
