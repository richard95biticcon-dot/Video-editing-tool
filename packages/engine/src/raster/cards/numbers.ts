/** Cards about a number: a countdown and a price. */
import { countdownAt, ease, priceAt, type CardFields, type Size } from '@cutroom/core';
import { paletteOf, write, type Block, type Palette, type Pen, type Plan } from './kit';

/** A short line in a pill of the accent colour. */
function pill(text: string, look: Palette, width: number): Size & { draw(pen: Pen, x: number, y: number): void } {
  const block = write(text, look, width - 56, { size: 34, min: 26, lines: 1, weight: 700, align: 'center', color: look.onAccent });
  const size = { width: block.width + 56, height: block.height + 24 };
  return {
    ...size,
    draw(pen, x, y) {
      pen.box(x, y, size.width, size.height, size.height / 2, look.accent);
      pen.words(block, x + 28, y + 12);
    },
  };
}

const middle = (block: Block, width: number): number => (width - block.width) / 2;
const two = (n: number): string => String(n).padStart(2, '0');
/** 1:05:09 or 05:09, the way a clock shows it. */
export function clockText(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  return `${hours ? `${two(hours)}:` : ''}${two(Math.floor(seconds / 60) % 60)}:${two(seconds % 60)}`;
}

function ring(card: CardFields, look: Palette, size: number): Plan<ReturnType<typeof countdownAt>> {
  const [half, line] = [size / 2, size * 0.058];
  const label = card.text('label') ? write(card.text('label'), look, size * 0.62, { size: size * 0.085, lines: 1, weight: 600, color: look.quiet }) : null;
  const end = write(card.text('end') || '0', look, size * 0.66, { size: size * 0.17, lines: 3, weight: 800, lineHeight: 1.1, align: 'center' });
  const digits = new Map<string, Block>();
  return {
    width: size, height: size, at: (t) => countdownAt(card, t),
    draw(pen, { left, share }) {
      pen.circle(half, half, half, look.background);
      pen.freely((ctx) => {
        ctx.arc(half, half, half - line * 1.5, 0, Math.PI * 2);
        ctx.strokeStyle = look.faint;
        ctx.lineWidth = line;
        ctx.stroke();
      });
      if (share > 0) pen.freely((ctx) => {
        ctx.arc(half, half, half - line * 1.5, -Math.PI / 2, (share * 2 - 0.5) * Math.PI);
        ctx.strokeStyle = look.marked;
        ctx.lineWidth = line;
        ctx.lineCap = 'round';
        ctx.stroke();
      });
      if (!left) return pen.words(end, middle(end, size), half - end.height / 2);
      const text = left < 60 ? String(left) : clockText(left);
      let number = digits.get(text);
      if (!number) digits.set(text, (number = write(text, look, size * 0.72, { size: size * 0.42, min: size * 0.1, lines: 1, weight: 800, lineHeight: 1 })));
      pen.words(number, middle(number, size), half - number.height / 2 + (label ? size * 0.045 : 0));
      if (label) pen.words(label, middle(label, size), size * 0.2);
    },
  };
}

