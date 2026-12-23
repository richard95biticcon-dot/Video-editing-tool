/**
 * Follows one thing through a film. The points in it say how it moved since the last frame, and what it looks like keeps the
 * small errors of every step from adding up. For every spot of it is known whether it still looks like itself, so what
 * passes in front never becomes a part of it. When it turns round and nothing looks as it did, its colours say where all of
 * it is.
 */
import { solveEquations } from '@cutroom/core';
import { agree, corners, flow, moved, sample, type Move, type Point, type Pyramid } from './flow';
import { Tint, type Tones } from './tint';

/** Centre and size in pixels of the frames that are looked at, turned in radians clockwise. */
export interface Place {
  x: number;
  y: number;
  width: number;
  height: number;
  turn: number;
}

/** Gone past the border, or covered by something, or no longer looking like itself. */
export type Lost = 'left' | 'covered';

const GRID = 40;
/** Places in the thing, from -1 to 1 both ways. Its corners are left out: there is mostly background in them. */
const SPOTS: readonly { u: number; v: number; weight: number }[] = Array.from({ length: GRID * GRID }, (_, i) => {
  const [u, v] = [(((i % GRID) + 0.5) / GRID) * 2 - 1, ((Math.floor(i / GRID) + 0.5) / GRID) * 2 - 1];
  return { u, v, weight: 1 - 0.6 * (u * u + v * v) };
}).filter(({ weight }) => weight > 0.4);
/** From a square of the grid to its place in the list. */
const SPOT_AT = new Int16Array(GRID * GRID).fill(-1);
SPOTS.forEach(({ u, v }, i) => (SPOT_AT[Math.floor(((v + 1) / 2) * GRID) * GRID + Math.floor(((u + 1) / 2) * GRID)] = i));
/** The spots in the 5 by 5 squares around each one. */
const NEAR: readonly Int16Array[] = SPOTS.map(({ u, v }) => {
  const [col, row] = [Math.floor(((u + 1) / 2) * GRID), Math.floor(((v + 1) / 2) * GRID)];
  return Int16Array.from({ length: 25 }, (_, k) => (row - 2 + Math.floor(k / 5)) * GRID + col - 2 + (k % 5)).map((at) => SPOT_AT[at] ?? -1).filter((spot) => spot >= 0);
});

const WHOLE = SPOTS.reduce((sum, { weight }) => sum + weight, 0);

const STILL: Point = { x: 0, y: 0 };

/** Brightness at every spot. NaN where it lies outside the picture. */
type View = Float32Array;

const levelFor = (frame: Pyramid, { width, height }: Place): number => Math.min(frame.length - 1, Math.max(0, Math.floor(Math.log2(Math.sqrt(width * height) / GRID))));

/** The part of a place that lies in the picture, 0..1. */
function inPicture({ width, height }: { width: number; height: number }, place: Place): number {
  const [c, s] = [Math.cos(place.turn), Math.sin(place.turn)];
  const inside = SPOTS.filter(({ u, v }) => {
    const [dx, dy] = [(u * place.width) / 2, (v * place.height) / 2];
    const [x, y] = [place.x + c * dx - s * dy, place.y + s * dx + c * dy];
    return x >= 0 && y >= 0 && x <= width - 1 && y <= height - 1;
  });
  return inside.length / SPOTS.length;
}

function view(frame: Pyramid, place: Place): View {
  const level = levelFor(frame, place);
  const grey = frame[level]!;
  const scale = 2 ** level;
  const [c, s] = [Math.cos(place.turn), Math.sin(place.turn)];
  return Float32Array.from(SPOTS, ({ u, v }) => {
    const [dx, dy] = [(u * place.width) / 2, (v * place.height) / 2];
    const [x, y] = [(place.x + c * dx - s * dy) / scale, (place.y + s * dx + c * dy) / scale];
    return x < 0 || y < 0 || x > grey.width - 1 || y > grey.height - 1 ? NaN : sample(grey, x, y);
  });
}

