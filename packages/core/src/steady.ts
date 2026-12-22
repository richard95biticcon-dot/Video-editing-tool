/**
 * Takes the shake out of a shot. What the camera did is smoothed, and every frame is moved and turned by the difference
 * between the two, a little closer so that no edge shows. All of it belongs to moments of the file, so trimming, splitting,
 * reversing and changing the speed leave it right.
 */
import type { Range } from './transcripts';
import type { Clip, ShakeTrack } from './types';

/** How one frame is shown: moved by fractions of its width and height, turned in degrees clockwise around its centre, then enlarged. */
export interface Correction {
  x: number;
  y: number;
  turn: number;
  zoom: number;
}

type Moves = Pick<ShakeTrack, 'x' | 'y' | 'turn'>;

const PLACE = 1e-5;
const TURN = 1e-3;
/** Further in than this, the picture gets visibly soft and people lose their hair. */
export const STEADY_ZOOM = 1.35;
/** Rounded times of a frame may lie this far apart in the file and in its proxy. */
const SAME = 1e-3;

/** Packs what was measured: movement in fractions of the picture and degrees. */
export function packShake(aspect: number, frames: readonly { t: number; x: number; y: number; turn: number; cut?: boolean }[]): ShakeTrack {
  return {
    aspect: Math.round(aspect * 1e4) / 1e4,
    times: frames.map((f) => Math.round(f.t * 1e4) / 1e4),
    x: frames.map((f) => Math.round(f.x / PLACE)),
    y: frames.map((f) => Math.round(f.y / PLACE)),
    turn: frames.map((f) => Math.round(f.turn / TURN)),
    cuts: frames.flatMap((f, i) => (f.cut && i ? [i] : [])),
  };
}

/** Seconds over which the path is evened out. Half strength keeps the way a person walks with the camera, full strength is close to a tripod. */
const spread = (strength: number): number => 1.6 * strength ** 2;

/** Seconds between two frames, as good as it can be told. */
export function frameLength({ times }: Pick<ShakeTrack, 'times'>): number {
  const gaps = times.slice(1).map((t, i) => t - times[i]!).filter((gap) => gap > 0).sort((a, b) => a - b);
  return gaps[gaps.length >> 1] ?? 1 / 30;
}

