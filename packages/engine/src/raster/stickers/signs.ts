/** Signs and feelings. */
import { ease } from '@cutroom/core';
import { Brush, INK, PAPER, box, circle, curve, glint, heart, line, oval, ring, rounded, set, star, stretch, svg, tone, type Part, type Point } from './brush';
import { bump, done } from './buttons';
import { chance, type Draw } from './labels';

const TURN = Math.PI * 2;
const PINK = '#ff7d8f';

const loved: Draw = ({ main }) => ({
  width: 310, height: 285, period: 1.1, reach: 14,
  draw: (b, t) => b.grown(1 + 0.08 * bump(t, 0.02, 0.24) + 0.05 * bump(t, 0.28, 0.24), [155, 150], () => {
    b.body(heart(155, 143, 284), main);
    b.shine(curve(17, 'M54 124C50 88 68 62 98 56'));
  }),
});

const hearts: Draw = ({ main, second }) => ({
  width: 300, height: 380, period: 2.5, rest: 1.1, reach: 10,
  draw(b, t) {
    for (let i = 0; i < 5; i++) {
      const p = (t / 2.5 + i / 5) % 1;
      const [x, y] = [[78, 222, 128, 240, 176][i]! + 14 * Math.sin(p * TURN + i), 330 - 280 * p];
      b.faded(Math.min(1, p * 7, (1 - p) * 4), () => b.turned(12 * Math.sin(p * TURN + i * 2), [x, y], () => b.body(heart(x, y, [128, 88, 104, 74, 82][i]! * ease('back', Math.min(1, p * 5))), i % 2 ? second : main, 5)));
    }
  },
});

const broken: Draw = ({ main }) => {
  const half = (side: 1 | -1) => svg(`M0 48C${side * 34} 22 ${side * 52} 3 ${side * 52}-18C${side * 52}-37 ${side * 38}-48 ${side * 25}-48C${side * 13}-48 ${side * 5}-41 0-31L-9-13L7 3L-6 20Z`);
  const put = (b: Brush, side: 1 | -1) => b.moved(165 + side * 8, 146, () => b.turned(side * 9, [0, 48 * 2.6], () => b.grown(2.6, [0, 0], () => b.body(half(side), main, 3.4))));
  return {
    width: 330, height: 290, reach: 16,
    draw(b) {
      put(b, -1);
      put(b, 1);
    },
  };
};

const gold: Draw = ({ main }) => ({
  width: 310, height: 300,
  draw(b) {
    b.body(star(155, 162, 5, 158, 86, 24), main);
    b.shine(curve(15, 'M58 122C76 118 94 116 110 112'));
  },
});

const sparkles: Draw = ({ main }) => ({
  width: 300, height: 300, period: 1.8, rest: 0.45,
  draw(b, t) {
    ([[124, 176, 118, 0], [240, 74, 60, 0.4], [54, 56, 40, 0.7]] as const).forEach(([x, y, reach, late]) => b.grown(0.82 + 0.18 * Math.sin((t / 1.8 + late) * TURN), [x, y], () => b.body(glint(x, y, reach), main, 6)));
  },
});

const confetti: Draw = ({ main, second }) => {
  const colors = [main, second, tone(main, -0.4), tone(second, -0.45), PAPER];
  return {
    width: 760, height: 760, period: 2.7, rest: 0.7, reach: 70,
    draw(b, time) {
      const t = time + 0.12;
      for (let i = 0; i < 72; i++) {
        const angle = (chance(i) - 0.5) * 2.1;
        const speed = 760 + 760 * chance(i + 100);
        // Paper loses its speed in the air and then sinks.
        const flown = (1 - Math.exp(-3.1 * t)) / 3.1;
        const [x, y] = [380 + Math.sin(angle) * speed * 1.05 * flown + 16 * Math.sin(t * 5 + i), 730 - Math.cos(angle) * speed * 1.75 * flown + 112 * t * t];
        const [size, color, turn] = [15 + 14 * chance(i + 200), colors[i % colors.length]!, t * (180 + 460 * chance(i + 300)) + i * 40];
        b.faded(Math.min(1, (2.75 - t) * 2.4, (x + 20) / 60, (780 - x) / 60, (y + 20) / 60, (780 - y) / 40), () => b.moved(x, y, () => b.turned(turn, [0, 0], () => {
          if (i % 7 === 3) b.body(curve(9, 'M-28 0C-20-20-8-20 0 0C8 20 20 20 28 0'), color, 0);
          else if (i % 5 === 1) b.body(circle(0, 0, size * 0.56), color, 0);
          else b.grown([1, Math.max(0.16, Math.abs(Math.cos(t * (4 + 5 * chance(i + 400)) + i)))], [0, 0], () => b.body(box(-size, -size * 0.55, size * 2, size * 1.1, 2), color, 0));
        })));
      }
    },
  };
};

