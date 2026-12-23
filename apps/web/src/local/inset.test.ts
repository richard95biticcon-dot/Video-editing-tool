import type { Area, FaceBox } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { aroundFace, findInset, steadyFace, type Look } from './inset';
import { texture } from './testing';

const [W, H, FRAMES] = [480, 270, 12];
type Color = [number, number, number];
type Paint = (x: number, y: number, frame: number) => Color | null;

/** Frames from layers, the first that has something to say about a pixel wins. With the grain and the soft edges a small copy of a film has. */
function film(layers: Paint[]): Look[] {
  let seed = 7;
  const grain = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff - 0.5) * 5;
  return Array.from({ length: FRAMES }, (_, frame) => {
    const data = new Uint8ClampedArray(W * H * 4);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const color = layers.map((l) => l(x, y, frame)).find((c) => c) ?? [30, 32, 38];
        for (let c = 0; c < 3; c++) data[(y * W + x) * 4 + c] = color[c]! + grain();
        data[(y * W + x) * 4 + 3] = 255;
      }
    }
    return { width: W, height: H, data };
  });
}

const box = (area: Area, inside: (x: number, y: number, frame: number) => Color, border?: Color): Paint => {
  const [x0, y0, x1, y1] = [Math.round(area.x * W), Math.round(area.y * H), Math.round((area.x + area.width) * W), Math.round((area.y + area.height) * H)];
  return (x, y, frame) => {
    if (x >= x0 && x < x1 && y >= y0 && y < y1) return inside(x - x0, y - y0, frame);
    return border && x >= x0 - 2 && x < x1 + 2 && y >= y0 - 2 && y < y1 + 2 ? border : null;
  };
};
/** A room with somebody in it who moves a little. */
const person = (seed: number) => (x: number, y: number, frame: number): Color => {
  const v = texture(x * 1.5 + Math.sin(frame * 1.7) * 6, y * 1.5 + Math.cos(frame * 2.3) * 5, seed);
  return [v * 0.9 + 40, v * 0.7 + 30, v * 0.55 + 25];
};
const game: Paint = (x, y, frame) => {
  const v = texture(x + frame * 60, y + frame * 25, 90);
  return [v * 0.4, v * 0.9, v * 0.5 + 30];
};
/** An editor with a side bar, a bar on top and lines of text that change now and then. */
const editor: Paint = (x, y, frame) => {
  if (y < 18) return [52, 54, 62];
  if (x < 84) return (y % 12 < 6 && x > 10 && x < 20 + ((y * 7) % 50)) ? [150, 152, 160] : [38, 40, 48];
  const page = Math.floor(frame / 4);
  const line = Math.floor(y / 10);
  return y % 10 < 5 && x > 96 && x < 110 + ((line * 53 + page * 31) % 260) && (x + line * 3) % 23 > 3 ? [190, 200, 170] : [24, 26, 32];
};

/** How much of two boxes is common to both. */
function overlap(a: Area | null, b: Area): number {
  if (!a) return 0;
  const width = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x));
  const height = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
  return (width * height) / (a.width * a.height + b.width * b.height - width * height);
}
/** A face where one is in a camera picture. */
const faceIn = (a: Area): FaceBox => ({ x: a.x + a.width * 0.52, y: a.y + a.height * 0.45, w: a.height * 0.3 * (H / W), h: a.height * 0.38 });

const PLACES: Area[] = [
  { x: 0.78, y: 0.72, width: 0.2, height: 0.24 }, { x: 0, y: 0, width: 0.25, height: 0.25 }, { x: 0.02, y: 0.55, width: 0.18, height: 0.4 }, { x: 0.7, y: 0.03, width: 0.27, height: 0.36 },
];

