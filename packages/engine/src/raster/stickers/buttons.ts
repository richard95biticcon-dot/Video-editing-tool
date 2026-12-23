/** Buttons that are pressed, and what presses them. None of them is the button of an app. */
import { ease } from '@cutroom/core';
import { Brush, INK, PAPER, box, circle, curve, heart, line, ring, set, stretch, svg, type Part, type Point } from './brush';
import { hugged, type Draw } from './labels';
import { finger } from './hands';

/** How far something is that starts at `from` and takes `seconds`: 0 to 1. */
export const done = (t: number, from: number, seconds: number): number => Math.min(1, Math.max(0, (t - from) / seconds));
/** Up and down again once, between two moments. */
export const bump = (t: number, from: number, seconds: number): number => Math.sin(Math.PI * done(t, from, seconds));

const POINTER = 'M0 0V38.5L9.2 30.4L15 44L21.6 41.2L15.9 28L28 27.4Z';
/** The arrow of a computer. Its tip is at the point. */
export function pointer(b: Brush, [x, y]: Point, size: number, color: string, own = false): void {
  b.moved(x, y, () => b.grown(size / 44, [0, 0], () => {
    if (own) b.body({ line: svg(POINTER), width: 3 }, color, 0);
    else b.mark({ line: svg(POINTER), width: 9 }, PAPER);
    if (own) b.body(svg(POINTER), color, 3);
    else b.mark([svg(POINTER), { line: svg(POINTER), width: 2 }], color);
  }));
}

/** One press of a button: the pointer comes, presses at `PRESS` and goes. After `AGAIN` it starts over. */
const [PRESS, AGAIN] = [1.05, 3.6];

/** Draws the sign of a button around 0, 0, about 52 units large. `on` is 0 before it was pressed and 1 after. */
type Icon = (b: Brush, color: string, on: number, t: number) => void;
const stroke = (b: Brush, color: string, ...parts: Part[]) => b.mark(parts, color);

const ICONS: Record<string, Icon> = {
  follow(b, color, on) {
    if (on < 0.5) b.turned(90 * on, [0, 0], () => stroke(b, color, line(9, [-20, 0], [20, 0]), line(9, [0, -20], [0, 20])));
    else stroke(b, color, line(9, ...stretch([[-20, 2], [-6, 16], [21, -14]], (on - 0.5) * 2)));
  },
  like(b, color, on) {
    stroke(b, color, { line: heart(0, 2, 50), width: 7 });
    if (on > 0) b.grown(ease('back', on), [0, 2], () => b.mark(heart(0, 2, 50), color));
  },
  subscribe(b, color, on, t) {
    const swing = on > 0 ? 20 * Math.sin((t - PRESS) * 22) * Math.exp(-(t - PRESS) * 2.4) : 0;
    b.turned(swing, [0, -24], () => stroke(b, color, svg('M0-25C-14-25-18-13-18-3C-18 8-22 12-25 16H25C22 12 18 8 18-3C18-13 14-25 0-25Z'), curve(6, 'M0-25C-14-25-18-13-18-3C-18 8-22 12-25 16H25C22 12 18 8 18-3C18-13 14-25 0-25Z'), circle(0, 23, 6)));
  },
  comment(b, color, on) {
    stroke(b, color, { line: svg('M-16-22H16A10 10 0 0 1 26-12V6A10 10 0 0 1 16 16H0L-14 27V16H-16A10 10 0 0 1-26 6V-12A10 10 0 0 1-16-22Z'), width: 7 });
    [-12, 0, 12].forEach((x, i) => b.grown(on > 0 ? 1 : 0.55 + 0.2 * i, [x, -3], () => b.mark(circle(x, -3, 4.6), color)));
  },
  share(b, color, on) {
    b.moved(5 * Math.sin(on * Math.PI), 0, () => stroke(b, color, curve(8, 'M-25 21C-22-2-8-12 16-12'), line(8, [2, -27], [19, -12], [2, 3])));
  },
  save(b, color, on) {
    stroke(b, color, { line: svg('M-17-25H17V25L0 11L-17 25Z'), width: 7 });
    if (on > 0) b.inside(box(-30, 32 - 64 * on, 60, 64), () => b.mark(svg('M-17-25H17V25L0 11L-17 25Z'), color));
  },
  shop(b, color, on) {
    b.moved(0, -6 * Math.sin(on * Math.PI), () => stroke(b, color, { line: svg('M-23-10H23L20 25H-20Z'), width: 7 }, curve(7, 'M-11-4V-14A11 11 0 0 1 11-14V-4')));
  },
  link(b, color) {
    b.turned(-45, [0, 0], () => stroke(b, color, curve(8, 'M-3-10H-17A10 10 0 0 0-17 10H-7M3 10H17A10 10 0 0 0 17-10H7M-10 0H10')));
  },
};

