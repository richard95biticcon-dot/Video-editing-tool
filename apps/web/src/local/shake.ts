/** Measures what the camera did: how the picture as a whole moved from one frame to the next. */
import { agree, corners, flow, moved, type Pair, type Point, type Pyramid } from './flow';

/** Fractions of the picture's width and height, and degrees clockwise around its centre. */
export interface Step {
  x: number;
  y: number;
  turn: number;
}

const MOST = 90;
/** Pixels that points may lie beside the common movement. */
const TOLERANCE = 0.9;
const still: Step = { x: 0, y: 0, turn: 0 };

export class ShakeMeter {
  private before: Pyramid | undefined;
  /** Points of the background, as far as that is known. */
  private held: Point[] = [];

  /** How the picture moved since the last frame. After a cut nothing has moved. */
  next(frame: Pyramid, cut = false): Step {
    const { before } = this;
    this.before = frame;
    if (!before || cut) {
      this.held = [];
      return still;
    }
    const { width, height } = frame[0]!;
    const apart = Math.sqrt((width * height) / MOST) * 0.8;
    const known = this.held.length;
    // The strongest points alone would all lie on one patterned shirt.
    const half = before[1] ?? before[0]!;
    const scale = width / half.width;
    const fresh = corners(half, { most: MOST - known, apart: apart / scale, taken: this.held.map((p) => ({ x: p.x / scale, y: p.y / scale })) });
    const points = [...this.held, ...fresh.map((p) => ({ x: p.x * scale, y: p.y * scale }))];
    const went = flow(before, frame, points);
    const pairsOf = (from: number, to: number): Pair[] => points.slice(from, to).flatMap((p, i) => (went[from + i] ? [{ from: p, to: went[from + i]! }] : []));
    const all = pairsOf(0, points.length);
    // When somebody walks through the picture, most points may be theirs for a while. The ones that were background stay it.
    const old = agree(pairsOf(0, known), TOLERANCE);
    const found = old && old.pairs.length >= Math.max(12, known * 0.4) ? old : agree(all, TOLERANCE);
    if (!found || found.pairs.length < Math.max(6, all.length * 0.2)) {
      this.held = [];
      return still;
    }
    const { move } = found;
    this.held = all.filter(({ from, to }) => {
      const p = moved(move, from);
      return Math.hypot(p.x - to.x, p.y - to.y) < TOLERANCE;
    }).map(({ to }) => to);
    const middle = { x: (width - 1) / 2, y: (height - 1) / 2 };
    const now = moved(move, middle);
    return { x: (now.x - middle.x) / width, y: (now.y - middle.y) / height, turn: (Math.atan2(move.b, move.a) * 180) / Math.PI };
  }
}
