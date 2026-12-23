/**
 * Goes along with the outline of a thing through a film. Whatever finds the outline in one picture takes seconds, so it only looks where it has to:
 * the outline moves on with the thing by the colours inside and around it, and where a look differs from that, or the thing itself looks different
 * than before, there are more looks in between.
 */
import { FAR, fitTo, NEAR, Palette } from './fit';
import { moved } from './flow';
import type { CutPoint } from './index';
import type { Mask } from './object';
import { apart, areaOf, insideOf, openSides, outlineOf, Shape, withRoom, type Area, type Outline } from './outline';
import type { Picture } from './pixels';
import { dotAt, dotsOf, leanOf, nearStrange, portraitOf, shareOf, strangeIn, type Portrait } from './portrait';
import { between, type Place } from './tracker';

/** From this much of a difference on what was expected was wrong, and from this much on the look may be. */
const [WRONG, DOUBTFUL] = [0.06, 0.25];
/** From this much of it looking different on something is going on, and from this much on it has turned. */
const [STRANGE, TURNED] = [0.025, 0.6];
/** Places in it that whoever looks is shown, and the room around it as a share of its size. */
const [CLICKS, ROOM] = [3, 0.18];
/** Frames between two looks below which there is none in between when nothing is going on. */
const LEAST = 6;
/** Seconds from one look to the next: at the start, and the shortest and the longest. */
const [STEP, SHORTEST, LONGEST] = [0.5, 0.25, 1.5];
/** Seconds that the next look waits for something to be gone that passes in front of it. */
const PASSING = 0.75;
/** Looks for every second, on average, where something is going on all the time. */
const MOST = 10;
/** Pixels around the thing whose colours count as those of its surroundings. */
const AROUND = 40;
/** Beyond a whole picture nobody knows how it goes on. */
const WHOLE = [true, true, true, true] as const;

export interface Eyes {
  width: number;
  height: number;
  /** The frames of a stretch in small, both ends included. */
  read(from: number, to: number): Promise<Picture[]>;
  /** What belongs to the thing in a part of a frame. Clicks are pixels of the small picture. */
  look(frame: number, area: Area, clicks: readonly CutPoint[]): Promise<Mask>;
}

/** What is known before it begins. */
export interface Way {
  /** Roughly where it is in every frame, and null where the tracker does not know. */
  places: readonly (Place | null)[];
  /** The frames with which another shot begins, seen from where it comes from. */
  cuts: ReadonlySet<number>;
  fps: number;
  /** The frame in which a person clicked on it, and where, in pixels of the small picture. */
  first: number;
  clicks: readonly CutPoint[];
}

interface Look {
  outline: Outline;
  palette: Palette;
  portrait: Portrait;
  /** The dots of the portrait that belong to it. */
  own: Uint8Array;
}

interface Expected {
  shape: Shape;
  place: Place;
  /** How likely a pixel of the picture is a part of it, by its colour. */
  belongs: (pixel: number) => number;
}

/** Where something is after it went the way another went. */
function along(place: Place, from: Place, to: Place): Place {
  const way = between(from, to);
  const larger = Math.hypot(way.a, way.b);
  return { ...moved(way, place), width: place.width * larger, height: place.height * larger, turn: place.turn + Math.atan2(way.b, way.a) };
}

/** `share` of what leads from one place to another, on top of a third. */
function corrected(place: Place, from: Place, to: Place, share: number): Place {
  const larger = Math.pow(Math.sqrt((to.width * to.height) / (from.width * from.height)), share);
  return { x: place.x + (to.x - from.x) * share, y: place.y + (to.y - from.y) * share, width: place.width * larger, height: place.height * larger, turn: place.turn + (to.turn - from.turn) * share };
}

/** Whether the colours of a picture speak for what was seen in it rather than for what was expected, where the two differ. */
const bearOut = (seen: Float32Array, guess: Float32Array, belongs: (pixel: number) => number): boolean => seen.reduce((sum, v, k) => (v === guess[k] ? sum : sum + (v - guess[k]!) * (belongs(k) - 0.5)), 0) > 0;

/**
 * The frames that each of these, in which somebody clicked on the thing, speaks for: up to the cut between it and the next one, or else halfway there.
 * `shots` are the frames with which another shot begins.
 */