interface Match {
  place: Place;
  /** 1 when it looks exactly the same, 0 when it has nothing in common. Changes of light do not count. */
  likeness: number;
  /** Which share of it that is said of. What does not fit at all is left out. */
  share: number;
  /** What lies in the place, in the light of the view that was looked for. */
  seen: View;
}

/**
 * Shifts, turns and scales a place until what lies there looks most like the view. `trust` says how much each spot counts,
 * `coarse` finds it from further away, and with `held` the place stays and only the light is found.
 */
function settle(wanted: View, trust: Float32Array, frame: Pyramid, start: Place, { free = true, coarse = 0, held = false } = {}): Match {
  let place = start;
  let likeness = 0;
  const level = Math.min(frame.length - 1, levelFor(frame, start) + coarse);
  const grey = frame[level]!;
  const scale = 2 ** level;
  const n = SPOTS.length;
  const [now, gx, gy, fits] = [new Float32Array(n), new Float32Array(n), new Float32Array(n), Float32Array.from(trust)];
  const nothing = { place: start, likeness: 0, share: 0, seen: now };
  let [meanNow, meanWanted, light, share] = [0, 0, 1, 0];
  const turns = held ? 4 : 12;
  for (let turn = 0; turn < turns; turn++) {
    const [c, s] = [Math.cos(place.turn), Math.sin(place.turn)];
    let total = 0;
    [meanNow, meanWanted] = [0, 0];
    for (let i = 0; i < n; i++) {
      const { u, v, weight } = SPOTS[i]!;
      const [dx, dy] = [(u * place.width) / 2, (v * place.height) / 2];
      const [x, y] = [(place.x + c * dx - s * dy) / scale, (place.y + s * dx + c * dy) / scale];
      if (x < 0 || y < 0 || x > grey.width - 1 || y > grey.height - 1) {
        now[i] = NaN;
        continue;
      }
      now[i] = sample(grey, x, y);
      if (Number.isNaN(wanted[i]!)) continue;
      gx[i] = sample(grey, x + 0.5, y) - sample(grey, x - 0.5, y);
      gy[i] = sample(grey, x, y + 0.5) - sample(grey, x, y - 0.5);
      const w = weight * fits[i]!;
      total += w;
      meanNow += w * now[i]!;
      meanWanted += w * wanted[i]!;
    }
    if (total < n * 0.05) return nothing;
    share = total / WHOLE;
    meanNow /= total;
    meanWanted /= total;
    let [varNow, varWanted, both] = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      if (Number.isNaN(now[i]! + wanted[i]!)) continue;
      const w = SPOTS[i]!.weight * fits[i]!;
      const [a, b] = [now[i]! - meanNow, wanted[i]! - meanWanted];
      varNow += w * a * a;
      varWanted += w * b * b;
      both += w * a * b;
    }
    const [devNow, devWanted] = [Math.sqrt(varNow / total), Math.sqrt(varWanted / total)];
    if (devNow < 0.5 || devWanted < 0.5) return nothing;
    likeness = both / total / devNow / devWanted;
    light = devWanted / devNow;
    if (turn === turns - 1) break;
    const size = free ? 4 : 2;
    const rows = Array.from({ length: size }, () => new Array<number>(size + 1).fill(0));
    for (let i = 0; i < n; i++) {
      if (Number.isNaN(now[i]! + wanted[i]!)) continue;
      const { u, v, weight } = SPOTS[i]!;
      const [dx, dy] = [(u * place.width) / 2, (v * place.height) / 2];
      const [px, py] = [c * dx - s * dy, s * dx + c * dy];
      const [ix, iy] = [gx[i]! / devNow / scale, gy[i]! / devNow / scale];
      const miss = (wanted[i]! - meanWanted) / devWanted - (now[i]! - meanNow) / devNow;
      // What does not fit at all is something in front of the thing, or the background beside it.
      fits[i] = trust[i]! / (1 + (miss * miss) / 0.5) ** 2;
      const w = weight * fits[i]!;
      const slopes = free ? [ix, iy, ix * px + iy * py, iy * px - ix * py] : [ix, iy];
      for (let a = 0; a < size; a++) {
        for (let b = 0; b < size; b++) rows[a]![b]! += w * slopes[a]! * slopes[b]!;
        rows[a]![size]! += w * slopes[a]! * miss;
      }
    }
    if (held) continue;
    // Something round has no angle to find, something plain no size, and a part of something hardly either: then these stay as they are.
    if (free) {
      const stay = total * (0.02 + 2 * (1 - total / WHOLE) ** 3);
      const gone = [Math.log(place.width / start.width), place.turn - start.turn];
      for (const a of [0, 1]) {
        rows[a + 2]![a + 2]! += stay;
        rows[a + 2]![size]! -= stay * gone[a]!;
      }
    }
    const [mx = 0, my = 0, grow = 0, by = 0] = solveEquations(rows);
    const larger = Math.exp(limited(grow, 0.1));
    place = { x: place.x + mx, y: place.y + my, width: place.width * larger, height: place.height * larger, turn: place.turn + limited(by, 0.15) };
    if (Math.hypot(mx, my) < 0.01 * scale && Math.abs(grow) + Math.abs(by) < 1e-4) turn = turns - 2;
  }
  return { place, likeness, share, seen: now.map((v) => (v - meanNow) * light + meanWanted) };
}

