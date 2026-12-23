/** Stickers with words of one's own. Sizes are the sticker's own units, which packages/core/src/cards/stickers.ts gives. */
import { WIDEST, inkOn, type Sticker } from '@cutroom/core';
import { Brush, INK, PAPER, box, circle, curve, dashed, line, ring, rounded, set, spikes, star, svg, tone, type Part, type Point } from './brush';

/** What is on a sticker. */
export interface Setting {
  sticker: Sticker;
  words: string;
  small: string;
  main: string;
  second: string;
  ink: string;
  font: string;
}

/** A sticker with its words set. `t` is in seconds since it began, within its period. */
export interface Drawing {
  width: number;
  height: number;
  /** Seconds after which its own movement starts over. */
  period?: number;
  /** Seconds after which it has come to rest. */
  ends?: number;
  /** The moment that shows it best, for one that is told to hold still. */
  rest?: number;
  /** How far it draws outside its box. */
  reach?: number;
  draw(b: Brush, t: number): void;
}
export type Draw = (s: Setting) => Drawing;

/** Two lines around a point: a small one above, and the words as large as they can be. */
function stack({ words, small, font, ink }: Setting, [x, y]: Point, room: { width: number; height: number; size: number; lines?: number; small?: number }): (b: Brush) => void {
  const { width, height, size, lines = 2 } = room;
  const little = small ? set(small, { font, size: room.small ?? size * 0.3, width: width * 0.86, weight: 700 }) : null;
  const gap = little ? little.height * 0.62 : 0;
  const big = set(words, { font, size, least: 14, width, height: height - (little?.height ?? 0) - gap, lines, lineHeight: 0.98 });
  const top = y - ((little?.height ?? 0) + gap + big.height) / 2;
  return (b) => {
    if (little) b.words(little, x, top + little.height / 2, ink);
    b.words(big, x, top + (little?.height ?? 0) + gap + big.height / 2, ink);
  };
}

/** The words of a sticker that grows around them, and how wide and tall that makes it. */
export function hugged({ sticker: { hug, height }, words, font }: Setting, more = 0): { text: ReturnType<typeof set>; width: number; height: number } {
  const { size, pad, least } = hug!;
  const text = set(words, { font, size, least: size * 0.6, width: WIDEST - pad, lines: 1 });
  return { text, width: Math.max(least, text.width + pad + more), height: height + Math.max(0, text.height - text.layout.capital) };
}

/** The same numbers every time, between 0 and 1. */
export const chance = (n: number): number => Math.abs(Math.sin(n * 127.1 + 11.7) * 43758.5453) % 1;

const seal: Draw = (s) => {
  const write = stack(s, [170, 170], { width: 214, height: 150, size: 112 });
  return {
    width: 340, height: 340,
    draw(b) {
      b.body(star(170, 170, 20, 164, 142, 7), s.main);
      b.faded(0.9, () => b.mark(ring(170, 170, 124, 4), s.ink));
      write(b);
    },
  };
};

const scallop: Draw = (s) => {
  const write = stack(s, [160, 160], { width: 206, height: 146, size: 108 });
  const edge = spikes(160, 160, 96, (i) => 146 + 9 * Math.cos((i / 96) * Math.PI * 2 * 12));
  return {
    width: 320, height: 320,
    draw(b) {
      b.body(rounded(edge, 6), s.main);
      b.faded(0.55, () => b.mark({ ...ring(160, 160, 120, 4), dash: [2, 13] }, s.ink));
      write(b);
    },
  };
};

const orbit: Draw = ({ words, main, ink, font }) => ({
  width: 340, height: 340,
  draw(b) {
    b.body(circle(170, 170, 162), main);
    b.ring(words, font, [170, 170], 110, 46, ink);
    b.mark(star(170, 170, 5, 62, 30, 7), ink);
  },
});

const blast: Draw = ({ words, main, second, ink, font }) => {
  const burst = (grow: number, seed: number) => rounded(spikes(215, 175, 30, (i) => grow * (i % 2 ? 124 : 166 + 34 * chance(i + seed)), 0.05, 0.8), 3);
  const text = set(words, { font, size: 108, least: 20, width: 218, height: 124, lines: 2, weight: 900, lineHeight: 0.96 });
  return {
    width: 430, height: 350,
    draw(b) {
      b.body(burst(1.04, 7), second);
      b.body(burst(0.88, 3), main);
      b.words(text, 220, 181, second);
      b.words(text, 215, 175, ink);
    },
  };
};

const priceTag: Draw = (s) => {
  const write = stack(s, [226, 116], { width: 216, height: 150, size: 96, small: 32 });
  return {
    width: 370, height: 230,
    draw(b) {
      b.body(rounded([[112, 14], [358, 14], [358, 216], [112, 216], [22, 115]], 22), s.main);
      b.mark(ring(94, 115, 20, 6), tone(s.main, 0.3));
      b.erase([circle(94, 115, 17)]);
      b.body(curve(6, 'M94 115C78 84 62 96 52 70C44 48 30 38 10 34'), INK, 0);
      write(b);
    },
  };
};