export function reaches(frames: readonly number[], count: number, shots: readonly number[]): [from: number, to: number][] {
  const starts = frames.map((frame, k) => (k ? (shots.find((i) => i > frames[k - 1]! && i <= frame) ?? Math.ceil((frames[k - 1]! + frame) / 2)) : 0));
  return starts.map((from, k) => [from, (starts[k + 1] ?? count) - 1]);
}

export class Following {
  private readonly looks = new Map<number, Look>();
  private readonly places: (Place | null)[];

  constructor(private readonly eyes: Eyes, private readonly way: Way) {
    this.places = way.places.map(() => null);
  }

  /** The closest looks before and after a frame. At the ends that is the same one twice. */
  private around(i: number): [number, number] {
    let [before, after] = [-Infinity, Infinity];
    for (const k of this.looks.keys()) {
      if (k <= i && k > before) before = k;
      if (k >= i && k < after) after = k;
    }
    return [before === -Infinity ? after : before, after === Infinity ? before : after];
  }

  /** How it should look in a frame, by the looks around it and the colours of the picture. */
  private expected(i: number, picture: Picture): Expected | null {
    const place = this.places[i];
    if (!place) return null;
    const [before, after] = this.around(i);
    const [one, other] = [this.looks.get(before)!, this.looks.get(after)!];
    const [a, b] = [one.palette.in(picture), other.palette.in(picture)];
    const share = after > before ? (i - before) / (after - before) : 0;
    if (!share || share === 1) return { shape: new Shape([(share ? other : one).outline]), belongs: share ? b : a, place };
    const shape = new Shape([one.outline, other.outline], leanOf(portraitOf(picture, place), one.portrait, other.portrait, one.own.map((v, k) => v | other.own[k]!), share));
    const belongs = (k: number) => a(k) * (1 - share) + b(k) * share;
    return { shape, belongs, place: this.near(i, picture, shape, place, belongs) };
  }

  /** Where exactly it is, close to a place. Something else that has its colours says nothing about that. */
  private near(i: number, picture: Picture, shape: Shape, place: Place, belongs: (pixel: number) => number): Place {
    const { width, height } = this.eyes;
    const { dots, share } = this.strange(i, picture, place);
    const vague = share > STRANGE && share < TURNED ? nearStrange(dots) : null;
    return fitTo(shape, place, vague ? (k) => (vague[dotAt(place, k % width, Math.floor(k / width))] ? 0.5 : belongs(k)) : belongs, width, height, NEAR);
  }

  /** What it covers in a frame, 0..1 for every pixel of the small picture. */
  mask(i: number, picture: Picture): Float32Array | null {
    const now = this.expected(i, picture);
    return now && now.shape.mask(now.place, this.eyes.width, this.eyes.height);
  }

  private keep(i: number, outline: Outline, picture: Picture): void {
    const { place } = outline;
    const shape = new Shape([outline]);
    const depth = shape.at(place);
    this.places[i] = place;
    this.looks.set(i, { outline, palette: new Palette(picture, shape.grid(place, 0, 0, 1, this.eyes.width, this.eyes.height), AROUND), portrait: portraitOf(picture, place), own: dotsOf(place, (x, y) => depth(x, y) > 0) });
  }

  /** The dots of its portrait that look different than in the looks around a frame, and how much of it that is. */
  private strange(i: number, picture: Picture, place: Place): { dots: Uint8Array; share: number } {
    const [a, b] = this.around(i).map((k) => this.looks.get(k)!) as [Look, Look];
    const own = a.own.map((v, k) => v | b.own[k]!);
    const dots = strangeIn(portraitOf(picture, place), a === b ? [a.portrait] : [a.portrait, b.portrait], own);
    return { dots, share: shareOf(dots, own) };
  }

