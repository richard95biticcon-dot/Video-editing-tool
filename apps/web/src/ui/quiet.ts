/** Finds a place for messages where they cover nothing that somebody may want to press. */

const STEP = 24;
const EDGE = 16;
const PRESSED = 'button, a[href], input, textarea, select, label, summary, [role="button"], [role="slider"], [role="checkbox"], [role="radio"], [role="tab"], [role="option"], [role="menuitem"], [contenteditable="true"]';
const ON_TOP = '[role="dialog"], [role="menu"], [role="listbox"], [data-radix-popper-content-wrapper]';
/** A button, at every point that is looked at. */
const PRESS = 10;
/** A selected clip: somebody is about to work on it. */
const CHOSEN = 6;
/** Larger than this, in square pixels, there is enough left to press beside a message: a tile, a card. */
const LARGE = 12_000;
/** Less than this is no reason to move a message that is there already. */
const WORTH_IT = 20;
/** What somebody does next is mostly within this many pixels of where they pressed last. */
const NEAR = 90;

export interface Pressed {
  x: number;
  y: number;
}

/** The start of the `width` neighbours that cost the least together. Of equal ones the last, which is the one furthest to the right. */
export function cheapest(costs: readonly number[], width: number): { at: number; cost: number } {
  let sum = costs.slice(0, width).reduce((a, b) => a + b, 0);
  let best = { at: 0, cost: sum };
  for (let at = 1; at + width <= costs.length; at++) {
    sum += costs[at + width - 1]! - costs[at - 1]!;
    if (sum <= best.cost) best = { at, cost: sum };
  }
  return best;
}

const boxesOf = (all: Iterable<Element>): DOMRect[] => Array.from(all, (one) => one.getBoundingClientRect());
const inside = (x: number, y: number) => (box: DOMRect): boolean => x >= box.left && x < box.right && y >= box.top && y < box.bottom;

/**
 * What it costs to cover the timeline, null beside it. An hour of talk has thousands of clips there, and asking the browser what lies at a point takes many times as
 * long as elsewhere, so the clips are known by where they are. `data-dense` says how wide the column with buttons in front of them is.
 */
function timelineCost(): (x: number, y: number) => number | null {
  const dense = document.querySelector<HTMLElement>('[data-dense]');
  if (!dense) return () => null;
  const [area, chosen, above] = [dense.getBoundingClientRect(), boxesOf(dense.querySelectorAll('[data-clip][data-selected]')), boxesOf(document.querySelectorAll(ON_TOP))];
  return (x, y) => {
    const here = inside(x, y);
    return x < area.left + Number(dense.dataset.dense) || !here(area) || above.some(here) ? null : chosen.some(here) ? CHOSEN : 0;
  };
}

/** What it costs to cover this point. */
function costAt(x: number, y: number, known: Map<Element, number>): number {
  const under = document.elementFromPoint(x, y);
  if (!under) return 0;
  const before = known.get(under);
  if (before !== undefined) return before;
  const pressed = under.closest(PRESSED);
  const { width, height } = (pressed ?? under).getBoundingClientRect();
  const clip = under.closest('[data-clip]');
  const cost = pressed ? (width * height > LARGE ? 2 : PRESS) : clip?.matches('[data-selected]') ? CHOSEN : clip || under instanceof HTMLCanvasElement || under instanceof HTMLVideoElement ? 1 : 0;
  known.set(under, cost);
  return cost;
}

export interface Place {
  left: number;
  /** At the top of the window, and not at the bottom. */
  high: boolean;
}

/**
 * Where a stack of messages goes: at the bottom of the window, as far to the right as there is room, and at first away from where somebody pressed last. At the top when
 * there would be something to press below it everywhere. `now` is kept unless another place is clearly better.
 */
export function quietPlace(stack: HTMLElement, now: Place | null, last: Pressed | null = null): Place {
  const { width, height } = stack.getBoundingClientRect();
  const known = new Map<Element, number>();
  const timeline = timelineCost();
  // What lies under the messages that are there already.
  stack.dataset.aside = '';
  const furthest = Math.max(EDGE, window.innerWidth - EDGE - width);
  // Counted from the right, so that the first place is exactly in the corner.
  const start = furthest % STEP;
  const wide = Math.ceil(width / STEP) + 1;
  const columns = Array.from({ length: Math.floor((furthest - start) / STEP) + wide }, (_, i) => Math.min(start + i * STEP, window.innerWidth - 2));
  const rows: Partial<Record<'low' | 'high', number[]>> = {};
  const costsOf = (high: boolean): number[] => (rows[high ? 'high' : 'low'] ??= columns.map((x) => {
    let sum = 0;
    for (let from = EDGE + 6; from < EDGE + height; from += 14) {
      const y = high ? from : window.innerHeight - from;
      // Later on, whoever moves towards a message wants to press something in it.
      const working = now === null && last && Math.hypot(x - last.x, y - last.y) < NEAR;
      sum += (timeline(x, y) ?? costAt(x, y, known)) + (working ? 6 : 0);
    }
    return sum;
  }));
  const bestOf = (high: boolean) => ({ high, ...cheapest(costsOf(high), wide) });
  let best = bestOf(false);
  if (best.cost >= PRESS) {
    const above = bestOf(true);
    if (above.cost + PRESS <= best.cost) best = above;
  }
  const from = now && Math.round((now.left - start) / STEP);
  // The window may have become narrower since.
  const stays = now && from !== null && now.left <= furthest && costsOf(now.high).slice(from, from + wide).reduce((a, b) => a + b, 0) - best.cost < WORTH_IT;
  delete stack.dataset.aside;
  return stays ? now : { left: Math.max(EDGE, start + best.at * STEP), high: best.high };
}
