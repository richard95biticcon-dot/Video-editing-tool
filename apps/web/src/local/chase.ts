/**
 * Follows a thing from frame to frame until the film ends. When it is lost behind something, it is looked for again, and
 * where nothing says any more that it is still the same thing, that is written down as well.
 */
import type { Range } from '@cutroom/core';
import type { Pyramid } from './flow';
import type { Tones } from './tint';
import { BEHIND, Tracker, type Lost, type Place } from './tracker';

export interface Frame {
  /** Seconds of the file. They go down when a film is followed backwards. */
  t: number;
  picture: Pyramid;
  tones?: Tones;
  /** Another shot begins with it: for certain, or perhaps, because it looks very different from the one before. */
  cut?: 'sure' | 'maybe';
}

export interface Look {
  t: number;
  place: Place;
}

/** From when on it was out of sight for longer than a moment, why, and when it was found again. */
export interface Loss {
  t: number;
  why: Lost | 'cut';
  back?: number;
}

export interface Chased {
  /** Unbroken stretches, in the order in which the frames came. */
  runs: Look[][];
  lost: Loss[];
  /** Where it may be something else by now. */
  unsure: Range[];
}

/** For so many frames it has to go on after it was found again, or for so many nothing may speak for it, before that counts. */
const CONFIRMED = 4;
const DOUBTFUL = 6;
/** Seconds. What is out of sight for less goes along straight on, so that a blur never blinks. A doubt that is over sooner was none. */
const BLINK = 1;
/** Seconds after which nobody looks for it any more. */
const PATIENCE = 10;

interface Gone {
  loss: Loss;
  /** The frames without it since the last cut. */
  times: number[];
  missed: number;
  /** Its way out. */
  rest: Place[];
  cut: boolean;
  /** It may be this. */
  maybe?: { tracker: Tracker; seen: Look[] };
}

/** Where it must have been in the frames just before it was found again. The first of it is seen a whole length of it earlier. */
function comingOut(times: readonly number[], [first, ...then]: readonly Look[]): Look[] {
  const { place } = first!;
  const last = then[then.length - 1]!.place;
  const [dx, dy] = [(last.x - place.x) / then.length, (last.y - place.y) / then.length];
  const frames = Math.min(2 * BEHIND, Math.ceil(Math.max(place.width, place.height) / Math.hypot(dx, dy)));
  return times.slice(-frames).map((t, i, list) => ({ t, place: { ...place, x: place.x - dx * (list.length - i), y: place.y - dy * (list.length - i) } }));
}

export async function chase(frames: AsyncIterable<Frame>, mark: Place, canStart: (frame: Frame) => void = () => {}): Promise<Chased> {
  const [runs, lost, unsure]: [Look[][], Loss[], Range[]] = [[], [], []];
  let tracker: Tracker | undefined;
  let gone: Gone | undefined;
  let doubt: number[] = [];
  let start = 0;

  /** A flash looks like a cut. Only what is there afterwards without any doubt has not been cut away. */
  const across = ({ picture, tones, cut }: Frame): Place | null => {
    if (cut === 'sure' || tracker!.unsure) return null;
    const on = tracker!.copy();
    const place = on.next(picture, tones);
    if (!place || on.unsure) return null;
    tracker = on;
    return place;
  };

  /** Doubts that somebody has to look into: those that lasted. */
  const settled = (least: number) => {
    const [first, last] = [doubt[0]!, doubt[doubt.length - 1]!];
    if (doubt.length >= DOUBTFUL && Math.abs(last - first) >= least) unsure.push({ start: Math.min(first, last), end: Math.max(first, last) });
    doubt = [];
  };

  /** What was found for a few frames is it. */
  const found = (now: Gone, { tracker: again, seen }: NonNullable<Gone['maybe']>) => {
    const { loss, times, cut } = now;
    const back = seen[0]!.t;
    const blinked = !cut && Math.abs(back - loss.t) < BLINK;
    const fresh = blinked ? seen : [...comingOut(times, seen), ...seen];
    const run = runs[runs.length - 1]!;
    while ((run[run.length - 1]!.t - fresh[0]!.t) * (back - start) >= 0) run.pop();
    if (blinked) run.push(...fresh);
    else runs.push(fresh);
    if (blinked) lost.pop();
    else loss.back = back;
    [tracker, gone] = [again, undefined];
  };

  for await (const frame of frames) {
    const { t, picture, tones, cut } = frame;
    if (!tracker) {
      canStart(frame);
      tracker = new Tracker(picture, mark, tones);
      start = t;
      runs.push([{ t, place: mark }]);
      continue;
    }
    if (!gone) {
      const place = cut ? across(frame) : tracker.next(picture, tones);
      if (place) {
        runs[runs.length - 1]!.push({ t, place });
        if (tracker.unsure) doubt.push(t);
        else settled(BLINK);
        continue;
      }
      const loss: Loss = { t, why: cut ? 'cut' : tracker.lost! };
      lost.push(loss);
      settled(BLINK);
      gone = { loss, times: [], missed: 0, rest: tracker.leaving(60), cut: false };
    }
    if (Math.abs(t - gone.loss.t) > PATIENCE) break;
    // Nothing goes on into another shot.
    if (cut) Object.assign(gone, { times: [], rest: [], cut: true, maybe: undefined });
    const next = gone.rest.shift();
    if (next) runs[runs.length - 1]!.push({ t, place: next });
    gone.missed++;
    const { maybe } = gone;
    if (maybe) {
      const place = maybe.tracker.next(picture, tones);
      if (place) maybe.seen.push({ t, place });
      else gone.maybe = undefined;
      if (maybe.seen.length === CONFIRMED) found(gone, maybe);
    } else if (gone.missed % 2 || cut) {
      const again = tracker.find(picture, gone.missed, tones, gone.cut);
      if (again) gone.maybe = { tracker: again, seen: [{ t, place: again.place }] };
    }
    if (!gone?.maybe) gone?.times.push(t);
  }
  settled(0);
  return { runs, lost, unsure };
}