/** Every fourth spot is enough to find something again. */
const FEW: readonly number[] = SPOTS.flatMap((_, i) => (i % 4 ? [] : [i]));

/** Where around a place something looks most like the view: `reach` sizes far, in steps of a twelfth of them. Null when nothing does. */
function search(wanted: View, frame: Pyramid, place: Place, reach: number): Place | null {
  const level = Math.min(frame.length - 1, levelFor(frame, place) + 1);
  const grey = frame[level]!;
  const scale = 2 ** level;
  const [c, s] = [Math.cos(place.turn), Math.sin(place.turn)];
  const spots = FEW.filter((i) => !Number.isNaN(wanted[i]!));
  const at = spots.map((i) => {
    const [dx, dy] = [(SPOTS[i]!.u * place.width) / 2, (SPOTS[i]!.v * place.height) / 2];
    return { x: (c * dx - s * dy) / scale, y: (s * dx + c * dy) / scale, v: wanted[i]! };
  });
  const mean = at.reduce((sum, p) => sum + p.v, 0) / at.length;
  const contrast = Math.sqrt(at.reduce((sum, p) => sum + (p.v - mean) ** 2, 0));
  let best = { likeness: 0.5, x: 0, y: 0 };
  const steps = Math.ceil(reach * 12);
  for (let row = -steps; row <= steps; row++) {
    for (let col = -steps; col <= steps; col++) {
      const [x, y] = [place.x + (col * place.width) / 12, place.y + (row * place.height) / 12];
      if (x < 0 || y < 0 || x > frame[0]!.width || y > frame[0]!.height) continue;
      let [sum, squares, both] = [0, 0, 0];
      for (const p of at) {
        const v = sample(grey, x / scale + p.x, y / scale + p.y);
        sum += v;
        squares += v * v;
        both += v * (p.v - mean);
      }
      const likeness = both / contrast / Math.sqrt(Math.max(1, squares - (sum * sum) / at.length));
      if (likeness > best.likeness) best = { likeness, x, y };
    }
  }
  return best.likeness > 0.5 ? { ...place, x: best.x, y: best.y } : null;
}

const limited = (v: number, most: number): number => Math.max(-most, Math.min(most, v));

const carried = (place: Place, move: Move): Place => {
  const scale = Math.hypot(move.a, move.b);
  return { ...moved(move, place), width: place.width * scale, height: place.height * scale, turn: place.turn + Math.atan2(move.b, move.a) };
};

/** Below this many pixels a thing has too few points for more than a shift. */
const TINY = 28;

