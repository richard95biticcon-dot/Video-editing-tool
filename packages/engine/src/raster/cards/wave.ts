/** Bars that move with what is heard. */
import type { CardFields } from '@cutroom/core';
import type { Plan } from './kit';

/** Seconds between two bars, and how much sound each one stands for. */
const RIPPLE = 0.034;
const PASSING = 0.075;
const PITCH = 22;
const BAR = 12;

/** Loud speech fills the bars, a breath barely moves them. */
const reach = (level: number, strength: number): number => Math.min(1, (level * strength) ** 0.8);

export function wave(card: CardFields, width: number): Plan<{ bars: number[]; shift: number }> {
  const tall = card.number('height');
  const [background, accent, strength] = [card.text('background'), card.text('accent'), card.number('strength')];
  const seen = background.length !== 9 || !background.endsWith('00');
  const pad = seen ? 40 : 0;
  const room = width - pad * 2;
  const passing = card.text('look') === 'passing';
  const what = card.text('sound') === 'all' ? 'all' : 'voice';
  /** An odd number, so that one of them is the middle. */
  const count = Math.max(3, Math.floor((room + PITCH - BAR) / PITCH / 2 - 0.5) * 2 + 1);
  const half = (count - 1) / 2;
  const left = (width - (count - 1) * PITCH) / 2;
  const hundredth = (v: number) => Math.round(v * 100) / 100;
  return {
    width, height: tall,
    at(t, hear) {
      if (passing) {
        // Each bar belongs to one piece of the sound and carries it across, a little further with every frame.
        const gone = t / PASSING - Math.floor(t / PASSING);
        const offsets = Array.from({ length: count + 1 }, (_, i) => (i - half - gone) * PASSING);
        return { bars: hear(what, offsets, PASSING).map((v) => hundredth(reach(v, strength))), shift: hundredth(gone) };
      }
      // The middle is this moment, and what was heard before it runs out to both sides.
      const levels = hear(what, Array.from({ length: half + 1 }, (_, i) => -i * RIPPLE), RIPPLE * 1.4);
      return { bars: Array.from({ length: count }, (_, i) => hundredth(reach(levels[Math.abs(i - half)]!, strength) * (1 - 0.45 * (Math.abs(i - half) / half) ** 2))), shift: 0 };
    },
    draw(pen, { bars, shift }) {
      if (seen) pen.box(0, 0, width, tall, 44, background);
      const most = tall - pad;
      pen.within({ box: [pad ? pad / 2 : 0, 0, width - (pad ? pad : 0), tall, 0] }, () => bars.forEach((level, i) => {
        const x = left + (i - shift) * PITCH;
        const height = Math.max(BAR, level * most);
        // What was said already is in full colour; what comes next waits at the right.
        const ahead = passing ? Math.min(1, Math.max(0, i - shift - half)) : 0;
        pen.within({ opacity: 1 - 0.6 * ahead }, () => pen.box(x - BAR / 2, (tall - height) / 2, BAR, height, BAR / 2, accent));
      }));
    },
  };
}