const button = (id: string): Draw => (s) => {
  const { text, width: w, height: h } = hugged(s);
  const icon = ICONS[id]!;
  return {
    width: w, height: h, period: AGAIN, reach: 96,
    draw(b, t) {
      const pressed = bump(t, PRESS - 0.06, 0.24);
      const on = Math.min(done(t, PRESS, 0.34), 1 - done(t, AGAIN - 0.2, 0.2));
      const target: Point = [w - 46, h * 0.68];
      const wave = done(t, PRESS, 0.5);
      b.grown(1 - 0.06 * pressed, [w / 2, h / 2], () => {
        const face = box(4, 4, w - 8, h - 8, 34);
        b.body(face, s.main);
        if (wave > 0 && wave < 1) b.faded(0.7 * (1 - wave), () => b.inside(face, () => b.mark(circle(...target, 16 + 110 * ease('out', wave)), PAPER)));
        b.moved(66, h / 2, () => icon(b, s.ink, on, t));
        b.words(text, (108 + w - 44) / 2, h / 2, s.ink);
      });
      const near = ease('out', done(t, 0.25, 0.7)) - ease('in', done(t, PRESS + 0.75, 0.5));
      b.faded(near * 3, () => pointer(b, [target[0] + 84 * (1 - near), target[1] + 74 * (1 - near)], 58 * (1 - 0.14 * pressed), INK));
    },
  };
};

const swipeUp: Draw = ({ words, main, ink, font }) => {
  const text = set(words, { font, size: 58, least: 24, width: 250 });
  return {
    width: 270, height: 320, period: 1.2, reach: 16, rest: 0.3,
    draw(b, t) {
      [0, 1, 2].forEach((i) => {
        const wave = 0.5 + 0.5 * Math.cos(Math.PI * 2 * (t / 1.2 - (2 - i) * 0.2));
        b.faded(0.35 + 0.65 * wave, () => b.moved(0, -8 * wave, () => b.body(line(32, [76, 80 + i * 60], [135, 34 + i * 60], [194, 80 + i * 60]), main, 7)));
      });
      if (words) b.label(text, 135, 284, ink);
    },
  };
};

const tap: Draw = ({ main, second }) => ({
  width: 250, height: 330, period: 1.5, rest: 0.42, reach: 14,
  draw(b, t) {
    const down = bump(t, 0.05, 0.5);
    for (const from of [0.28, 0.52]) {
      const wave = done(t, from, 0.8);
      if (wave > 0 && wave < 1) b.faded((1 - wave) * 1.4, () => b.body(ring(106, 84, 20 + 58 * ease('out', wave), 11 - 6 * wave), second, 0));
    }
    b.moved(12 * (1 - down), 22 * (1 - down), () => b.moved(106, 74, () => b.turned(-90, [0, 0], () => b.grown(0.72, [0, 0], () => b.moved(-338, -96, () => finger(b, main, second))))));
  },
});

const cursor: Draw = ({ main, second }) => ({
  width: 230, height: 250, period: 1.6, rest: 0.55, reach: 14,
  draw(b, t) {
    const press = bump(t, 0.35, 0.3);
    const rays = done(t, 0.5, 0.4);
    if (rays > 0 && rays < 1) for (const angle of [-165, -128, -90, -52]) {
      const [cos, sin] = [Math.cos((angle * Math.PI) / 180), Math.sin((angle * Math.PI) / 180)];
      const [from, to] = [26 + 26 * ease('out', rays), 26 + 48 * ease('out', Math.min(1, rays * 1.4))];
      b.faded((1 - rays) * 2, () => b.body(line(12, [76 + cos * from, 74 + sin * from], [76 + cos * to, 74 + sin * to]), second, 0));
    }
    pointer(b, [76, 74], 168 * (1 - 0.13 * press), main, true);
  },
});

const play: Draw = ({ main, ink }) => ({
  width: 260, height: 260,
  draw(b) {
    b.body(circle(130, 130, 120), main);
    b.mark([svg('M104 80L186 130L104 180Z'), { line: svg('M104 80L186 130L104 180Z'), width: 18 }], ink);
  },
});

export const BUTTONS: Record<string, Draw> = { ...Object.fromEntries(Object.keys(ICONS).map((id) => [`${id}-button`, button(id)])), 'swipe-up': swipeUp, tap, cursor, play };
