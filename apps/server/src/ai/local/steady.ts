/**
 * Takes the beating of lamps out of footage. A camera reads its picture line by line, so the light of a lamp that flickers with the mains shows as
 * bands that wander through the picture, or as a pulse of the whole of it when the lines are read quickly.
 */

/** Small pictures are enough to see it: this many values along each side. */
export const GRID = 64;

export interface Steady {
  /** The lines of a sensor lie across a picture that was filmed upright. */
  along: 'rows' | 'columns';
  /** For every picture and each of the GRID lines: how many times lighter it has to become. */
  gains: Float32Array[];
}

/** Values darker or lighter than these say nothing about the light: they are black, or clipped. */
const [DARK, BRIGHT] = [24, 228];
/** The share of a line that has to be usable. */
const ENOUGH = 0.15;
/** Lamps change all of a line in the same way. When this much of the picture changes differently, it is another shot. */
const [DIFFERENT, NEW_SHOT] = [0.25, 0.4];
/** Slower changes than about a second belong to the footage: a cloud, a door, the camera getting used to the light. */
const SLOW_SECONDS = 0.5;
/** The least change of the whole light, as a logarithm, that counts as another light. */
const STEP = 0.1;
/** Neighbouring lines are lit alike. In lines. */
const SPREAD = 1.3;
/** Most that a line is changed by, as a logarithm: 1.65 times. */
const MOST = 0.5;

const LIGHT = Float32Array.from({ length: 256 }, (_, v) => Math.log(Math.max(3, v - 16) / 219));

function median(values: Float32Array, count: number): number {
  const sorted = values.subarray(0, count).sort();
  return count % 2 ? sorted[count >> 1]! : (sorted[count / 2 - 1]! + sorted[count / 2]!) / 2;
}

const bell = (sigma: number): Float32Array => {
  const reach = Math.ceil(sigma * 3);
  const weights = Float32Array.from({ length: reach * 2 + 1 }, (_, i) => Math.exp(-0.5 * ((i - reach) / sigma) ** 2));
  const sum = weights.reduce((a, b) => a + b, 0);
  return weights.map((w) => w / sum);
};

/** Fills lines that could not be judged from the ones beside them. */
function fillGaps(line: Float32Array): void {
  const known = [...line.keys()].filter((i) => !Number.isNaN(line[i]!));
  if (known.length === line.length) return;
  if (!known.length) return void line.fill(0);
  let next = 0;
  for (let i = 0; i < line.length; i++) {
    while (next < known.length && known[next]! < i) next++;
    const [a, b] = [known[next - 1] ?? known[next]!, known[next] ?? known[next - 1]!];
    if (Number.isNaN(line[i]!)) line[i] = a === b ? line[a]! : line[a]! + ((line[b]! - line[a]!) * (i - a)) / (b - a);
  }
}

/** How much lighter each line is than one picture before, as a logarithm. Null: another shot begins here. */
function change(now: Uint8Array, before: Uint8Array, along: Steady['along']): Float32Array | null {
  const lines = new Float32Array(GRID);
  const values = new Float32Array(GRID);
  let [seen, different] = [0, 0];
  for (let line = 0; line < GRID; line++) {
    let count = 0;
    for (let i = 0; i < GRID; i++) {
      const at = along === 'rows' ? line * GRID + i : i * GRID + line;
      const [a, b] = [before[at]!, now[at]!];
      if (Math.min(a, b) > DARK && Math.max(a, b) < BRIGHT) values[count++] = LIGHT[b]! - LIGHT[a]!;
    }
    const usual = count >= GRID * ENOUGH ? median(values, count) : NaN;
    lines[line] = usual;
    if (Number.isNaN(usual)) continue;
    seen += count;
    for (let i = 0; i < count; i++) if (Math.abs(values[i]! - usual) > DIFFERENT) different++;
  }
  if (different > seen * NEW_SHOT) return null;
  fillGaps(lines);
  return lines;
}

/** The weights with which the pictures around number `n` give the slow part there: a line laid through them, so that a light that gets steadily brighter stays as it is, also at both ends. */
function around(n: number, count: number, slow: Float32Array): { from: number; weights: Float32Array } {
  const reach = (slow.length - 1) / 2;
  const [from, to] = [Math.max(0, n - reach), Math.min(count, n + reach + 1)];
  const weights = slow.slice(from - n + reach, to - n + reach);
  let [zero, one, two] = [0, 0, 0];
  weights.forEach((w, i) => {
    const away = from + i - n;
    zero += w;
    one += w * away;
    two += w * away * away;
  });
  const whole = zero * two - one * one;
  return { from, weights: weights.map((w, i) => (whole > 1e-9 ? (w * (two - one * (from + i - n))) / whole : w / zero)) };
}

/** What is left of the course of each line within a shot after its slow changes are taken away. */
function quickPart(course: Float32Array[], slow: Float32Array): Float32Array[] {
  return course.map((lines, n) => {
    const { from, weights } = around(n, course.length, slow);
    const rest = lines.slice();
    weights.forEach((w, i) => {
      const other = course[from + i]!;
      for (let line = 0; line < GRID; line++) rest[line] = rest[line]! - w * other[line]!;
    });
    return rest.map((v) => Math.max(-MOST, Math.min(MOST, v)));
  });
}