/** Distinct points of a frame that lie in some of the spots of a place. */
function pointsIn(frame: Pyramid, place: Place, wanted: (spot: number) => boolean, most: number): Point[] {
  const [c, s] = [Math.cos(place.turn), Math.sin(place.turn)];
  // On a large thing half the picture's detail finds the same points in a quarter of the time.
  const level = place.width * place.height > 40_000 && frame.length > 1 ? 1 : 0;
  const scale = 2 ** level;
  const inside = (x: number, y: number) => {
    const spot = spotUnder(place, c, s, x * scale, y * scale);
    return spot >= 0 && wanted(spot);
  };
  const reach = Math.hypot(place.width, place.height) / 2;
  const area = { left: (place.x - reach) / scale, top: (place.y - reach) / scale, right: (place.x + reach) / scale, bottom: (place.y + reach) / scale };
  const apart = Math.max(3, Math.sqrt((place.width * place.height * 0.7) / most)) / scale;
  return corners(frame[level]!, { inside, area, most, apart }).map((p) => ({ x: p.x * scale, y: p.y * scale }));
}

/** Which spot of a place a pixel lies in, or -1. The turn comes as its cosine and sine. */
function spotUnder(place: Place, c: number, s: number, x: number, y: number): number {
  const [dx, dy] = [x - place.x, y - place.y];
  const [u, v] = [(c * dx + s * dy) / (place.width / 2), (c * dy - s * dx) / (place.height / 2)];
  return u * u + v * v > 0.95 ? -1 : SPOT_AT[Math.floor(((v + 1) / 2) * GRID) * GRID + Math.floor(((u + 1) / 2) * GRID)]!;
}

/**
 * How what lies in a place moved from one frame to the next, by the points in it, and which share of them agrees. Null when
 * there are too few. With `trust` only points in spots that count are used.
 */
export function moveOf(from: Pyramid, to: Pyramid, place: Place, { guess = STILL, most = 70, trust }: { guess?: Point; most?: number; trust?: Float32Array } = {}): { move: Move; sure: number } | null {
  const points = pointsIn(from, place, (spot) => !trust || trust[spot]! > 0.45, most);
  if (points.length < 4) return null;
  const turns = Math.min(place.width, place.height) >= TINY && points.length >= 8;
  const tolerance = Math.max(0.6, Math.min(place.width, place.height) * 0.008);
  const attempt = (by: Point) => {
    const went = flow(from, to, points, (p) => ({ x: p.x + by.x, y: p.y + by.y }));
    const pairs = points.flatMap((p, i) => (went[i] ? [{ from: p, to: went[i]! }] : []));
    const found = agree(pairs, tolerance, turns);
    return found && { move: found.move, sure: found.pairs.length >= 4 ? found.pairs.length / points.length : 0 };
  };
  const found = attempt(guess);
  if ((found?.sure ?? 0) > 0.35 || guess === STILL) return found;
  // It may have stopped or turned back.
  const other = attempt(STILL);
  return (other?.sure ?? 0) > (found?.sure ?? 0) ? other : found;
}

/** From this likeness on a spot looks as it did at first. With less of it than the first share something has turned round, and with more than the second it is back. */
const SAME = 0.8;
const [TURNED, BACK] = [0.72, 0.88];
/** How much of its colours there has to be so that nobody doubts it, to go by them at all, and with how little it is gone. */
const [SOUND, CLEAR, GONE] = [0.8, 0.72, 0.2];
/** The points in something that turns round slide to its side. When they are this far off, in halves of its size, they are given up for new ones. */
const SLID = 0.3;

