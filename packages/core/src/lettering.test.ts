import { describe, expect, it } from 'vitest';
import { captionsIn, letteringIn, type Lettering } from './lettering';

/** Letters as grids of five by seven, so that the test needs no font. */
const LETTERS: Record<string, string> = {
  A: '01110 10001 10001 11111 10001 10001 10001', E: '11111 10000 10000 11110 10000 10000 11111', H: '10001 10001 10001 11111 10001 10001 10001', L: '10000 10000 10000 10000 10000 10000 11111',
  N: '10001 11001 10101 10101 10011 10001 10001', O: '01110 10001 10001 10001 10001 10001 01110', S: '01111 10000 10000 01110 00001 00001 11110', T: '11111 00100 00100 00100 00100 00100 00100', I: '1 1 1 1 1 1 1',
};
type Colour = readonly [number, number, number];
const [WHITE, BLACK, NIGHT, PAPER] = [[255, 255, 255], [8, 8, 8], [30, 40, 70], [226, 220, 205]] as const satisfies Colour[];

/** A small picture to draw on. A point of a letter is `size` pixels wide. */
class Paper {
  readonly data: Uint8ClampedArray;
  constructor(readonly width = 270, readonly height = 480, fill: (x: number, y: number) => Colour = () => NIGHT) {
    this.data = new Uint8ClampedArray(width * height * 4).fill(255);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) this.dot(x, y, fill(x, y));
  }
  dot(x: number, y: number, colour: Colour): void {
    if (x >= 0 && x < this.width && y >= 0 && y < this.height) this.data.set(colour, (y * this.width + x) * 4);
  }
  box(left: number, top: number, width: number, height: number, colour: Colour): this {
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) this.dot(left + x, top + y, colour);
    return this;
  }
  /** Lines around a centre, one below the other. */
  text(lines: string, x: number, y: number, size: number, colour: Colour = WHITE): this {
    const rows = lines.split('\n');
    rows.forEach((row, r) => {
      const wide = [...row].map((c) => (c === ' ' ? 3 : LETTERS[c]!.split(' ')[0]!.length + 1));
      let left = Math.round(x - ((wide.reduce((a, b) => a + b, 0) - 1) * size) / 2);
      const top = Math.round(y - (7 * size + (rows.length - 1) * 11 * size) / 2 + r * 11 * size);
      [...row].forEach((c, i) => {
        if (c !== ' ') LETTERS[c]!.split(' ').forEach((bits, v) => [...bits].forEach((bit, h) => bit === '1' && this.box(left + h * size, top + v * size, size, size, colour)));
        left += wide[i]! * size;
      });
    });
    return this;
  }
}

describe('finding letters on a picture', () => {
  it('says how large they are, where they stand and how many words there are', () => {
    const [found, ...more] = letteringIn(new Paper().text('THIS LESSON\nIS SHINE', 135, 380, 2));
    expect(more).toEqual([]);
    expect(found).toMatchObject({ letter: 14, lines: 2, words: 4 });
    expect(found!.x).toBeCloseTo(135, -0.5);
    expect(found!.y).toBeCloseTo(380, -0.5);
  });

  it('finds dark letters on a light box as well', () => {
    const [found] = letteringIn(new Paper(270, 480, () => PAPER).box(40, 180, 190, 40, WHITE).text('NOTHING ELSE'.replace('G', 'S'), 135, 200, 2, BLACK));
    expect(found).toMatchObject({ letter: 14, lines: 1, words: 2 });
    expect(found!.light).toBeLessThan(40);
  });

  it('takes neither a fence nor a wall nor a soft sky for letters', () => {
    const fence = new Paper(270, 480, (x, y) => (y > 200 && y < 230 && x % 16 < 6 ? WHITE : NIGHT));
    const wall = new Paper(270, 480, (x, y) => (y % 24 < 2 || (x + (Math.floor(y / 24) % 2) * 24) % 48 < 2 ? PAPER : [150, 70, 50]));
    const sky = new Paper(270, 480, (x, y) => [0, 1, 2].map((c) => 128 + 60 * Math.sin(x / 23 + c) * Math.cos(y / 31)) as unknown as Colour);
    for (const picture of [fence, wall, sky]) expect(letteringIn(picture)).toEqual([]);
  });
});

const TEXTS = ['THIS IS', 'THE LESSON', 'NO ONE TELLS', 'AT ALL', 'LISTEN', 'IT IS SO', 'NOT THAT', 'HOT TEA'];
const SIZE = { width: 270, height: 480 };
/** What is found in some frames, each drawn by itself. */
const film = (draw: (paper: Paper, i: number) => void, frames = 12): Lettering[][] => Array.from({ length: frames }, (_, i) => {
  const paper = new Paper();
  draw(paper, i);
  return letteringIn(paper);
});

describe('captions of a film', () => {
  it('are letters of one size in one place with other words every time', () => {
    const look = captionsIn(film((p, i) => i % 4 !== 3 && p.text(TEXTS[i % 8]!, 135, 360, 3)), SIZE)!;
    expect(look.letter).toBeCloseTo(21 / 270, 2);
    expect(look.y).toBeCloseTo(0.25, 2);
    expect(look).toMatchObject({ lines: 1, seen: 0.75 });
    expect(look.words).toBeGreaterThanOrEqual(2);
  });

  it('are found beside a name that never changes', () => {
    const look = captionsIn(film((p, i) => p.text('LENA STEIN', 135, 110, 2).text(TEXTS[i % 8]!, 135, 300, 3)), SIZE)!;
    expect(look.letter).toBeCloseTo(21 / 270, 2);
    expect(look.y).toBeCloseTo(0.125, 2);
  });

  it('are not a title that stays, not what stands on shelves, and not a few words now and then', () => {
    expect(captionsIn(film((p) => p.text('THE LAST ONE', 135, 240, 3)), SIZE)).toBeNull();
    expect(captionsIn(film((p, i) => p.text(TEXTS[i % 8]!, 90 + 11 * i, 60 + 34 * i, 2 + (i % 3))), SIZE)).toBeNull();
    expect(captionsIn(film((p, i) => i % 5 === 0 && p.text(TEXTS[i % 8]!, 135, 360, 3)), SIZE)).toBeNull();
    expect(captionsIn([], SIZE)).toBeNull();
  });
});