const mean = (values: Float32Array): number => values.reduce((a, b) => a + b, 0) / values.length;
const variance = (values: Float32Array): number => mean(values.map((v) => v * v)) - mean(values) ** 2;

/**
 * Where a lamp is switched on, or a cut leads to a picture that is only darker, the light is another one all at once and stays that way. A lamp that
 * beats changes it as quickly, but is back a moment later. Without this the change would be spread over the pictures around it.
 */
function splitAtSteps(shot: Float32Array[], fps: number): Float32Array[][] {
  const levels = Float32Array.from(shot, mean);
  const reach = Math.max(4, Math.round(fps * SLOW_SECONDS));
  const starts = [0];
  for (let n = 3; n <= levels.length - 3; n++) {
    const from = Math.max(starts.at(-1)!, n - reach);
    if (n - from < 3) continue;
    const [before, after] = [levels.subarray(from, n), levels.subarray(n, n + reach)];
    const jump = mean(after) - mean(before);
    const atOnce = (levels[n]! - levels[n - 1]!) / jump > 0.5;
    if (atOnce && Math.abs(jump) > STEP + Math.sqrt((variance(before) + variance(after)) / 2)) starts.push(n);
  }
  return starts.map((start, i) => shot.slice(start, starts[i + 1]));
}

/** `changes` from picture to picture, null where a shot begins. */
function alongLines(changes: (Float32Array | null)[], fps: number): { strength: number; gains: Float32Array[] } {
  const slow = bell(Math.max(1, fps * SLOW_SECONDS));
  const shots: Float32Array[][] = [];
  for (const lines of changes) {
    const shot = shots.at(-1);
    if (lines) shot!.push(shot!.at(-1)!.map((v, i) => v + lines[i]!));
    else shots.push([new Float32Array(GRID)]);
  }
  const quick = shots.flatMap((shot) => splitAtSteps(shot, fps)).flatMap((shot) => quickPart(shot.map(evened), slow));
  const strength = Math.sqrt(quick.reduce((sum, lines) => sum + lines.reduce((s, v) => s + v * v, 0), 0) / Math.max(1, quick.length * GRID));
  return { strength, gains: quick.map((lines) => lines.map((v) => Math.exp(-v))) };
}

const NEAR = bell(SPREAD);
const evened = (lines: Float32Array): Float32Array => lines.map((_, i) => NEAR.reduce((sum, w, k) => sum + w * lines[Math.max(0, Math.min(GRID - 1, i + k - (NEAR.length - 1) / 2))]!, 0));

/** `pictures` are grey, GRID by GRID values each, in the usual range of video from 16 to 235. */
export async function steadyLight(pictures: AsyncIterable<Uint8Array> | Iterable<Uint8Array>, fps: number): Promise<Steady> {
  const changes = { rows: [] as (Float32Array | null)[], columns: [] as (Float32Array | null)[] };
  let before: Uint8Array | null = null;
  for await (const picture of pictures) {
    const [rows, columns]: (Float32Array | null)[] = before ? [change(picture, before, 'rows'), change(picture, before, 'columns')] : [null, null];
    changes.rows.push(columns ? rows! : null);
    changes.columns.push(rows ? columns! : null);
    before = picture;
  }
  const [rows, columns] = [alongLines(changes.rows, fps), alongLines(changes.columns, fps)];
  return columns.strength > rows.strength * 1.05 ? { along: 'columns', gains: columns.gains } : { along: 'rows', gains: rows.gains };
}

/** What each line of a picture that is `size` lines long is multiplied with, in steps of 1/65536. */
const spreadOut = (gains: Float32Array, size: number): Int32Array => Int32Array.from({ length: size }, (_, i) => {
  const at = Math.max(0, Math.min(GRID - 1, ((i + 0.5) * GRID) / size - 0.5));
  const low = Math.min(GRID - 2, Math.floor(at));
  return Math.round((gains[low]! + (gains[low + 1]! - gains[low]!) * (at - low)) * 65536);
});

/** Changes the light of a picture (yuv420p) in place. */
export function relight(picture: Uint8Array, width: number, height: number, along: Steady['along'], gains: Float32Array): void {
  const out = new Uint8ClampedArray(picture.buffer, picture.byteOffset, picture.length);
  const plane = (from: number, w: number, h: number, zero: number) => {
    const factors = spreadOut(gains, along === 'rows' ? h : w);
    const back = zero * 65536 + 32768;
    for (let y = 0, at = from; y < h; y++) {
      if (along === 'rows') {
        const factor = factors[y]!;
        for (const end = at + w; at < end; at++) out[at] = ((out[at]! - zero) * factor + back) >> 16;
      } else for (let x = 0; x < w; x++, at++) out[at] = ((out[at]! - zero) * factors[x]! + back) >> 16;
    }
  };
  const [w, h] = [width / 2, height / 2];
  plane(0, width, height, 16);
  plane(width * height, w, h, 128);
  plane(width * height + w * h, w, h, 128);
}
