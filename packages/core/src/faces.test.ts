import { describe, expect, it } from 'vitest';
import { addFaces, facesIn, facesKnown, momentRanges, unseen } from './faces';
import type { Asset, FaceBox, FaceTrack } from './types';

const face: FaceBox = { x: 0.5, y: 0.5, w: 0.1, h: 0.1 };
const film = (faces?: FaceTrack) => ({ kind: 'video', duration: 100, ...(faces ? { faces } : {}) }) as Asset;
/** A track of 100 seconds in which somebody is seen in these parts. */
const track = (...ranges: { start: number; end: number }[]): FaceTrack => ({ interval: 1, ranges, samples: Array.from({ length: 100 }, (_, i) => (ranges.some((r) => i >= r.start && i <= r.end) ? [face] : [])) });

describe('unseen', () => {
  it('asks for everything that is needed while nothing is known, inside the file', () => {
    expect(unseen(film(), [{ start: 90, end: 120 }, { start: -2, end: 5 }, { start: 4, end: 8 }])).toEqual([{ start: 0, end: 8 }, { start: 90, end: 100 }]);
  });
  it('leaves out what was looked at, and gaps shorter than a sample', () => {
    expect(unseen(film(track({ start: 10, end: 20 })), [{ start: 5, end: 25 }])).toEqual([{ start: 5, end: 10 }, { start: 20, end: 25 }]);
    expect(unseen(film(track({ start: 10, end: 20 })), [{ start: 9.5, end: 20.4 }])).toEqual([]);
  });
  it('knows it all when the whole file was searched', () => expect(facesKnown(film({ interval: 1, samples: [[face]] }), [{ start: 0, end: 100 }])).toBe(true));
  it('does not call a file known that nobody has looked at', () => expect(facesKnown(film(), [])).toBe(false));
});

describe('addFaces', () => {
  it('keeps what was known and adds what is new', () => {
    const both = addFaces(track({ start: 10, end: 20 }), track({ start: 40, end: 50 }), 100);
    expect(both.ranges).toEqual([{ start: 10, end: 20 }, { start: 40, end: 50 }]);
    expect([15, 30, 45].map((i) => both.samples[i]!.length)).toEqual([1, 0, 1]);
  });
  it('needs no ranges any more once everything was searched', () => {
    expect(addFaces(track({ start: 0, end: 50 }), track({ start: 50, end: 100 }), 100).ranges).toBeUndefined();
  });
});

describe('facesIn', () => {
  const known = track({ start: 10, end: 20 }, { start: 40, end: 60 });
  it('moves what is known to where a part of the file begins', () => {
    const part = facesIn(known, { start: 15, end: 45 });
    expect(part.ranges).toEqual([{ start: 0, end: 5 }, { start: 25, end: 30 }]);
    expect([0, 5, 6, 24, 25, 30].map((i) => part.samples[i]!.length)).toEqual([1, 1, 0, 0, 1, 1]);
    expect(part.samples).toHaveLength(31);
  });
  it('still knows that nobody looked there', () => {
    const part = facesIn(known, { start: 70, end: 80 });
    expect(facesKnown({ ...film(part), duration: 10 }, [{ start: 0, end: 10 }])).toBe(false);
    expect(facesIn({ interval: 1, samples: known.samples }, { start: 10, end: 20 }).ranges).toBeUndefined();
  });
});

describe('momentRanges', () => {
  const rounded = (...args: Parameters<typeof momentRanges>) => momentRanges(...args).map(({ start, end }) => [start, end].map((v) => Math.round(v * 100) / 100));
  it('gives a moment and its teaser a little room', () => {
    expect(rounded({ start: 10, end: 20, opening: { start: 15, end: 17 } })).toEqual([[14.96, 17.1], [9.94, 20.18]]);
  });
  it('shows nothing of another shot in that room', () => {
    expect(rounded({ start: 10, end: 20, opening: null }, [9.97, 20.1])).toEqual([[9.97, 20.1]]);
    expect(rounded({ start: 10, end: 20, opening: null }, [9.5, 10.2, 19.5, 20.5])).toEqual([[9.94, 20.18]]);
  });
});