export class Tracker {
  private before: Pyramid;
  /** Where the points are that it holds on to. */
  private now: Place;
  private speed = STILL;
  /** Where it was and how fast, the last time there was no doubt about it, and how many frames ago that is. */
  private safe: { place: Place; pace: Point; ago: number };
  /** What it looked like at the start, and what it looks like by now. */
  private readonly first: View;
  private look: View;
  /** 0..1 for every spot: whether it has looked like itself lately. */
  private trust: Float32Array;
  /** Spots that something moved in front of. It may stop there, but it never becomes a part of the thing. */
  private readonly hidden = new Uint8Array(SPOTS.length);
  /** By how many contrasts it misses its look when nothing is wrong. */
  private usual = 0;
  /** Its colours, when it has some of its own. */
  private readonly tint: Tint | undefined;
  /** Where all of it is, seen from its points: in halves of their place, how much larger, and turned by how much. */
  private beside = { x: 0, y: 0, size: 1, turn: 0 };
  /** Whether it no longer looks as it did at first. */
  private turned = false;
  /** Whether nothing says any more that it is still the same thing: neither its first look nor its colours. */
  unsure = false;
  /** Why the last call of `next` found nothing. */
  lost: Lost | undefined;

  constructor(frame: Pyramid, place: Place, tones?: Tones) {
    this.before = frame;
    this.now = place;
    this.safe = { place, pace: STILL, ago: 0 };
    this.first = view(frame, place);
    this.look = this.first.slice();
    this.trust = known(this.first);
    const tint = tones && new Tint(tones, place);
    this.tint = tint?.useful ? tint : undefined;
  }

  /**
   * Looks for it after it was lost: for what it looked like last and at first, by turns around the place where it went out
   * of sight and where it would be if it went on. `missed` is for how many frames nobody has seen it. In another shot, which
   * is full of other things, it has to be more like it. The tracker that comes back goes on from there, and this one can look
   * again when that was something else.
   */
  find(frame: Pyramid, missed: number, tones: Tones | undefined, elsewhere: boolean): Tracker | null {
    const [alike, whole] = elsewhere ? [0.93, 0.85] : [0.85, 0.7];
    const { safe: { place: last, pace, ago }, look, first, tint } = this;
    const on = ago + (missed % 4 < 2 ? missed : Math.min(missed, BEHIND));
    const near = { ...last, x: last.x + pace.x * on, y: last.y + pace.y * on };
    const reach = Math.min(1.5, 0.4 + missed * 0.05);
    for (const wanted of [look, first]) {
      const guess = search(wanted, frame, near, reach);
      if (!guess) continue;
      const trust = known(wanted);
      const free = Math.min(last.width, last.height) >= TINY;
      const { place, likeness, share } = settle(wanted, trust, frame, settle(wanted, trust, frame, guess, { free: false, coarse: 1 }).place, { free });
      if (likeness < alike || share < whole || (tint && (!tones || tint.look(tones, place).sure < 0.8))) continue;
      return Object.assign(this.copy(), {
        now: place, before: frame, speed: STILL, safe: { place, pace: STILL, ago: 0 }, look: wanted.slice(), trust, hidden: new Uint8Array(SPOTS.length), beside: { x: 0, y: 0, size: 1, turn: 0 }, turned: wanted !== first, unsure: false, lost: undefined,
      });
    }
    return null;
  }

  /** One that can go on without changing this one. */
  copy(): Tracker {
    const { look, trust, hidden } = this;
    return Object.assign(Object.create(Tracker.prototype) as Tracker, this, { look: look.slice(), trust: trust.slice(), hidden: hidden.slice() });
  }

  /** Whether there is anything in the place to hold on to. */
  static canFollow(frame: Pyramid, place: Place): boolean {
    const seen = view(frame, place).filter((v) => !Number.isNaN(v));
    const mean = seen.reduce((sum, v) => sum + v, 0) / seen.length;
    return seen.length > 0 && Math.sqrt(seen.reduce((sum, v) => sum + (v - mean) ** 2, 0) / seen.length) > 3 && moveOf(frame, frame, place) !== null;
  }