  /** Looks at a frame and says how far what was expected was off, or null when nothing of it is to be seen there. */
  private async check(i: number, picture: Picture): Promise<number | null> {
    const { eyes: { width, height }, way: { first, clicks } } = this;
    const { shape, place, belongs } = this.expected(i, picture)!;
    const guess = shape.mask(place, width, height);
    const box = areaOf(guess, width, height);
    // Only places that look like the thing are shown: something may be passing in front of it.
    const strange = this.strange(i, picture, place);
    const sure = guess.map((v, k) => (v > 0.5 && belongs(k) > 0.5 && !strange.dots[dotAt(place, k % width, Math.floor(k / width))] ? 1 : 0));
    const inside = insideOf(sure, width, height, CLICKS).map((p) => ({ ...p, keep: true }));
    if (!box || !inside.length) {
      this.places[i] = null;
      return null;
    }
    // What the person said goes along with it. One click alone says no more than those inside.
    const own = clicks.length < 2 ? [] : clicks.map((p) => ({ ...moved(between(this.places[first]!, place), p), keep: p.keep })).filter(({ x, y, keep }) => {
      const at = Math.round(y) * width + Math.round(x);
      return x > 0 && y > 0 && x < width - 1 && y < height - 1 && (keep ? sure[at]! > 0 : guess[at]! < 0.5);
    });
    const area = withRoom(box, ROOM, 12, width, height);
    const look = async (some: readonly CutPoint[]) => {
      const outline = outlineOf(await this.eyes.look(i, area, some), area, openSides(area, width, height), place);
      const mask = new Shape([outline]).mask(place, width, height);
      // Half a pixel all around it says nothing, however small the thing is.
      return { outline, mask, off: Math.max(0, apart(guess, mask) - 2 / Math.sqrt(box.width * box.height)) };
    };
    let seen = await look([...inside, ...own]);
    const doubtful = () => seen.off > DOUBTFUL + strange.share;
    // One click may have been beside it, which brings in something else as well. The deepest one is the safest.
    if (doubtful() && inside.length > 1) {
      const again = await look([inside[0]!, ...own.filter(({ keep }) => !keep)]);
      if (again.off < seen.off) seen = again;
    }
    // Sometimes a look sees only a part of it, or nothing at all, while its colours are there as before.
    if (doubtful() && !bearOut(seen.mask, guess, belongs)) {
      this.keep(i, outlineOf({ width, height, data: guess }, { x: -0.5, y: -0.5, width, height }, WHOLE, place), picture);
      return 1;
    }
    this.keep(i, { ...seen.outline, place: fitTo(shape, place, (k) => seen.mask[k]!, width, height, seen.off > WRONG ? FAR : NEAR) }, picture);
    return seen.off;
  }

  /**
   * Goes from a look to another frame, later or earlier, with as many looks as that takes. While something passes in front of the thing there it goes
   * on, up to the frame `latest`. Says where it got to and how far what was expected there was off, or null when it is not there.
   */
  private async on(start: number, goal: number, latest = goal): Promise<{ end: number; off: number | null }> {
    const { eyes: { width, height, read }, way: { places: chased, fps }, places } = this;
    const step = start < goal ? 1 : -1;
    const pictures = new Map<number, Picture>();
    const load = async (from: number, to: number) => (await read(Math.min(from, to), Math.max(from, to))).forEach((p, k) => pictures.set(Math.min(from, to) + k, p));
    const picture = (i: number) => pictures.get(i)!;
    const { outline, palette } = this.looks.get(start)!;
    const shape = new Shape([outline]);
    const carry = (i: number) => {
      const [last, before, now] = [places[i - step]!, chased[i - step], chased[i]];
      const belongs = palette.in(picture(i));
      places[i] = before && now ? this.near(i, picture(i), shape, along(last, before, now), belongs) : fitTo(shape, last, belongs, width, height, FAR);
    };
    const covered = (i: number, place: Place) => this.strange(i, picture(i), place).share > STRANGE;

    await load(start, goal);
    for (let i = start + step; i !== goal + step; i += step) carry(i);
    let end = goal;
    if (latest !== goal && covered(goal, places[goal]!)) {
      await load(goal, latest);
      const hop = Math.max(1, Math.round(fps / 10)) * step;
      let free = goal + hop;
      while ((latest - free) * step >= 0 && covered(free, along(places[goal]!, chased[goal]!, chased[free]!))) free += hop;
      // When it looks different for longer than that, it turned.
      if ((latest - free) * step >= 0) while (end !== free) carry((end += step));
    }
    const [first, last] = [Math.min(start, end), Math.max(start, end)];
    const carried = places[end]!;
    const off = await this.check(end, picture(end));
    if (!chased[end] && (off === null || off > DOUBTFUL)) {
      // Colours alone took it somewhere else.
      this.looks.delete(end);
      for (let i = start + step; i !== end + step; i += step) if (!chased[i]) places[i] = null;
      return { end, off: null };
    }
    // What the look says about the last place goes for those on the way there as well, the more the closer they are.
    if (off !== null) for (let i = start + step; i !== end; i += step) places[i] = corrected(places[i]!, carried, places[end]!, (i - start) / (end - start));

    /** Stretches between two looks in which there may be something to see, with the frame to look at and how much it matters. */
    const open: { a: number; b: number; at: number; matters: number }[] = [];
    const add = (a: number, b: number, wrong: number) => {
      let [at, most] = [0, STRANGE];
      for (let i = a + 1; i < b; i++) {
        const now = this.expected(i, picture(i));
        if (!now) continue;
        places[i] = now.place;
        const { share } = this.strange(i, picture(i), now.place);
        if (share > most) [at, most] = [i, share];
      }
      if (at) open.push({ a, b, at, matters: Math.max(most, wrong) });
      else if (wrong >= WRONG && b - a >= LEAST) open.push({ a, b, at: Math.round((a + b) / 2), matters: wrong });
    };
    add(first, last, 1);
    for (let left = Math.ceil((MOST * (last - first)) / fps); left > 0 && open.length; ) {
      open.sort((p, q) => p.matters - q.matters);
      const { a, b, at } = open.pop()!;
      if (!places[at]) continue;
      const wrong = await this.check(at, picture(at));
      if (wrong !== null) left--;
      add(a, at, wrong ?? 0);
      add(at, b, wrong ?? 0);
    }
    return { end, off };
  }