function clock(card: CardFields, look: Palette, width: number): Plan<ReturnType<typeof countdownAt>> {
  const pad = 44;
  const label = card.text('label') ? write(card.text('label'), look, width - pad * 2, { size: 38, lines: 1, weight: 600, color: look.quiet }) : null;
  // Every digit has a tile of its own, so that nothing jumps when a 1 becomes a 2.
  const longest = clockText(card.number('from'));
  const units = [...longest].reduce((n, c) => n + (c === ':' ? 0.34 : 1.08), -0.08);
  const tile = Math.min(150, (width - pad * 2) / units);
  const tall = tile * 1.3;
  const signs = new Map([...'0123456789:'].map((c) => [c, write(c, look, tile * 2, { size: tile, weight: 800, lineHeight: 1 })]));
  const end = write(card.text('end') || '00:00', look, width - pad * 2, { size: 84, min: 44, lines: 2, weight: 800, lineHeight: 1.1, align: 'center' });
  const top = pad + (label ? label.height + 22 : 0);
  const row = Math.max(tall, end.height);
  return {
    width, height: top + row + pad, at: (t) => countdownAt(card, t),
    draw(pen, { left }) {
      pen.box(0, 0, width, this.height, 44, look.background);
      if (label) pen.words(label, middle(label, width), pad);
      if (!left) return pen.words(end, middle(end, width), top + (row - end.height) / 2);
      const text = clockText(left).padStart(longest.length, '0');
      let x = (width - units * tile) / 2;
      [...text].forEach((c, i) => {
        // 9:59 after 10:00 keeps the places the hours had.
        const sign = signs.get(longest[i] === ':' ? ':' : c)!;
        const wide = longest[i] === ':' ? 0.34 : 1.08;
        if (longest[i] !== ':') pen.box(x, top + (row - tall) / 2, tile, tall, tile * 0.16, look.faint);
        pen.words(sign, x + ((longest[i] === ':' ? wide - 0.08 : 1) * tile - sign.width) / 2, top + (row - sign.height) / 2);
        x += wide * tile;
      });
    },
  };
}

function date(card: CardFields, look: Palette, width: number): Plan {
  const pad = 52;
  const label = card.text('label') ? pill(card.text('label'), look, width - pad * 2) : null;
  const until = write(card.text('until'), look, width - pad * 2, { size: 84, min: 52, lines: 2, weight: 800, lineHeight: 1.1, align: 'center' });
  const top = pad + (label ? label.height + 26 : 0);
  return {
    width, height: top + until.height + pad, at: () => null,
    draw(pen) {
      pen.box(0, 0, width, this.height, 44, look.background);
      label?.draw(pen, (width - label.width) / 2, pad);
      pen.words(until, middle(until, width), top);
    },
  };
}

export function countdown(card: CardFields, width: number): Plan {
  const look = paletteOf(card);
  const kind = card.text('look');
  return kind === 'clock' ? clock(card, look, width) : kind === 'date' ? date(card, look, width) : ring(card, look, width * 0.6);
}

export function price(card: CardFields, width: number): Plan<ReturnType<typeof priceAt>> {
  const look = paletteOf(card);
  const [pad, room] = [52, width - 104];
  const label = card.text('label') ? pill(card.text('label'), look, room) : null;
  const was = card.text('was') ? write(card.text('was'), look, room, { size: 76, min: 48, lines: 1, weight: 600, lineHeight: 1.1, align: 'center', color: look.quiet }) : null;
  const now = write(card.text('now'), look, room, { size: 176, min: 60, lines: 1, weight: 900, lineHeight: 1.05, align: 'center', color: look.marked });
  const note = card.text('note') ? write(card.text('note'), look, room, { size: 38, min: 30, lines: 2, weight: 600, align: 'center' }) : null;
  const tops = { was: pad + (label ? label.height + 22 : 0), now: 0, note: 0 };
  tops.now = tops.was + (was ? was.height + 2 : 0);
  tops.note = tops.now + now.height + 10;
  return {
    width, height: (note ? tops.note + note.height : tops.now + now.height) + pad, at: (t) => priceAt(card, t),
    draw(pen, { struck, landed }) {
      pen.box(0, 0, width, this.height, 44, look.background);
      label?.draw(pen, (width - label.width) / 2, pad);
      if (was) {
        const [x, y] = [middle(was, width), tops.was + was.height * 0.52];
        pen.words(was, x, tops.was);
        pen.line([[x - 14, y + 9], [x + was.width + 14, y - 9]], 8, look.marked, ease('inOut', struck));
      }
      pen.within({ opacity: Math.min(1, landed * 2), grow: 1 + 0.3 * (1 - ease('back', landed)), from: [width / 2, tops.now + now.height / 2] }, () => pen.words(now, middle(now, width), tops.now));
      if (note) pen.words(note, middle(note, width), tops.note);
    },
  };
}