const fall: Draw = (s) => {
  const write = stack(s, [145, 100], { width: 172, height: 120, size: 78 });
  return {
    width: 290, height: 330,
    draw(b) {
      b.body(rounded([[46, 12], [244, 12], [244, 164], [284, 164], [145, 320], [6, 164], [46, 164]], 16), s.main);
      write(b);
    },
  };
};

const ribbon: Draw = (s) => {
  const { text, width: w, height } = hugged(s);
  const [top, foot] = [10, height - 38];
  const tail = (x: number, way: 1 | -1) => rounded([[x, top + 28], [x + way * 88, top + 28], [x + way * 88, height - 10], [x, height - 10], [x + way * 30, (top + 28 + height - 10) / 2]], 4);
  return {
    width: w, height,
    draw(b) {
      const back = tone(s.main, 0.2);
      b.body([tail(4, 1)], back, 0);
      b.body([tail(w - 4, -1)], back, 0);
      b.mark([rounded([[50, foot - 2], [92, foot - 2], [92, height - 10]], 1), rounded([[w - 50, foot - 2], [w - 92, foot - 2], [w - 92, height - 10]], 1)], tone(s.main, 0.55));
      b.body(box(48, top, w - 96, foot - top, 7), s.main);
      b.faded(0.45, () => b.mark([top + 10, foot - 10].map((y) => dashed(3, [1, 9], [62, y], [w - 62, y])), s.ink));
      b.words(text, w / 2, (top + foot) / 2, s.ink);
    },
  };
};

const coupon: Draw = (s) => {
  const write = stack(s, [164, 95], { width: 252, height: 128, size: 82, lines: 1, small: 32 });
  return {
    width: 450, height: 190,
    draw(b) {
      b.body(svg('M34 10H292A24 24 0 0 0 340 10H416A24 24 0 0 1 440 34V156A24 24 0 0 1 416 180H340A24 24 0 0 0 292 180H34A24 24 0 0 1 10 156V34A24 24 0 0 1 34 10Z'), s.main);
      b.faded(0.7, () => b.mark(dashed(5, [1, 13], [316, 50], [316, 146]), s.ink));
      b.mark([ring(362, 74, 13, 9), ring(396, 118, 13, 9), line(9, [401, 66], [357, 126])], s.ink);
      write(b);
    },
  };
};

const stamp: Draw = (s) => {
  const { text, width: w, height: h } = hugged(s);
  const worn = Array.from({ length: Math.round(w / 3.4) }, (_, i): Part => {
    const [x, y, size] = [chance(i) * w, chance(i + 300) * h, chance(i + 600)];
    return size > 0.82 ? line(1.5 + size * 2, [x, y], [x + 26 * chance(i + 900), y + 7]) : circle(x, y, 0.8 + size * 3.2);
  });
  return {
    width: w, height: h,
    draw(b) {
      b.behind(box(6, 6, w - 12, h - 12, 24));
      b.mark([{ line: box(12, 12, w - 24, h - 24, 20), width: 11 }, { line: box(27, 27, w - 54, h - 54, 9), width: 4 }], s.main);
      b.words(text, w / 2, h / 2, s.main);
      b.erase(worn);
    },
  };
};

const tape: Draw = (s) => {
  const { text, width: w, height: h } = hugged(s);
  const teeth = Math.round(h / 13);
  const torn = (x: number, way: 1 | -1): Point[] => Array.from({ length: teeth * 2 + 1 }, (_, i): Point => [x + way * (i % 2 ? 9 : 0) + way * 3 * chance(i + x), 6 + ((h - 12) * i) / (teeth * 2)]);
  return {
    width: w, height: h,
    draw(b) {
      const strip = rounded([...torn(4, 1).reverse(), ...torn(w - 4, -1)], 0.5);
      b.faded(0.95, () => b.body(strip, s.main, 0));
      b.inside(strip, () => b.faded(0.16, () => b.mark([box(0, 6, w, 12), box(0, h - 18, w, 12)], PAPER)));
      b.words(text, w / 2, h / 2, s.ink);
    },
  };
};

const note: Draw = ({ words, main, second, ink, font }) => {
  const text = set(words, { font, size: 66, least: 18, width: 232, height: 200, lines: 4, weight: 700, lineHeight: 1.14 });
  return {
    width: 310, height: 320,
    draw(b) {
      b.body(rounded([[12, 24], [298, 24], [298, 240], [228, 310], [12, 310]], 5), main, 0);
      b.mark(rounded([[298, 240], [228, 310], [236, 246]], 6), tone(main, 0.18));
      b.words(text, 152, 164, ink);
      b.turned(-4, [155, 26], () => b.faded(0.72, () => b.body(box(100, 6, 110, 42, 3), second, 0)));
    },
  };
};

