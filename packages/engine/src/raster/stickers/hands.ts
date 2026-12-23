/** Hands, arrows and eyes: what points at something. */
import { ease } from '@cutroom/core';
import { Brush, PAPER, box, circle, curve, line, oval, rounded, smooth, svg } from './brush';
import type { Draw } from './labels';

/** A hand that points to the right, 350 by 240. The tip of its finger is at 338, 96. */
export function finger(b: Brush, main: string, second: string): void {
  b.body(box(6, 66, 62, 148, 14), second);
  b.body([
    smooth([[58, 86], [112, 68], [172, 66], [210, 84], [222, 132], [214, 186], [176, 214], [116, 218], [58, 196]]),
    line(56, [170, 96], [310, 96]), curve(46, 'M96 122C116 88 142 58 186 42'), line(38, [180, 140], [232, 140]), line(38, [176, 174], [228, 174]), line(34, [170, 204], [208, 204]),
  ], main);
  b.crease([line(6, [204, 124], [250, 124]), line(6, [196, 157], [246, 157]), line(6, [190, 191], [238, 191]), curve(6, 'M150 112C162 104 174 92 186 72')], main);
  b.shine(line(9, [262, 82], [300, 82]));
}

const poke = (t: number): number => 0.5 - 0.5 * Math.cos((t / 0.9) * Math.PI * 2);

const hand: Draw = ({ main, second }) => ({
  width: 350, height: 240, period: 0.9, reach: 20,
  draw: (b, t) => b.moved(-18 * poke(t), 0, () => finger(b, main, second)),
});

const handDown: Draw = ({ main, second }) => ({
  width: 240, height: 350, period: 0.9, reach: 20,
  draw: (b, t) => b.moved(0, -18 * poke(t), () => b.turned(90, [120, 120], () => finger(b, main, second))),
});

function thumb(b: Brush, main: string, second: string): void {
  b.body(box(8, 134, 62, 152, 14), second);
  b.body([
    box(60, 142, 112, 138, 26), curve(56, 'M110 176C116 138 146 112 142 50'),
    line(40, [130, 154], [226, 154]), line(40, [130, 191], [238, 191]), line(38, [130, 227], [230, 227]), line(34, [130, 260], [212, 260]),
  ], main);
  b.crease([line(6, [186, 173], [246, 173]), line(6, [186, 210], [250, 210]), line(6, [186, 244], [240, 244]), curve(6, 'M168 128C164 138 158 146 150 152')], main);
  b.shine(curve(10, 'M126 92C130 78 131 64 130 50'));
}

const thumbUp: Draw = ({ main, second }) => ({ width: 280, height: 300, draw: (b) => thumb(b, main, second) });
const thumbDown: Draw = ({ main, second }) => ({ width: 280, height: 300, draw: (b) => b.grown([1, -1], [140, 150], () => thumb(b, main, second)) });

const arrow: Draw = ({ main }) => ({
  width: 320, height: 240, period: 0.9, reach: 16,
  draw: (b, t) => b.moved(-20 * poke(t), 0, () => b.body(rounded([[14, 74], [168, 74], [168, 12], [312, 120], [168, 228], [168, 166], [14, 166]], 17), main)),
});

/** Where they look at which moment, and when they blink. */
const LOOKS = [[0, 1], [0.95, -1], [1.9, 0.2], [2.7, 1]] as const;
const eyes: Draw = ({ main }) => ({
  width: 290, height: 190, period: 3.2,
  draw(b, t) {
    const i = Math.max(0, LOOKS.findLastIndex(([from]) => t >= from));
    const [from, to] = [LOOKS[(i + LOOKS.length - 1) % LOOKS.length]![1], LOOKS[i]![1]];
    const side = from + (to - from) * ease('inOut', Math.min(1, (t - LOOKS[i]![0]) / 0.18));
    const open = 1 - 0.92 * Math.max(0, 1 - Math.abs(t - 2.2) / 0.09);
    for (const x of [80, 210]) b.grown([1, open], [x, 96], () => {
      const ball = oval(x, 96, 60, 82);
      b.body(ball, PAPER);
      b.inside(ball, () => {
        b.mark(circle(x + 24 * side, 100, 33), main);
        b.mark(circle(x + 24 * side - 11, 87, 10), PAPER);
      });
    });
  },
});

const pin: Draw = ({ main }) => ({
  width: 210, height: 290, period: 1.1, reach: 26,
  draw(b, t) {
    const up = Math.abs(Math.sin((t / 1.1) * Math.PI));
    b.moved(0, -22 * up, () => {
      b.body(svg('M105 280C62 214 16 166 16 104A89 89 0 1 1 194 104C194 166 148 214 105 280Z'), main);
      b.mark(circle(105, 104, 38), PAPER);
      b.shine(curve(12, 'M42 104C42 74 62 50 88 44'));
    });
  },
});

export const HANDS: Record<string, Draw> = { hand, 'hand-down': handDown, 'arrow-sign': arrow, eyes, pin, 'thumb-up': thumbUp, 'thumb-down': thumbDown };