const flame: Draw = ({ main, second }) => ({
  width: 250, height: 320, period: 1.8, reach: 12,
  draw(b, t) {
    const [slow, quick] = [Math.sin((t / 0.9) * TURN), Math.sin((t / 0.6) * TURN)];
    b.turned(1.6 * slow, [125, 306], () => b.grown([1 - 0.015 * quick, 1 + 0.03 * quick], [125, 306], () => {
      b.body(svg('M140 12C148 70 228 112 230 204C231 270 186 308 125 308C64 308 20 270 20 208C20 160 42 134 64 102C68 130 79 146 94 152C92 102 98 50 140 12Z'), main);
      b.grown([1 + 0.03 * slow, 1 - 0.06 * quick], [125, 298], () => b.mark(svg('M130 150C136 190 180 206 178 248C177 280 154 297 126 297C96 297 73 279 74 250C75 224 94 212 101 192C105 206 111 213 118 215C114 192 119 168 130 150Z'), second));
    }));
  },
});

const question: Draw = ({ main }) => ({
  width: 220, height: 320,
  draw: (b) => b.body([curve(52, 'M46 104C46 58 80 36 113 36C154 36 180 62 180 96C180 148 113 152 111 206'), circle(111, 279, 31)], main),
});

const exclamation: Draw = ({ main }) => ({
  width: 150, height: 320,
  draw: (b) => b.body([rounded([[20, 12], [130, 12], [106, 212], [44, 212]], 22), circle(75, 274, 34)], main),
});

/** A disc on which a sign is drawn by a pen, stroke after stroke. */
const disc = (...strokes: Point[][]): Draw => ({ main, ink }) => ({
  width: 270, height: 270, ends: 1.1, rest: 1.1,
  draw(b, t) {
    b.body(circle(135, 135, 125), main);
    strokes.forEach((points, i) => {
      const share = ease('inOut', done(t, 0.3 + i * 0.2, 0.3));
      if (share > 0) b.mark(line(34, ...stretch(points, share)), ink);
    });
  },
});

const bulb: Draw = ({ main, second }) => ({
  width: 290, height: 350, period: 1.6, reach: 10, rest: 0,
  draw(b, t) {
    const glow = 0.5 + 0.5 * Math.cos((t / 1.6) * TURN);
    for (let i = 0; i < 7; i++) {
      const [cos, sin] = [Math.cos(Math.PI + (i / 6) * Math.PI), Math.sin(Math.PI + (i / 6) * Math.PI)];
      const [from, to] = [112, 118 + 20 * glow];
      b.faded(0.25 + 0.75 * glow, () => b.body(line(13, [145 + cos * from, 148 + sin * from], [145 + cos * to, 148 + sin * to]), main, 0));
    }
    b.body([box(110, 262, 70, 52, 12), box(126, 300, 38, 34, 12)], second);
    b.crease([line(6, [118, 280], [172, 280]), line(6, [118, 299], [172, 299])], second);
    b.body([circle(145, 148, 88), rounded([[88, 190], [202, 190], [184, 264], [106, 264]], 16)], tone(main, -0.25 * glow));
    b.mark(curve(7, 'M124 256V204L110 172C122 184 134 184 145 172C156 184 168 184 180 172L166 204V256'), tone(main, 0.42));
    b.shine(curve(13, 'M82 142C84 112 102 90 128 82'));
  },
});

const bolt: Draw = ({ main }) => ({
  width: 220, height: 320,
  draw: (b) => b.body(rounded([[92, 10], [186, 10], [146, 118], [206, 118], [70, 312], [98, 178], [26, 178]], 9), main),
});

const crown: Draw = ({ main, second }) => ({
  width: 320, height: 250,
  draw(b) {
    b.body([rounded([[40, 236], [20, 84], [98, 146], [160, 42], [222, 146], [300, 84], [280, 236]], 9), circle(22, 74, 16), circle(160, 32, 19), circle(298, 74, 16)], main);
    b.mark(line(5, [46, 196], [274, 196]), tone(main, 0.25));
    [96, 160, 224].forEach((x) => b.mark(rounded([[x, 201], [x + 15, 215], [x, 229], [x - 15, 215]], 3), second));
  },
});

