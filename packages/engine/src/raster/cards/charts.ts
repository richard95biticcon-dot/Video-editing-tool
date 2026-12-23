/**
 * Charts: a number that counts up, bars, lines and a ring. Numbers stand on what they belong to, the way they were
 * written, so there are no axes to read. One colour is for what matters, the rest is grey.
 */
import { apart, barsAt, chartAt, chartOf, counted, ease, linesOf, partsOf, readFigure, ringParts, type CardFields, type Figure } from '@cutroom/core';
import { mix, paletteOf, write, type Block, type Palette, type Pen, type Plan, type Point } from './kit';

const PAD = 52;
type How = Parameters<typeof write>[3];

interface Sheet {
  room: number;
  /** Where the chart begins. */
  top: number;
  /** How tall the panel is when the chart ends there. */
  height: (end: number) => number;
  draw: (pen: Pen, height: number) => void;
}

/** The panel with the title above and the small print below. */
function sheet(card: CardFields, look: Palette, width: number, align: 'left' | 'center' = 'left'): Sheet {
  const room = width - PAD * 2;
  const across = (block: Block) => (align === 'left' ? PAD : (width - block.width) / 2);
  const title = card.text('title') ? write(card.text('title'), look, room, { size: 50, min: 38, lines: 3, weight: 800, lineHeight: 1.15, align }) : null;
  const note = card.text('note') ? write(card.text('note'), look, room, { size: 30, min: 28, weight: 500, lineHeight: 1.3, align, color: look.quiet }) : null;
  return {
    room, top: PAD + (title ? title.height + 36 : 0), height: (end) => end + (note ? 30 + note.height : 0) + PAD,
    draw(pen, height) {
      pen.box(0, 0, width, height, 44, look.background);
      if (title) pen.words(title, across(title), PAD);
      if (note) pen.words(note, across(note), height - PAD - note.height);
    },
  };
}

/** Texts that stand beside each other, all as large as the one that needs the most room can be. */
function alike(texts: string[], look: Palette, width: number, how: How): Block[] {
  const blocks = texts.map((text) => write(text, look, width, how));
  const size = Math.min(...blocks.map((b) => b.style.size));
  return blocks.map((block, i) => (block.style.size > size ? write(texts[i]!, look, width, { ...how, size, min: size }) : block));
}

/** A number in every state it counts through, all of them as large as the one it ends as. */
function counter(figure: Figure, look: Palette, end: Block, how: How): (share: number) => Block {
  const states = new Map([[figure.text, end]]);
  return (share) => {
    const text = counted(figure, share);
    let state = states.get(text);
    if (!state) states.set(text, (state = write(text, look, 4000, { ...how, size: end.style.size, min: end.style.size })));
    return state;
  };
}

/** How far a mark has to be from the panel to be seen on it, as `apart` counts. About a contrast of two to one. */
const SEEN = 0.29;
const grey = (look: Palette, share: number): string => mix(look.background, look.ink, share);
/** For what does not matter: from the strongest to the weakest that can still be seen. */
const quiet = (look: Palette, count: number): string[] => {
  const strongest = 0.6 + 0.02 * count;
  const weakest = Math.min(0.6, SEEN / (apart(look.ink, look.background) || 1));
  return Array.from({ length: count }, (_, i) => grey(look, count > 1 ? strongest + (weakest - strongest) * (i / (count - 1)) : weakest + 0.04));
};
/** The line everything stands on. */
const ground = (look: Palette): string => grey(look, 0.3);

/** Steps of the one colour that can be told apart. One that is too close to the panel for so many begins darker, or lighter. */
function steps(look: Palette, count: number): string[] {
  const [own, ink, needs] = [apart(look.marked, look.background), apart(look.ink, look.background), SEEN + 0.11 * (count - 1)];
  const first = own >= needs || ink <= own ? look.marked : mix(look.marked, look.ink, Math.min(1, (needs - own) / (ink - own)));
  const last = Math.max(0, 1 - SEEN / apart(first, look.background));
  return Array.from({ length: count }, (_, i) => mix(first, look.background, count > 1 ? (i / (count - 1)) * last : 0));
}

