/** Follows something flat through a film until it ends, and writes down where it was out of sight. */
import type { Quad, Range } from '@cutroom/core';
import type { Frame, Loss } from './chase';
import { GONE, Plane, shareInside } from './plane';

export interface FlatLook {
  t: number;
  quad: Quad;
}

export interface Flat {
  /** Unbroken stretches, in the order in which the frames came. */
  runs: FlatLook[][];
  lost: Loss[];
  /** Where it was only guessed for a moment, because too little of it could be seen. */
  unsure: Range[];
}

/** Frames it may go on unseen. A hand that passes in front is gone by then. */
const UNSEEN = 14;
/** Frames in which a guess is as good as a look. */
const BLINK = 4;
/** After it was found again it has to stay for so many frames before that counts. */
const CONFIRMED = 4;
/** Seconds after which nobody looks for it any more. */
const PATIENCE = 4;

const between = (a: Quad, b: Quad, p: number): Quad => a.map(([x, y], i) => [x + (b[i]![0] - x) * p, y + (b[i]![1] - y) * p]) as unknown as Quad;

export async function followFlat(frames: AsyncIterable<Frame>, quad: Quad, canStart: (frame: Frame) => void = () => {}): Promise<Flat> {
  const [runs, lost, unsure]: [FlatLook[][], Loss[], Range[]] = [[], [], []];
  let plane: Plane | undefined;
  /** Frames since it was last seen for certain. */
  let guesses: FlatLook[] = [];
  let gone: { loss: Loss; again: FlatLook[]; frames: number } | undefined;

  /** What lay between two looks went from one to the other, whatever was guessed. */
  const bridge = (to: FlatLook) => {
    const run = runs[runs.length - 1]!;
    const from = run[run.length - 1]!;
    run.push(...guesses.map(({ t }) => ({ t, quad: between(from.quad, to.quad, (t - from.t) / (to.t - from.t)) })), to);
    if (guesses.length > BLINK) unsure.push({ start: Math.min(guesses[0]!.t, to.t), end: Math.max(guesses[0]!.t, to.t) });
    guesses = [];
  };

  for await (const frame of frames) {
    const { t, picture, cut } = frame;
    if (!plane) {
      canStart(frame);
      plane = new Plane(picture, quad);
      runs.push([{ t, quad }]);
      continue;
    }
    const { width, height } = picture[0]!;
    // What is gone for longer is only looked for now and then, until it seems to be back.
    if (gone && !gone.again.length && gone.frames++ % 3 && Math.abs(t - gone.loss.t) <= PATIENCE) continue;
    const look = cut === 'sure' && !gone ? null : plane.next(picture);
    if (gone) {
      if (look?.sure) gone.again.push({ t, quad: look.quad });
      else gone.again = [];
      if (gone.again.length >= CONFIRMED) {
        gone.loss.back = gone.again[0]!.t;
        runs.push(gone.again);
        gone = undefined;
      } else if (Math.abs(t - gone.loss.t) > PATIENCE) break;
      continue;
    }
    if (look?.sure) bridge({ t, quad: look.quad });
    else {
      guesses.push({ t, quad: look?.quad ?? quad });
      const away = look !== null && shareInside(look.quad, width, height) < GONE;
      if (!look || away || cut || guesses.length > UNSEEN) {
        const loss: Loss = { t: guesses[0]!.t, why: !look || cut ? 'cut' : away ? 'left' : 'covered' };
        // What leaves the picture goes out all the way. Behind anything else nobody can say where it is.
        if (away) runs[runs.length - 1]!.push(...guesses);
        guesses = [];
        lost.push(loss);
        gone = { loss, again: [], frames: 0 };
        if (away) loss.t = t;
      }
    }
  }
  if (guesses.length) lost.push({ t: guesses[0]!.t, why: 'covered' });
  return { runs, lost, unsure };
}