const gift: Draw = ({ main, second }) => ({
  width: 280, height: 310, period: 1.8, reach: 22,
  draw(b, t) {
    const up = bump(t, 0.25, 0.42) + 0.25 * bump(t, 0.67, 0.2);
    b.body(box(34, 146, 212, 154, 14), main);
    b.mark(box(121, 146, 38, 154), second);
    b.moved(0, -26 * up, () => b.turned(-7 * up, [250, 150], () => {
      b.body([svg('M140 104C94 104 54 84 66 50C76 22 126 40 140 104Z'), svg('M140 104C186 104 226 84 214 50C204 22 154 40 140 104Z')], second, 6);
      b.crease([curve(6, 'M126 90C112 74 98 66 88 64'), curve(6, 'M154 90C168 74 182 66 192 64')], second);
      b.body(box(16, 100, 248, 58, 12), tone(main, -0.1));
      b.mark(box(121, 100, 38, 58), second);
    }));
  },
});

const timer: Draw = ({ main }) => ({
  width: 270, height: 310, period: 4, rest: 0.6,
  draw(b, t) {
    const angle = (t / 4) * TURN;
    const at = (r: number, turn = angle): Point => [135 + Math.sin(turn) * r, 180 - Math.cos(turn) * r];
    b.body([box(112, 8, 46, 30, 9), box(123, 24, 24, 40, 4), line(22, [220, 80], [236, 64])], main);
    b.body(circle(135, 180, 122), main);
    b.mark(circle(135, 180, 94), PAPER);
    const swept = new Path2D();
    swept.moveTo(135, 180);
    swept.arc(135, 180, 80, -Math.PI / 2, angle - Math.PI / 2);
    swept.closePath();
    b.faded(0.28, () => b.mark(swept, main));
    b.mark(Array.from({ length: 12 }, (_, i): Part => line(i % 3 ? 5 : 9, at(80, (i / 12) * TURN), at(i % 3 ? 76 : 72, (i / 12) * TURN))), INK);
    b.mark([line(12, [135, 180], at(64)), circle(135, 180, 13)], INK);
  },
});

const bell: Draw = ({ main }) => ({
  width: 280, height: 300, period: 1.9, reach: 26,
  draw(b, t) {
    const swing = (late: number) => 15 * Math.sin((t - late) * 15) * Math.exp(-Math.max(0, t - late) * 2.1);
    b.turned(swing(0), [140, 28], () => {
      b.turned(swing(0.08) * 0.6, [140, 60], () => b.body(circle(140, 252, 27), tone(main, 0.24)));
      b.body([svg('M140 40C88 40 62 78 62 126C62 184 46 204 30 224C22 236 30 248 44 248H236C250 248 258 236 250 224C234 204 218 184 218 126C218 78 192 40 140 40Z'), circle(140, 32, 18)], main);
      b.crease(line(6, [62, 214], [218, 214]), main);
      b.shine(curve(14, 'M88 134C88 104 98 84 118 74'));
    });
  },
});

// ---------------------------------------------------------------------------------------------------------------------
// Faces

function face(b: Brush, main: string): void {
  b.body(circle(140, 140, 130), main);
  b.faded(0.5, () => b.mark([oval(56, 164, 24, 17), oval(224, 164, 24, 17)], PINK));
}
/** Now and then, for a moment. */
const blink = (t: number, at: number): number => 1 - 0.9 * Math.max(0, 1 - Math.abs(t - at) / 0.08);
const laugh = (b: Brush, top: number): void => {
  const mouth = svg(`M78 ${top}H202C204 ${top} 206 ${top + 3} 205 ${top + 8}C200 ${top + 50} 174 ${top + 74} 140 ${top + 74}C106 ${top + 74} 80 ${top + 50} 75 ${top + 8}C74 ${top + 3} 76 ${top} 78 ${top}Z`);
  b.mark(mouth, INK);
  b.inside(mouth, () => {
    b.mark(box(78, top - 4, 124, 18, 6), PAPER);
    b.mark(oval(140, top + 70, 38, 24), PINK);
  });
};

const smile: Draw = ({ main }) => ({
  width: 280, height: 280, period: 2.6,
  draw(b, t) {
    face(b, main);
    b.grown([1, blink(t, 1.7)], [140, 108], () => b.mark([oval(98, 108, 14, 23), oval(182, 108, 14, 23)], INK));
    laugh(b, 152);
  },
});

const amazed: Draw = ({ main }) => ({
  width: 280, height: 280, period: 1.8, rest: 0.45,
  draw(b, t) {
    const open = 0.5 + 0.5 * Math.sin((t / 1.8) * TURN);
    face(b, main);
    b.moved(0, -7 * open, () => b.mark([curve(10, 'M72 74C82 60 100 56 114 62'), curve(10, 'M166 62C180 56 198 60 208 74')], INK));
    b.mark([oval(98, 114, 15, 22), oval(182, 114, 15, 22)], INK);
    b.mark([circle(93, 106, 6), circle(177, 106, 6)], PAPER);
    const mouth = oval(140, 200, 29 + 3 * open, 32 + 11 * open);
    b.mark(mouth, INK);
    b.inside(mouth, () => b.mark(oval(140, 236 + 6 * open, 24, 18), PINK));
  },
});