/** The last frame that began before this moment. That is the one on screen. */
function frameAt(times: readonly number[], time: number): number {
  let lo = 0;
  let hi = times.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (times[mid]! <= time + SAME) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/**
 * How far each frame lies from the smooth path. For a frame this is the average of where its neighbours are, seen from
 * the frame itself, so an hour of small errors before it does not matter. In heights of the picture and radians.
 */
function differences(shake: ShakeTrack, strength: number): Moves {
  const n = shake.times.length;
  const out: Moves = { x: new Array<number>(n).fill(0), y: new Array<number>(n).fill(0), turn: new Array<number>(n).fill(0) };
  const sigma = spread(strength) / frameLength(shake);
  const reach = Math.ceil(sigma * 2.5);
  if (!(sigma > 0.05)) return out;
  const [dx, dy, da] = [shake.x.map((v) => v * PLACE * shake.aspect), shake.y.map((v) => v * PLACE), shake.turn.map((v) => (v * TURN * Math.PI) / 180)];
  const weight = Array.from({ length: reach + 1 }, (_, i) => Math.exp(-(i * i) / (2 * sigma * sigma)));
  // Where the frames before (negative) and after it lie, for one frame at a time.
  const [px, py, pa] = [new Float64Array(2 * reach + 1), new Float64Array(2 * reach + 1), new Float64Array(2 * reach + 1)];
  const edges = [0, ...shake.cuts, n];
  for (let shot = 0; shot < edges.length - 1; shot++) {
    const [first, last] = [edges[shot]!, edges[shot + 1]! - 1];
    for (let k = first; k <= last; k++) {
      const [before, after] = [Math.min(reach, k - first), Math.min(reach, last - k)];
      px[reach] = py[reach] = pa[reach] = 0;
      for (let i = 1; i <= after; i++) {
        const [at, from] = [reach + i, reach + i - 1];
        const [c, s] = [Math.cos(da[k + i]!), Math.sin(da[k + i]!)];
        px[at] = c * px[from]! - s * py[from]! + dx[k + i]!;
        py[at] = s * px[from]! + c * py[from]! + dy[k + i]!;
        pa[at] = pa[from]! + da[k + i]!;
      }
      for (let i = 1; i <= before; i++) {
        const [at, from] = [reach - i, reach - i + 1];
        const [c, s] = [Math.cos(da[k - i + 1]!), Math.sin(da[k - i + 1]!)];
        const [x, y] = [px[from]! - dx[k - i + 1]!, py[from]! - dy[k - i + 1]!];
        px[at] = c * x + s * y;
        py[at] = -s * x + c * y;
        pa[at] = pa[from]! - da[k - i + 1]!;
      }
      // Where the shot ends, its path goes on the way it came. Without that, a pan would swing at both ends.
      const beyond = (list: Float64Array, i: number): number => {
        if (i > after) return 2 * list[reach + after]! - list[reach + Math.max(-before, 2 * after - i)]!;
        if (i < -before) return 2 * list[reach - before]! - list[reach + Math.min(after, -2 * before - i)]!;
        return list[reach + i]!;
      };
      let [x, y, a, total] = [0, 0, 0, weight[0]!];
      for (let i = 1; i <= reach; i++) {
        const w = weight[i]!;
        x += w * (beyond(px, i) + beyond(px, -i));
        y += w * (beyond(py, i) + beyond(py, -i));
        a += w * (beyond(pa, i) + beyond(pa, -i));
        total += 2 * w;
      }
      out.x[k] = x / total;
      out.y[k] = y / total;
      out.turn[k] = a / total;
    }
  }
  return out;
}

// The same shot is asked for on every frame that is drawn, and a strength is tried out by dragging a slider.
const known = new WeakMap<ShakeTrack, Map<number, Moves>>();
function smoothed(shake: ShakeTrack, strength: number): Moves {
  let list = known.get(shake);
  if (!list) known.set(shake, (list = new Map()));
  let moves = list.get(strength);
  if (!moves) {
    if (list.size > 8) list.delete(list.keys().next().value!);
    list.set(strength, (moves = differences(shake, strength)));
  }
  return moves;
}

/** How much closer the picture has to be shown for its edges to stay outside the frame during these seconds of the file. */
export function neededZoom(shake: ShakeTrack, strength: number, { start, end }: Range): number {
  const moves = smoothed(shake, strength);
  const [halfX, halfY] = [shake.aspect / 2, 0.5];
  let zoom = 1;
  for (let i = frameAt(shake.times, start); i < shake.times.length && (shake.times[i]! < end || i === 0); i++) {
    const [c, s] = [Math.cos(moves.turn[i]!), Math.sin(moves.turn[i]!)];
    const [tx, ty] = [c * moves.x[i]! + s * moves.y[i]!, -s * moves.x[i]! + c * moves.y[i]!];
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      const [x, y] = [c * sx * halfX + s * sy * halfY, -s * sx * halfX + c * sy * halfY];
      const [roomX, roomY] = [halfX + Math.sign(x) * tx, halfY + Math.sign(y) * ty];
      zoom = Math.max(zoom, roomX > 0 ? Math.abs(x) / roomX : Infinity, roomY > 0 ? Math.abs(y) / roomY : Infinity);
    }
  }
  return zoom;
}

/** The zoom for a strength, or as much of that strength as fits into the closest view that is allowed. */
export function fitSteady(shake: ShakeTrack, strength: number, used: Range, limit = STEADY_ZOOM): { strength: number; zoom: number } {
  const round = (zoom: number) => Math.ceil(zoom * 1000) / 1000;
  const zoom = neededZoom(shake, strength, used);
  if (zoom <= limit) return { strength, zoom: round(zoom) };
  let [lo, hi] = [0, strength];
  for (let i = 0; i < 10; i++) {
    const mid = (lo + hi) / 2;
    if (neededZoom(shake, mid, used) <= limit) lo = mid;
    else hi = mid;
  }
  const fits = Math.floor(lo * 100) / 100;
  return { strength: fits, zoom: round(neededZoom(shake, fits, used)) };
}

/** How the frame at this moment of the file is shown, or null when the clip is not steadied. */
export function correctionAt({ steady, assetId }: Pick<Clip, 'steady' | 'assetId'>, time: number): Correction | null {
  if (!steady?.enabled || steady.assetId !== assetId || !steady.shake.times.length) return null;
  const { shake, strength, zoom } = steady;
  const moves = smoothed(shake, strength);
  const i = frameAt(shake.times, time);
  return { x: moves.x[i]! / shake.aspect, y: moves.y[i]!, turn: (moves.turn[i]! * 180) / Math.PI, zoom };
}

/** The part of these seconds that was not measured, so that a clip that was made longer can say so. */
export function unmeasured({ times }: ShakeTrack, { start, end }: Range, length = 0.1): boolean {
  return !times.length || start < times[0]! - length || end > times[times.length - 1]! + length;
}

/** Average movement from one frame to the next, in thousandths of the picture's width. What a person feels as shake is what is left after smoothing. */
export function shakiness(shake: ShakeTrack): number {
  const moves = smoothed(shake, 0.5);
  if (moves.x.length < 2) return 0;
  const jumps = moves.x.slice(1).map((x, i) => Math.hypot(x - moves.x[i]!, moves.y[i + 1]! - moves.y[i]!));
  return (jumps.reduce((a, b) => a + b, 0) / jumps.length / shake.aspect) * 1000;
}