  /** Where it is in the frame that comes next, or null when it was lost. */
  next(frame: Pyramid, tones?: Tones): Place | null {
    if (!this.step(frame)) return null;
    const colours = tones && this.tint ? this.compare(this.tint, frame, tones) : null;
    this.unsure = this.turned && !(colours && colours > SOUND);
    // It neither looks like itself nor has its colours: these are the points of something else.
    if (this.turned && colours !== null && colours < GONE) return this.lose(frame, this.place);
    const { place, speed, safe } = this;
    this.safe = this.unsure ? { ...safe, ago: safe.ago + 1 } : { place, pace: { x: (safe.pace.x + speed.x) / 2, y: (safe.pace.y + speed.y) / 2 }, ago: 0 };
    return place;
  }

  /** Where all of it is. */
  get place(): Place {
    return this.all(this.now);
  }

  /** Where it goes on to when nobody sees it. */
  private get heading(): Point {
    return this.unsure ? this.safe.pace : this.speed;
  }

  /** The whole of it, when its points are in this place. */
  private all(place: Place): Place {
    const { x, y, size, turn } = this.beside;
    const [c, s] = [Math.cos(place.turn), Math.sin(place.turn)];
    const [dx, dy] = [(x * place.width) / 2, (y * place.height) / 2];
    return { x: place.x + c * dx - s * dy, y: place.y + s * dx + c * dy, width: place.width * size, height: place.height * size, turn: place.turn + turn };
  }

  /**
   * While it looks as it did at first, its points are right. After that its colours say how far they have slid. All of its
   * colours beside the place mean that it turned, however well some of its points still fit. Where a part of them is
   * missing, something is in front of it or it leaves the picture, and then the points know better. Says how much there is
   * of its colours, or null when it is not all in the picture.
   */
  private compare(tint: Tint, frame: Pyramid, tones: Tones): number | null {
    const at = this.place;
    const seen = inPicture(frame[0]!, at) > 0.9 ? tint.look(tones, at) : null;
    const far = seen ? Math.hypot(seen.x, seen.y) : 0;
    if (seen && seen.sure > 0.92 && far > SLID * 0.7) this.turned = true;
    const { beside, turned } = this;
    // What is left of something half covered is smaller. What turned is as large as before.
    const clear = seen ? Math.min(1, Math.max(0, (seen.sure - (seen.size < 0.94 ? 0.9 : CLEAR)) / 0.1)) : 0;
    if (!turned) this.beside = { x: beside.x * 0.8, y: beside.y * 0.8, size: beside.size ** 0.8, turn: beside.turn * 0.8 };
    else if (seen && clear) {
      const share = Math.min(0.4, 0.1 + far) * clear;
      this.beside = {
        x: beside.x + seen.x * beside.size * share, y: beside.y + seen.y * beside.size * share, size: beside.size * seen.size ** (share / 2),
        // Which way up it is nobody can say any more. Most things are upright again soon.
        turn: beside.turn - (this.now.turn + beside.turn) * 0.04,
      };
    }
    tint.keep(tones, this.place, turned && clear > 0);
    if (Math.hypot(this.beside.x, this.beside.y) > SLID || Math.abs(Math.log(this.beside.size)) > SLID / 2) this.settleAt(frame, this.place);
    return seen && seen.sure;
  }

  /** Holds on to the points that are in a place now. */
  private settleAt(frame: Pyramid, place: Place): void {
    this.now = place;
    this.beside = { x: 0, y: 0, size: 1, turn: 0 };
    this.look = view(frame, place);
    this.trust = known(this.look);
    this.hidden.fill(0);
  }