const bubble: Draw = (s) => {
  const { size, pad, least, most } = s.sticker.hug!;
  const text = set(s.words, { font: s.font, size, least: size * 0.55, width: most! - pad, lines: 3, lineHeight: 1.14 });
  const [w, h] = [Math.max(least, text.width + pad), text.height + 96];
  return {
    width: w, height: h + 52,
    draw(b) {
      b.body([box(8, 8, w - 16, h - 8, 52), svg(`M52 ${h - 40}C54 ${h + 10} 44 ${h + 30} 26 ${h + 44}C64 ${h + 42} 98 ${h + 26} 116 ${h - 10}Z`)], s.main);
      b.words(s.words ? text : set(' ', { font: s.font, size }), w / 2, h / 2 + 4, s.ink);
    },
  };
};

const shout: Draw = ({ words, main, ink, font }) => {
  const text = set(words, { font, size: 92, least: 20, width: 250, height: 128, lines: 2, weight: 900, lineHeight: 1 });
  const edge = rounded(spikes(215, 154, 38, (i) => (i % 2 ? 158 : 192 + 16 * chance(i + 2)), 0.03, 0.72), 3);
  return {
    width: 430, height: 340,
    draw(b) {
      b.body([edge, rounded([[122, 232], [62, 330], [196, 262]], 3)], main);
      b.words(text, 215, 154, ink);
    },
  };
};

const thought: Draw = ({ words, main, ink, font }) => {
  const text = set(words, { font, size: 78, least: 20, width: 236, height: 128, lines: 2, lineHeight: 1.05 });
  const puffs = Array.from({ length: 9 }, (_, i) => {
    const angle = (i / 9) * Math.PI * 2 + 0.3;
    return circle(204 + Math.cos(angle) * 112, 134 + Math.sin(angle) * 62, 60 + 9 * chance(i + 5));
  });
  return {
    width: 390, height: 330,
    draw(b) {
      b.body([...puffs, box(110, 80, 190, 110, 40)], main);
      b.body(circle(92, 264, 23), main);
      b.body(circle(48, 306, 14), main);
      b.words(text, 204, 134, ink);
    },
  };
};

const calendar: Draw = ({ words, small, main, ink, font }) => {
  const day = set(words, { font, size: 142, least: 20, width: 216, height: 128, lines: 2 });
  const month = set(small, { font, size: 40, width: 200, weight: 700 });
  return {
    width: 280, height: 300,
    draw(b) {
      const page = box(12, 30, 256, 258, 26);
      b.body(page, PAPER);
      b.inside(page, () => b.mark(box(0, 20, 280, 100), main));
      b.words(month, 140, 82, inkOn(main));
      b.words(day, 140, 202, ink);
      for (const x of [84, 196]) b.body(line(17, [x, 18], [x, 48]), ink, 0);
    },
  };
};

const medal: Draw = ({ words, main, second, ink, font }) => {
  const text = set(words, { font, size: 96, least: 18, width: 124, height: 88, lines: 1 });
  const tail = (way: 1 | -1): Path2D => rounded([[130 + way * 14, 170], [130 + way * 84, 170], [130 + way * 104, 330], [130 + way * 66, 308], [130 + way * 34, 342]], 4);
  return {
    width: 260, height: 350,
    draw(b) {
      b.body(tail(-1), second);
      b.body(tail(1), second);
      b.body(rounded(spikes(130, 128, 90, (i) => 112 + 7 * Math.cos((i / 90) * Math.PI * 2 * 15)), 4), main);
      b.mark(circle(130, 128, 84), tone(main, -0.42));
      b.mark(ring(130, 128, 84, 5), tone(main, 0.22));
      b.words(text, 130, 128, ink);
    },
  };
};

const light: Draw = (s) => {
  const { text, width: w, height: h } = hugged(s);
  return {
    width: w, height: h, period: 1.5,
    draw(b, t) {
      b.body(box(4, 4, w - 8, h - 8, h / 2), s.main);
      const [x, y, on] = [h / 2 + 6, h / 2, 0.5 + 0.5 * Math.cos((t / 1.5) * Math.PI * 2)];
      b.faded(0.34 * on, () => b.mark(circle(x, y, 17 + 13 * on), s.second));
      b.faded(0.45 + 0.55 * on, () => b.mark(circle(x, y, 15), s.second));
      b.words(text, (x + 30 + w - 34) / 2, y, s.ink);
    },
  };
};

export const LABELS: Record<string, Draw> = { seal, scallop, orbit, blast, 'price-tag': priceTag, fall, ribbon, coupon, stamp, tape, note, bubble, shout, thought, calendar, medal, light };