// ---------------------------------------------------------------------------------------------------------------------
// Bars

type Bars = Plan<ReturnType<typeof barsAt>>;

/** With nothing picked out every bar matters, and all have the one colour. */
function tonesOf(card: CardFields, look: Palette): string[] {
  const parts = partsOf(card);
  const some = parts.some((part) => part.picked);
  return parts.map((part) => (!some || part.picked ? look.marked : quiet(look, 1)[0]!));
}

function sideways(card: CardFields, look: Palette, width: number): Bars {
  const { room, top, height, draw } = sheet(card, look, width);
  const rows = partsOf(card);
  const [thick, gap, beside] = [46, 30, 18];
  const tones = tonesOf(card, look);
  const values = rows.map((row) => row.figure.value);
  const how: How = { size: 46, min: 30, lines: 1, weight: 800, lineHeight: 1 };
  const ends = alike(rows.map((row) => row.figure.text), look, room * 0.5, how);
  const numbers = ends.map((end, i) => counter(rows[i]!.figure, look, end, how));
  const labels = rows.map((row) => (row.label ? write(row.label, look, room, { size: 36, min: 30, lines: 2, weight: 600 }) : null));
  // Numbers stand past the end of their bars, on both sides when some are less than nothing.
  const edge = Math.max(0, ...ends.map((end) => end.width)) + beside;
  const [least, most] = [Math.min(0, ...values), Math.max(0, ...values)];
  const unit = (room - (least < 0 ? edge : 0) - (most > 0 ? edge : 0)) / (most - least || 1);
  const zero = PAD + (least < 0 ? edge - least * unit : 0);
  let y = top;
  const tops = labels.map((label) => {
    const bar = y + (label ? label.height + 8 : 0);
    const at = { label: y, bar };
    y = bar + thick + gap;
    return at;
  });
  const end = Math.max(top, y - gap);
  return {
    width, height: height(end), at: (t) => barsAt(card, t),
    draw(pen, { grown }) {
      draw(pen, this.height);
      if (least < 0) pen.box(zero - 2, tops[0]!.bar, 4, end - tops[0]!.bar, 2, ground(look));
      rows.forEach((_, i) => {
        const [share, { label, bar }] = [ease('out', grown[i]!), tops[i]!];
        const long = Math.abs(values[i]!) * unit * share;
        const number = numbers[i]!(share);
        const under = values[i]! < 0;
        if (labels[i]) pen.words(labels[i], PAD, label);
        const round = Math.min(12, long);
        pen.box(under ? zero - long : zero, bar, long, thick, under ? [round, 0, 0, round] : [0, round, round, 0], tones[i]!);
        pen.words(number, under ? zero - long - beside - number.width : zero + long + beside, bar + (thick - number.height) / 2);
      });
    },
  };
}

/** Upright bars this narrow have no room for a number on every one. */
const LEAST = 26;