  /** The next frame in which it is to be seen again after it was out of sight, where the tracker has it. */
  private async again(from: number, lost: number, step: number): Promise<number | null> {
    const { eyes: { width, height, read }, way: { places: chased, fps }, places } = this;
    const { outline, palette } = this.looks.get(from)!;
    const pause = Math.max(1, Math.round(SHORTEST * fps));
    for (let i = lost, wait = 0; i >= 0 && i < chased.length; i += step, wait--) {
      if (!chased[i] || (chased[i - step] && wait > 0)) continue;
      const [picture] = await read(i, i);
      places[i] = fitTo(new Shape([outline]), chased[from] ? along(places[from]!, chased[from]!, chased[i]!) : chased[i]!, palette.in(picture!), width, height, FAR);
      if ((await this.check(i, picture!)) === null) {
        wait = pause;
        continue;
      }
      // It may have come out a little earlier.
      let out = i;
      while (out !== lost && chased[out - step]) out -= step;
      if (out !== i) await this.on(i, out);
      return i;
    }
    return null;
  }

  /** From the frame in which a person clicked on it to both ends. `seen` is what lies there under the clicks, in the whole picture. */
  async go(seen: Mask, told: (share: number) => void): Promise<void> {
    const { eyes: { width, height, read }, way: { places: chased, cuts, fps, first } } = this;
    const [picture] = await read(first, first);
    this.keep(first, outlineOf(seen, { x: -0.5, y: -0.5, width, height }, WHOLE, chased[first]!), picture!);
    for (const step of [1, -1]) {
      const end = step > 0 ? chased.length - 1 : 0;
      const before = step > 0 ? 0 : chased.length - 1 - first;
      let seconds = STEP;
      for (let from: number | null = first; from !== null && from !== end; ) {
        // As far as the tracker has it, and further by the colours: a plain thing gives a tracker little to hold on to.
        const start: number = from;
        const held = Boolean(chased[start + step]);
        const far = (most: number): number => {
          let to = start;
          while (to !== end && Math.abs(to - start) < most && !cuts.has(to + step) && Boolean(chased[to + step]) === held) to += step;
          return to;
        };
        const goal = far(Math.max(1, Math.round(seconds * fps)));
        const { end: to, off } = goal === start ? { end: goal, off: null } : await this.on(start, goal, held ? far(Math.round((seconds + PASSING) * fps)) : goal);
        if (off === null && !held && seconds > SHORTEST) {
          seconds = SHORTEST;
          continue;
        }
        from = off === null ? await this.again(start, to + step, step) : to;
        seconds = off === null ? STEP : off < WRONG ? Math.min(LONGEST, seconds * 2) : off > DOUBTFUL ? Math.max(SHORTEST, seconds / 2) : seconds;
        told((before + Math.abs((from ?? end) - first)) / chased.length);
      }
    }
  }
}