const inLove: Draw = ({ main, second }) => ({
  width: 280, height: 280, period: 1.1,
  draw(b, t) {
    face(b, main);
    const beat = 1 + 0.14 * bump(t, 0.02, 0.24) + 0.08 * bump(t, 0.28, 0.24);
    [90, 190].forEach((x) => b.grown(beat, [x, 108], () => b.body(heart(x, 108, 84), second, 4)));
    laugh(b, 160);
  },
});

// ---------------------------------------------------------------------------------------------------------------------
// Things

const coin: Draw = ({ words, main, ink, font }) => {
  const text = set(words, { font, size: 138, least: 20, width: 130, height: 112 });
  return {
    width: 260, height: 260, period: 2.4, reach: 14,
    draw(b, t) {
      const [flat, side] = [Math.cos((t / 2.4) * TURN), Math.sin((t / 2.4) * TURN)];
      const wide = Math.max(0.05, Math.abs(flat));
      const rim = Math.sign(side * flat || 1) * 13 * Math.abs(side);
      b.body([oval(130 + rim, 130, 118 * wide, 118), box(130 + Math.min(0, rim), 12, Math.abs(rim), 236)], tone(main, 0.34), 0);
      // Not squeezed as a whole, or its edge would be as well.
      b.body(oval(130, 130, 118 * wide, 118), main);
      b.grown([wide, 1], [130, 130], () => {
        b.mark(ring(130, 130, 94, 7), tone(main, 0.2));
        b.words(text, 130, 130, ink);
      });
    },
  };
};

const sun: Draw = ({ main, second }) => ({
  width: 320, height: 320, period: 2,
  draw(b, t) {
    // A twelfth of a turn looks the same as none.
    b.turned((t / 2) * 30, [160, 160], () => b.body(Array.from({ length: 12 }, (_, i): Part => {
      const [cos, sin] = [Math.cos((i / 12) * TURN), Math.sin((i / 12) * TURN)];
      return line(24, [160 + cos * 114, 160 + sin * 114], [160 + cos * 138, 160 + sin * 138]);
    }), second, 5));
    b.body(circle(160, 160, 82), main);
    b.shine(curve(13, 'M100 156C102 130 120 110 144 104'));
  },
});

const drop: Draw = ({ main }) => ({
  width: 220, height: 300,
  draw(b) {
    b.body(svg('M110 12C132 76 204 130 204 198C204 252 162 290 110 290C58 290 16 252 16 198C16 130 88 76 110 12Z'), main);
    b.shine(curve(16, 'M48 204C48 236 68 254 92 260'));
  },
});

const leaf: Draw = ({ main }) => ({
  width: 280, height: 280,
  draw(b) {
    b.body(curve(15, 'M20 262C38 238 58 218 78 200'), tone(main, 0.24), 0);
    b.body(svg('M256 24C124 16 36 80 36 168C36 216 68 246 116 246C206 246 268 160 256 24Z'), main);
    b.crease([curve(8, 'M60 220C108 170 152 124 206 74'), curve(6, 'M104 176C100 154 102 134 110 118'), curve(6, 'M146 134C144 114 148 98 156 84'), curve(6, 'M114 168C138 172 160 168 180 158'), curve(6, 'M156 126C176 130 194 126 210 116')], main);
  },
});

const snowflake: Draw = ({ main }) => {
  const arm = (i: number): Part[] => {
    const turn = (i / 6) * TURN - Math.PI / 2;
    const at = (r: number, away = 0): Point => [145 + Math.cos(turn + away) * r, 145 + Math.sin(turn + away) * r];
    return [line(19, at(0), at(126)), line(15, at(94, 0.42), at(66), at(94, -0.42)), line(13, at(122, 0.2), at(100), at(122, -0.2))];
  };
  const arms = Array.from({ length: 6 }, (_, i) => arm(i)).flat();
  return { width: 290, height: 290, draw: (b) => b.body(arms, main, 5) };
};

export const SIGNS: Record<string, Draw> = {
  heart: loved, hearts, 'broken-heart': broken, star: gold, sparkles, confetti, flame, question, exclamation, check: disc([[78, 142], [118, 182], [196, 96]]), nope: disc([[90, 90], [180, 180]], [[180, 90], [90, 180]]),
  bulb, bolt, crown, gift, timer, bell, smile, amazed, 'in-love': inLove, coin, sun, drop, leaf, snowflake,
};