function upright(card: CardFields, look: Palette, width: number): Bars {
  const { room, top, height, draw } = sheet(card, look, width);
  const rows = partsOf(card);
  const slot = room / Math.max(1, rows.length);
  const thick = Math.min(124, slot * 0.62);
  const tones = tonesOf(card, look);
  const values = rows.map((row) => row.figure.value);
  const how: How = { size: 46, min: 46, lines: 1, weight: 800, lineHeight: 1 };
  const natural = Math.max(1, ...rows.map((row) => write(row.figure.text, look, 4000, how).width));
  const all = (46 * (slot - 10)) / natural >= LEAST;
  const size = all ? Math.min(46, (46 * (slot - 10)) / natural) : 34;
  // Those that matter keep theirs: the ones picked out, else the highest and the last.
  const matters = (i: number) => all || (rows.some((row) => row.picked) ? rows[i]!.picked : values[i] === Math.max(...values) || i === rows.length - 1);
  const ends = rows.map((row, i) => (matters(i) ? write(row.figure.text, look, 4000, { ...how, size, min: size }) : null));
  const numbers = ends.map((end, i) => end && counter(rows[i]!.figure, look, end, how));
  const labels = alike(rows.map((row) => row.label || ' '), look, slot - 8, { size: 34, min: 22, lines: 2, weight: 600, lineHeight: 1.2, align: 'center' });
  const above = size + 14;
  const [least, most] = [Math.min(0, ...values), Math.max(0, ...values)];
  const unit = 380 / (most - least || 1);
  const zero = top + (most > 0 ? above : 0) + most * unit;
  const foot = zero - least * unit + (least < 0 ? above : 0);
  /** The highest of the bars that a number above this one reaches over. */
  const over = ends.map((end, i) => Math.max(0, ...values.filter((_, k) => k === i || (end !== null && Math.abs(k - i) * slot < (end.width + thick) / 2))));
  return {
    width, height: height(foot + 18 + Math.max(0, ...labels.map((label) => label.height))), at: (t) => barsAt(card, t),
    draw(pen, { grown }) {
      draw(pen, this.height);
      rows.forEach((_, i) => {
        const share = ease('out', grown[i]!);
        const middle = PAD + slot * (i + 0.5);
        const long = Math.abs(values[i]!) * unit * share;
        const number = numbers[i]?.(share);
        const under = values[i]! < 0;
        const round = Math.min(12, long);
        pen.box(middle - thick / 2, under ? zero : zero - long, thick, long, under ? [0, 0, round, round] : [round, round, 0, 0], tones[i]!);
        if (number) pen.words(number, Math.min(width - PAD + 8 - number.width, middle - number.width / 2), under ? zero + long + 14 : zero - Math.max(long, over[i]! * unit * share) - 14 - number.height);
        pen.words(labels[i]!, middle - labels[i]!.width / 2, foot + 18);
      });
      pen.box(PAD, zero - 2, room, 4, 2, ground(look));
    },
  };
}

export function bars(card: CardFields, width: number): Bars {
  return (card.text('look') === 'upright' ? upright : sideways)(card, paletteOf(card), width);
}

// ---------------------------------------------------------------------------------------------------------------------
// Lines

type Built = Plan<ReturnType<typeof chartAt>>;

/** As much of a line as lies left of a place, in pieces where something was not measured. */
function upTo(points: (Point | null)[], x: number): Point[][] {
  const pieces: Point[][] = [[]];
  points.forEach((point, i) => {
    const before = points[i - 1];
    if (!point) return pieces.push([]);
    if (point[0] <= x) return pieces.at(-1)!.push(point);
    if (before && before[0] < x) pieces.at(-1)!.push([x, before[1] + ((point[1] - before[1]) * (x - before[0])) / (point[0] - before[0])]);
  });
  return pieces.filter((piece) => piece.length);
}

/** Moves numbers apart that would cover each other, as little as it takes. Returns their tops. */
function spread(blocks: Block[], middles: number[], most: number): number[] {
  const order = blocks.map((_, i) => i).sort((a, b) => middles[a]! - middles[b]!);
  const tops = blocks.map((block, i) => middles[i]! - block.height / 2);
  order.forEach((i, n) => {
    const above = order[n - 1];
    if (above !== undefined) tops[i] = Math.max(tops[i]!, tops[above]! + blocks[above]!.height + 6);
  });
  [...order].reverse().forEach((i, n, back) => {
    const below = back[n - 1];
    tops[i] = Math.min(tops[i]!, (below === undefined ? most : tops[below]! - 6) - blocks[i]!.height);
  });
  return tops;
}

/** Which names fit below a line: every one, or every second, counted from the last. */
function fitting(widths: number[], step: number): number[] {
  const last = widths.length - 1;
  for (let every = 1; ; every++) {
    const shown = widths.map((_, i) => i).filter((i) => (last - i) % every === 0);
    if (shown.length < 2 || shown.slice(1).every((i, n) => (i - shown[n]!) * step > (widths[i]! + widths[shown[n]!]!) / 2 + 22)) return shown;
  }
}