  private step(frame: Pyramid): Place | null {
    const { now, speed, before, look } = this;
    // What lies in front goes on over its edge in the next moment, so the spots beside it do not count either.
    const trust = lowest(this.trust);
    const free = Math.min(now.width, now.height) >= TINY;
    const step = moveOf(before, frame, now, { guess: speed, trust });
    const solid = (step?.sure ?? 0) >= 0.35;
    const guess = step && step.sure > 0.15 ? carried(now, step.move) : { ...now, x: now.x + speed.x, y: now.y + speed.y };
    const start = solid ? guess : settle(look, trust, frame, guess, { free: false, coarse: 2 }).place;
    const found = settle(look, trust, frame, start, { free });
    if (found.likeness < (solid ? 0.45 : 0.75) || (!solid && Math.abs(Math.log(found.place.width / now.width)) > 0.08)) return this.lose(frame, guess);
    // The points are right about one step, only a little less so every time. That little is all there is to put right.
    let place = solid ? towards(guess, found.place, 1) : found.place;
    // The first look is the only one that never wanders off. It pulls gently, so that nothing jumps when it fits again.
    const back = settle(this.first, trust, frame, place, { free });
    const fits = back.likeness > SAME ? back.share / (1 - hiddenShare(this.hidden)) : 0;
    this.turned = fits < (this.turned ? BACK : TURNED);
    if (!this.turned) place = towards(place, back.place, Math.min(1, (back.likeness - SAME) / 0.1) / 2);
    // Without points that agree, more of it has to look like itself.
    if (this.remember(settle(look, trust, frame, place, { held: true }).seen, frame, place) < (solid ? 0.3 : 0.5)) return this.lose(frame, guess);
    this.speed = { x: place.x - now.x, y: place.y - now.y };
    this.before = frame;
    this.now = place;
    return inPicture(frame[0]!, place) < 0.05 ? this.lose(frame, place) : place;
  }

  /** Takes in what it looks like now, and says which share of it is still there. */
  private remember(seen: View, frame: Pyramid, place: Place): number {
    const { look, trust, hidden } = this;
    const known = look.filter((v) => !Number.isNaN(v));
    const mean = known.reduce((sum, v) => sum + v, 0) / known.length;
    const contrast = Math.sqrt(known.reduce((sum, v) => sum + (v - mean) ** 2, 0) / known.length) || 1;
    // A single spot of something else can be as bright by chance. A patch of them is not.
    const miss = evened(seen.map((v, i) => Math.abs(v - look[i]!) / contrast));
    const unlike = Math.min(0.9, Math.max(UNLIKE, this.usual * GRAIN));
    const changed = miss.map((v) => Number(v >= unlike));
    const own = this.stillPartOf(frame, place, changed);
    let [sum, like, all] = [0, 0, 0];
    seen.forEach((v, i) => {
      if (Number.isNaN(v)) return;
      if (Number.isNaN(look[i]!)) look[i] = v;
      else {
        if (!changed[i]) hidden[i] = 0;
        if (!changed[i] || own[i]) look[i]! += (v - look[i]!) * 0.12;
        trust[i] = changed[i] ? trust[i]! * 0.7 : Math.min(1, trust[i]! + 0.1);
      }
      sum += trust[i]!;
      like += 1 - changed[i]!;
      all++;
    });
    if (like > all * 0.7) this.usual += (miss.filter((v, i) => trust[i]! > 0.9 && !Number.isNaN(v)).sort()[Math.floor(like / 2)]! - this.usual || 0) * 0.1;
    // Something quick covers it faster than trust can fade.
    return all ? Math.min(sum, like) / all : 0;
  }

  /**
   * Spots that look different by now and still belong to it, because the points in them went the same way: a head that was
   * turned, or a shadow. What lies in front went another way, and where there is nothing to hold on to nobody knows.
   */
  private stillPartOf(frame: Pyramid, place: Place, changed: Float32Array): Uint8Array {
    const { before, now, hidden } = this;
    const own = new Uint8Array(SPOTS.length);
    const points = pointsIn(before, now, (spot) => changed[spot] === 1, 24);
    if (!points.length) return own;
    const step = between(now, place);
    const off = Math.max(0.2, Math.min(0.6, Math.hypot(place.x - now.x, place.y - now.y) * 0.4));
    const [c, s] = [Math.cos(now.turn), Math.sin(now.turn)];
    const reach = Math.max(6, Math.min(now.width, now.height) * 0.12);
    flow(before, frame, points, (p) => moved(step, p)).forEach((to, i) => {
      if (!to) return;
      const { x, y } = points[i]!;
      const wanted = moved(step, { x, y });
      const list = Math.hypot(to.x - wanted.x, to.y - wanted.y) < off ? own : hidden;
      for (let dy = -reach; dy <= reach; dy += 2) {
        for (let dx = -reach; dx <= reach; dx += 2) {
          const spot = spotUnder(now, c, s, x + dx, y + dy);
          if (spot >= 0 && changed[spot]) list[spot] = 1;
        }
      }
    });
    return own.map((v, i) => (hidden[i] ? 0 : v));
  }