describe('findInset', () => {
  it('finds the camera on a screen that mostly stands still, with and without a known face', () => {
    for (const [i, place] of PLACES.entries()) {
      const looks = film([box(place, person(i)), editor]);
      expect(overlap(findInset(looks), place), `${i} without`).toBeGreaterThan(0.9);
      expect(overlap(findInset(looks, faceIn(place)), place), `${i} with`).toBeGreaterThan(0.9);
    }
  });

  it('leaves the frame around the camera out', () => {
    for (const border of [[245, 245, 245], [140, 80, 255], [0, 0, 0]] as Color[]) {
      const looks = film([box(PLACES[0]!, person(3), border), editor]);
      expect(overlap(findInset(looks, faceIn(PLACES[0]!)), PLACES[0]!)).toBeGreaterThan(0.9);
    }
  });

  it('tells the person from the map of a game by the face', () => {
    const map: Area = { x: 0.8, y: 0.68, width: 0.19, height: 0.3 };
    for (const place of [PLACES[1]!, PLACES[2]!]) {
      const looks = film([box(place, person(5)), box(map, (x, y, f) => [40 + ((x * 7 + y * 3 + f * 11) % 90), 60, 70], [200, 180, 120]), game]);
      expect(overlap(findInset(looks, faceIn(place)), place)).toBeGreaterThan(0.88);
      // Everything moves, and nobody was recognised: a guess would be as likely to be the map.
      expect(findInset(looks)).toBeNull();
    }
  });

  it('goes by the face where the picture has no straight edges', () => {
    const place = PLACES[0]!;
    const round: Paint = (x, y, f) => {
      const [cx, cy, r] = [(place.x + place.width / 2) * W, (place.y + place.height / 2) * H, (place.height * H) / 2];
      return Math.hypot(x - cx, y - cy) < r ? person(8)(Math.round(x), Math.round(y), f) : null;
    };
    const face = faceIn(place);
    expect(aroundFace(face)).toMatchObject({ x: expect.closeTo(0.83, 1), width: expect.closeTo(0.1, 1) });
    expect(findInset(film([round, editor]), face)).toEqual(aroundFace(face));
  });

  it('takes nobody who sits in the film itself for a camera picture', () => {
    const room = film([(x, y, f) => person(4)(x, y, f)]);
    // The close shot and the wide one of a conversation, somebody at the side of the frame, and a large face in the corner.
    for (const [x, y, h] of [[0.594, 0.545, 0.287], [0.29, 0.52, 0.16], [0.88, 0.45, 0.14], [0.78, 0.6, 0.26]] as const) {
      const face = { x, y, w: h * 0.56, h };
      expect(findInset(room, face), `${x}, ${y}`).toBeNull();
      expect(findInset(room.slice(0, 1), face), `${x}, ${y}, one look`).toBeNull();
    }
  });

  it('finds nothing where there is nothing', () => {
    expect(findInset(film([editor]))).toBeNull();
    expect(findInset(film([game]))).toBeNull();
    expect(findInset(film([(x, y, f) => person(4)(x, y, f)]))).toBeNull();
    // A video that plays in a window in the middle is what the recording is about.
    expect(findInset(film([box({ x: 0.3, y: 0.3, width: 0.4, height: 0.4 }, person(2)), editor]))).toBeNull();
  });
});

describe('steadyFace', () => {
  const small: FaceBox = { x: 0.88, y: 0.83, w: 0.04, h: 0.09 };
  it('takes the small one that stays, not the faces on the screen', () => {
    const looks = Array.from({ length: 20 }, (_, i) => [{ x: 0.2 + i * 0.03, y: 0.4, w: 0.06, h: 0.12 }, { ...small, x: small.x + (i % 3) * 0.004 }, ...(i % 4 ? [] : [{ x: 0.5, y: 0.5, w: 0.3, h: 0.5 }])]);
    expect(steadyFace(looks)).toMatchObject({ x: expect.closeTo(small.x, 1), y: expect.closeTo(small.y, 2) });
  });
  it('finds nobody in a film of somebody, or when it was seen only once', () => {
    expect(steadyFace(Array.from({ length: 10 }, () => [{ x: 0.5, y: 0.4, w: 0.25, h: 0.45 }]))).toBeNull();
    expect(steadyFace([[small], [{ x: 0.1, y: 0.2, w: 0.05, h: 0.1 }], [{ x: 0.5, y: 0.6, w: 0.05, h: 0.1 }], [{ x: 0.3, y: 0.9, w: 0.05, h: 0.1 }]])).toBeNull();
  });
});