export function line(card: CardFields, width: number): Built {
  const look = paletteOf(card);
  const { room, top: start, height, draw } = sheet(card, look, width);
  const { rows } = chartOf(card);
  const lines = linesOf(card);
  const others = quiet(look, 2);
  const tones = lines.map((l) => (l.picked ? look.marked : others.shift()!));
  const names = lines.length > 1 && lines.some((l) => l.name) ? lines.map((l) => write(l.name || ' ', look, room / lines.length - 80, { size: 34, min: 28, lines: 1, weight: l.picked ? 700 : 600 })) : [];
  const top = start + (names.length ? Math.max(...names.map((n) => n.height)) + 24 : 0) + 34;

  const values = lines.map((l) => rows.map((row) => row.figures[l.at]?.value ?? null));
  const known = values.flat().filter((v) => v !== null);
  const [low, high] = [Math.min(...known), Math.max(...known)];
  const zero = card.on('zero');
  const [from, to] = zero ? [Math.min(0, low), Math.max(0, high)] : [low - (high - low) * 0.18, high];

  const lastOf = (list: (number | null)[]) => list.findLastIndex((v) => v !== null);
  const ends = lines.map((l, i) => write(rows[lastOf(values[i]!)]?.figures[l.at]?.text ?? ' ', look, room * 0.4, { size: l.picked ? 52 : 40, min: 30, lines: 1, weight: 800, lineHeight: 1 }));
  const mine = lines.findIndex((l) => l.picked);
  const opens = values[mine]?.findIndex((v) => v !== null) ?? -1;
  // Among several lines the first numbers would only be in each other's way.
  const first = lines.length === 1 && rows.length > 1 && opens >= 0 ? write(rows[opens]!.figures[lines[0]!.at]!.text, look, room * 0.3, { size: 40, min: 28, lines: 1, weight: 700, lineHeight: 1, color: look.quiet }) : null;
  const plot = { x: PAD + (first ? first.width + 28 : 14), y: top, tall: 330, wide: 0 };
  plot.wide = width - PAD - Math.max(0, ...ends.map((end) => end.width)) - 32 - plot.x;
  const step = plot.wide / Math.max(1, rows.length - 1);
  const place = (value: number): number => plot.y + plot.tall * (1 - (value - from) / (to - from || 1));
  const points = values.map((list) => list.map((value, i): Point | null => (value === null ? null : [plot.x + (rows.length > 1 ? i * step : plot.wide), place(value)])));
  const base = plot.y + plot.tall;

  const labels = rows.map((row) => write(row.label || ' ', look, Math.max(180, step * 1.6), { size: 32, min: 26, lines: 2, weight: 600, lineHeight: 1.2, align: 'center', color: look.quiet }));
  const shown = fitting(labels.map((label) => label.width), step);
  const tops = spread(ends, lines.map((_, i) => points[i]![lastOf(values[i]!)]?.[1] ?? base), base + 20);
  /** Numbers on the way stand where the line does not go. */
  const picks = rows.flatMap((row, i) => {
    const point = points[mine]?.[i];
    if (!row.picked || !point || i === lastOf(values[mine]!) || (first && i === opens)) return [];
    const block = write(row.figures[lines[mine]!.at]!.text, look, room, { size: 40, weight: 800, lines: 1, lineHeight: 1 });
    const [before, after] = [points[mine]![i - 1]?.[1] ?? point[1], points[mine]![i + 1]?.[1] ?? point[1]];
    const valley = before < point[1] && after < point[1];
    const beside = valley || (before > point[1] && after > point[1]) || before === after ? -block.width / 2 : before > after ? 6 - block.width : -6;
    return [{ point, block, x: Math.max(PAD, point[0] + beside), y: valley ? point[1] + 24 : point[1] - 24 - block.height }];
  });

  return {
    width, height: height(base + 22 + Math.max(0, ...shown.map((i) => labels[i]!.height))), at: (t) => chartAt(card, t),
    draw(pen, { built, landed }) {
      draw(pen, this.height);
      let x = PAD;
      names.forEach((name, i) => {
        pen.line([[x + 5, start + name.height / 2], [x + 39, start + name.height / 2]], 10, tones[i]!);
        pen.words(name, x + 58, start);
        x += name.width + 58 + 40;
      });
      pen.box(plot.x - 14, base - 1.5, plot.wide + 28, 3, 1.5, grey(look, 0.2));
      for (const i of shown) {
        const middle = plot.x + (rows.length > 1 ? i * step : plot.wide);
        pen.words(labels[i]!, Math.min(width - PAD - labels[i]!.width, Math.max(PAD, middle - labels[i]!.width / 2)), base + 22);
      }
      const now = plot.x + plot.wide * ease('inOut', built);
      if (built <= 0) return;
      const order = lines.map((_, i) => i).sort((a) => (a === mine ? 1 : -1));
      for (const i of order) {
        const pieces = upTo(points[i]!, now);
        if (i === mine) for (const piece of pieces) pen.freely((ctx) => {
          const wash = ctx.createLinearGradient(0, plot.y, 0, base);
          wash.addColorStop(0, `${look.marked}38`);
          wash.addColorStop(1, `${look.marked}00`);
          ctx.moveTo(piece[0]![0], base);
          for (const point of piece) ctx.lineTo(...point);
          ctx.lineTo(piece.at(-1)![0], base);
          ctx.fillStyle = wash;
          ctx.fill();
        });
        for (const piece of pieces) pen.line(piece, i === mine ? 9 : 7, tones[i]!);
        const head = pieces.at(-1)?.at(-1);
        if (!head) continue;
        pen.circle(...head, i === mine ? 19 : 15, look.background);
        pen.circle(...head, i === mine ? 14 : 10, tones[i]!);
      }
      for (const { point, block, x: left, y } of picks) {
        const share = Math.min(1, Math.max(0, (now - point[0]) / 60));
        pen.within({ opacity: share }, () => {
          pen.circle(...point, 14, look.background);
          pen.circle(...point, 10, tones[mine]!);
          pen.words(block, left, y);
        });
      }
      if (first) pen.words(first, plot.x - 28 - first.width, points[mine]![opens]![1] - first.height / 2);
      ends.forEach((end, i) => pen.pop(landed, [plot.x + plot.wide + 32, tops[i]! + end.height / 2], () => pen.words(end, plot.x + plot.wide + 32, tops[i]!)));
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Ring

/** From the top, the way a clock goes. */
function arc(pen: Pen, [x, y]: Point, radius: number, from: number, to: number, thick: number, color: string, cap: CanvasLineCap): void {
  if (to <= from) return;
  pen.freely((ctx) => {
    ctx.arc(x, y, radius, (from * 2 - 0.5) * Math.PI, (to * 2 - 0.5) * Math.PI);
    ctx.strokeStyle = color;
    ctx.lineWidth = thick;
    ctx.lineCap = cap;
    ctx.stroke();
  });
}

/** "3 out of 4" in a ring is a large 3 with the rest below it. */
function apartIn(figure: Figure): { big: Figure; small: string } {
  const small = /^\s+\p{L}/u.test(figure.tail) ? figure.tail.trim() : '';
  return { big: small ? { ...figure, text: figure.text.slice(0, -figure.tail.length), tail: '' } : figure, small };
}

function oneShare(card: CardFields, look: Palette, width: number): Built {
  const { room, top, height, draw } = sheet(card, look, width, 'center');
  const row = partsOf(card)[0];
  const size = Math.min(520, width * 0.58);
  const thick = size * 0.115;
  const [radius, middle] = [(size - thick) / 2, [width / 2, top + size / 2] as Point];
  const share = row ? ringParts(card)[0]! : 0;
  const { big, small } = row ? apartIn(row.figure) : { big: null, small: '' };
  const how: How = { size: size * (small ? 0.34 : 0.26), min: size * 0.09, lines: 1, weight: 800, lineHeight: 1 };
  const end = big && write(big.text, look, size * 0.66, how);
  const number = big && counter(big, look, end!, how);
  const rest = small ? write(small, look, size * 0.6, { size: size * 0.09, min: size * 0.06, lines: 2, weight: 700, lineHeight: 1.1, align: 'center', color: look.quiet }) : null;
  const label = row?.label ? write(row.label, look, room, { size: 42, min: 34, lines: 3, weight: 700, align: 'center' }) : null;
  const foot = top + size + (label ? 30 + label.height : 0);
  return {
    width, height: height(foot), at: (t) => chartAt(card, t),
    draw(pen, { built }) {
      draw(pen, this.height);
      const now = ease('inOut', built);
      arc(pen, middle, radius, 0, 1, thick, look.faint, 'butt');
      arc(pen, middle, radius, 0, share * now, thick, look.marked, 'round');
      if (number) {
        const [block, tall] = [number(now), end!.height + (rest ? rest.height + 4 : 0)];
        pen.words(block, middle[0] - block.width / 2, middle[1] - tall / 2);
        if (rest) pen.words(rest, middle[0] - rest.width / 2, middle[1] + tall / 2 - rest.height);
      }
      if (label) pen.words(label, (width - label.width) / 2, foot - label.height);
    },
  };
}

function manyParts(card: CardFields, look: Palette, width: number): Built {
  const { room, top, height, draw } = sheet(card, look, width);
  const rows = partsOf(card);
  const shares = ringParts(card);
  const picked = rows.findIndex((row) => row.picked);
  // Steps of one colour, so that nobody looks for a meaning in the colours. One that matters stands out from greys.
  const others = quiet(look, rows.length - 1);
  const tones = picked < 0 ? steps(look, rows.length) : rows.map((_, i) => (i === picked ? look.marked : others.shift()!));

  const how: How = { size: 40, min: 28, lines: 1, weight: 800, lineHeight: 1 };
  const names: How = { size: 34, min: 28, lines: 2, weight: 600, lineHeight: 1.18 };
  const ends = alike(rows.map((row) => row.figure.text), look, room * 0.45, how);
  const numbers = ends.map((end, i) => counter(rows[i]!.figure, look, end, how));
  const edge = Math.max(...ends.map((end) => end.width));
  // The names stand beside the ring when every one of their words has room there, else below it.
  const small = Math.min(320, width * 0.4);
  const longest = Math.max(0, ...rows.flatMap((row) => row.label.split(/\s+/)).map((word) => write(word || ' ', look, 4000, { ...names, size: 28, min: 28 }).width));
  const beside = longest <= room - small - 48 - 40 - edge - 24;
  const size = beside ? small : Math.min(400, room * 0.6);
  const left = beside ? PAD + size + 48 : PAD;
  const labels = rows.map((row) => write(row.label || ' ', look, width - PAD - left - 40 - edge - 24, names));
  const heights = labels.map((label) => Math.max(label.height, 44));
  const list = heights.reduce((a, b) => a + b, 0) + 26 * (rows.length - 1);
  const end = beside ? top + Math.max(size, list) : top + size + 40 + list;
  const middle: Point = beside ? [PAD + size / 2, top + Math.max(size, list) / 2] : [width / 2, top + size / 2];
  const first = beside ? middle[1] - list / 2 : end - list;

  const thick = size * 0.17;
  const radius = (size - thick) / 2;
  const gap = 7 / (2 * Math.PI * radius);
  const mainHow: How = { size: size * 0.24, min: size * 0.1, lines: 1, weight: 800, lineHeight: 1 };
  const inside = picked < 0 ? null : counter(rows[picked]!.figure, look, write(rows[picked]!.figure.text, look, size * 0.56, mainHow), mainHow);
  return {
    width, height: height(end), at: (t) => chartAt(card, t),
    draw(pen, { built }) {
      draw(pen, this.height);
      const now = ease('inOut', built) * shares.reduce((a, b) => a + b, 0);
      arc(pen, middle, radius, 0, 1, thick, look.faint, 'butt');
      let [from, y] = [0, first];
      rows.forEach((_, i) => {
        const share = shares[i]!;
        const [reached, part] = [Math.min(now, from + share), share ? Math.min(1, Math.max(0, (now - from) / share)) : 1];
        // A cut in the colour of the panel between two parts, instead of a line around each.
        arc(pen, middle, radius, from, reached, thick, look.background, 'butt');
        arc(pen, middle, radius, from + gap / 2, reached - gap / 2, thick, tones[i]!, 'butt');
        from += share;
        const [label, number] = [labels[i]!, numbers[i]!(part)];
        pen.circle(left + 14, y + heights[i]! / 2, 14, tones[i]!);
        pen.words(label, left + 40, y + (heights[i]! - label.height) / 2);
        pen.words(number, width - PAD - number.width, y + (heights[i]! - number.height) / 2);
        y += heights[i]! + 26;
        if (i !== picked || !inside) return;
        const block = inside(part);
        pen.words(block, middle[0] - block.width / 2, middle[1] - block.height / 2);
      });
    },
  };
}

export const ring = (card: CardFields, width: number): Built => (partsOf(card).length > 1 ? manyParts : oneShare)(card, paletteOf(card), width);

// ---------------------------------------------------------------------------------------------------------------------
// One number

export function number(card: CardFields, width: number): Built {
  const look = paletteOf(card);
  const { room, height, draw } = sheet(card, look, width, 'center');
  const middle = (block: Block) => (width - block.width) / 2;
  const value = card.text('value') || ' ';
  const how: How = { size: 210, min: 64, lines: 1, weight: 900, lineHeight: 1.02, color: look.marked };
  const end = write(value, look, room, how);
  const figure = readFigure(value);
  const label = card.text('label') ? write(card.text('label'), look, room, { size: 40, min: 34, lines: 2, weight: 600, align: 'center', color: look.quiet }) : null;
  const text = card.text('text') ? write(card.text('text'), look, room, { size: 44, min: 36, lines: 4, weight: 600, align: 'center' }) : null;
  const top = PAD + (label ? label.height + 8 : 0);
  const foot = top + end.height + (text ? text.height + 10 : 0);
  const signs = new Map<string, Block>();
  const sign = (c: string): Block => {
    let block = signs.get(c);
    if (!block) signs.set(c, (block = write(c, look, 4000, { ...how, size: end.style.size, min: end.style.size })));
    return block;
  };
  /** While they run all digits are equally wide, so that the number does not tremble. */
  const running = (pen: Pen, now: string): void => {
    const wide = Math.max(...[...'0123456789'].map((c) => sign(c).width)) * 0.95;
    const cells = [...now].map((c) => ({ block: sign(c), width: /\d/.test(c) ? wide : c.trim() ? sign(c).width : wide * 0.4 }));
    const long = cells.reduce((sum, cell) => sum + cell.width, 0);
    const squeeze = Math.min(1, room / long);
    let x = (width - long * squeeze) / 2;
    for (const cell of cells) {
      pen.words(cell.block, x + (cell.width * squeeze - cell.block.width) / 2, top);
      x += cell.width * squeeze;
    }
  };
  return {
    width, height: height(foot), at: (t) => chartAt(card, t),
    draw(pen, { built, landed }) {
      draw(pen, this.height);
      if (label) pen.words(label, middle(label), PAD);
      const now = figure && built < 1 ? counted(figure, ease('out', built)) : value;
      if (now !== value) running(pen, now);
      else pen.within({ grow: 1 + 0.07 * Math.sin(Math.PI * landed), from: [width / 2, top + end.height / 2] }, () => pen.words(end, middle(end), top));
      if (text) pen.words(text, middle(text), foot - text.height);
    },
  };
}