  private lose(frame: Pyramid, guess: Place): null {
    this.lost = inPicture(frame[0]!, guess) < 0.75 ? 'left' : 'covered';
    return null;
  }

  /**
   * What is lost is not gone at once. On its way out it keeps its speed until nothing of it is left in the picture. Behind
   * something else it goes on for a moment, or the last of it would come out from under a blur.
   */
  leaving(frames: number): Place[] {
    const { heading: speed, before, place: now } = this;
    const at = (i: number): Place => ({ ...now, x: now.x + speed.x * i, y: now.y + speed.y * i });
    if (this.lost === 'covered') return Array.from({ length: Math.min(frames, BEHIND) }, (_, i) => at(i + 1));
    if (Math.hypot(speed.x, speed.y) < 0.2) return [];
    const out: Place[] = [];
    for (let i = 1; i <= frames; i++) {
      if (!inPicture(before[0]!, at(i))) return out;
      out.push(at(i));
    }
    // Not gone in time: it is not leaving after all.
    return [];
  }
}

/** Frames until what was half covered is most likely covered altogether. */
export const BEHIND = 12;

/** From this many contrasts on a patch no longer looks like itself, or from this many times what grain and noise make of it. */
const UNLIKE = 0.5;
const GRAIN = 2.5;

const known = (seen: View): Float32Array => seen.map((v) => (Number.isNaN(v) ? 0 : 1));

/** The average of every spot and those around it. What is not known does not count. */
const evened = (values: Float32Array): Float32Array => values.map((_, i) => {
  let [sum, count] = [0, 0];
  for (const spot of NEAR[i]!) {
    const v = values[spot]!;
    if (Number.isNaN(v)) continue;
    sum += v;
    count++;
  }
  return count ? sum / count : NaN;
});

const hiddenShare = (hidden: Uint8Array): number => SPOTS.reduce((sum, { weight }, i) => sum + (hidden[i] ? weight : 0), 0) / WHOLE;

/** The lowest of every spot and those around it. */
const lowest = (values: Float32Array): Float32Array => values.map((v, i) => {
  let low = v;
  for (const spot of NEAR[i]!) if (values[spot]! < low) low = values[spot]!;
  return low;
});

/** The movement that takes one place to the other. */
export function between(from: Place, to: Place): Move {
  const [size, turn] = [Math.sqrt((to.width * to.height) / (from.width * from.height)), to.turn - from.turn];
  const [a, b] = [size * Math.cos(turn), size * Math.sin(turn)];
  return { a, b, x: to.x - a * from.x + b * from.y, y: to.y - b * from.x - a * from.y };
}

/** Goes from one place to another by a share of the way, but in one frame never further than small errors can be. */
function towards(from: Place, to: Place, share: number): Place {
  const size = Math.min(from.width, from.height);
  const [dx, dy] = [(to.x - from.x) * share, (to.y - from.y) * share];
  const short = Math.min(1, (0.3 + size * 0.006) / (Math.hypot(dx, dy) || 1));
  const larger = Math.exp(limited(Math.log(to.width / from.width) * share, 0.006));
  return { x: from.x + dx * short, y: from.y + dy * short, width: from.width * larger, height: from.height * larger, turn: from.turn + limited((to.turn - from.turn) * share, 0.01) };
}
