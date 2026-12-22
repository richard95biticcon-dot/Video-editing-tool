/** Turns a face track into camera moves that keep a person inside a narrower or wider frame. */
import { exactFps } from './time';
import { sourceTimeAt } from './timeline';
import type { Asset, Clip, FaceBox, Keyframe, Sequence } from './types';

/** How much bigger than the frame the picture is, per axis, once it covers it. 1 = exactly fills that axis. */
export function coverOverflow(asset: Pick<Asset, 'width' | 'height'>, frame: Pick<Sequence, 'width' | 'height'>, zoom = 1): { x: number; y: number } {
  const source = asset.width / asset.height || 1;
  const target = frame.width / frame.height;
  return source > target ? { x: (source / target) * zoom, y: zoom } : { x: zoom, y: (target / source) * zoom };
}

/** Offset that brings a point of the source to the centre of the frame without uncovering an edge. */
export function centreOn(point: number, overflow: number): number {
  const limit = Math.max(0, (overflow - 1) / 2);
  return Math.min(limit, Math.max(-limit, -(point - 0.5) * overflow));
}

interface Sample {
  frame: number;
  x: number;
  y: number;
  cut: boolean;
}

/** Seconds of mouth movement that decide who has the floor, and the least time the picture stays with someone. */
const LISTEN = 1.2;
const HOLD = 1.4;

/**
 * Who is speaking at each sample, as a position in that sample's boxes, or null when nobody clearly is. People are told
 * apart by where they sit, which holds between two cuts.
 */
export function speakers(samples: { boxes: FaceBox[]; cut: boolean }[], interval: number): (number | null)[] {
  const out: (number | null)[] = samples.map(() => null);
  if (!samples.some((s) => s.boxes.length > 1 && s.boxes.some((b) => b.talk !== undefined))) return out;
  const reach = Math.max(1, Math.round(LISTEN / interval));
  const seat: number[][] = [];
  let seats: { x: number; y: number }[] = [];
  let first = 0;
  const shots: number[] = [];
  samples.forEach((sample, i) => {
    if (sample.cut) { seats = []; first = i; }
    shots[i] = first;
    seat[i] = sample.boxes.map((box) => {
      let at = seats.findIndex((s) => Math.hypot(s.x - box.x, s.y - box.y) < 0.14);
      if (at < 0) at = seats.push({ x: box.x, y: box.y }) - 1;
      else seats[at] = { x: box.x, y: box.y };
      return at;
    });
  });
  let current = -1;
  let since = -Infinity;
  samples.forEach((sample, i) => {
    if (sample.cut) { current = -1; since = -Infinity; }
    const total = new Map<number, number>();
    for (let j = Math.max(shots[i]!, i - Math.floor(reach / 2)); j <= Math.min(samples.length - 1, i + reach) && shots[j] === shots[i]; j++) {
      samples[j]!.boxes.forEach((box, k) => total.set(seat[j]![k]!, (total.get(seat[j]![k]!) ?? 0) + (box.talk ?? 0)));
    }
    const [best] = [...total].sort((a, b) => b[1] - a[1]);
    // Only take the picture away from someone when the other person clearly has the floor.
    if (best && best[0] !== current && best[1] > 0.05 * reach && best[1] > (total.get(current) ?? 0) * 1.5 && (i - since) * interval >= HOLD) {
      current = best[0];
      since = i;
    }
    const position = current < 0 ? -1 : seat[i]!.indexOf(current);
    out[i] = position < 0 ? null : position;
  });
  return out;
}

/**
 * Behaves like a camera operator, not a tracker: it holds still while the subject stays inside a comfortable zone,
 * makes one smooth move when they leave it, and jumps when the footage itself cuts.
 */
export function reframe(clip: Clip, asset: Asset, seq: Pick<Sequence, 'width' | 'height' | 'fps'>, opts: { subject?: number; zoom?: number } = {}): { x: Keyframe[]; y: Keyframe[] } {
  const { subject = 0, zoom = 1 } = opts;
  const still = { x: [{ t: 0, v: 0, ease: 'linear' as const }], y: [{ t: 0, v: 0, ease: 'linear' as const }] };
  const faces = asset.faces;
  if (!faces?.samples.length || clip.duration < 1) return still;

  const overflow = coverOverflow(asset, seq, zoom);
  const rate = exactFps(seq.fps);
  const stepFrames = Math.max(1, Math.round(faces.interval * rate));
  const seen: { frame: number; boxes: FaceBox[]; cut: boolean }[] = [];
  let lastSource = clip.sourceIn;
  for (let frame = 0; frame < clip.duration; frame += stepFrames) {
    const time = sourceTimeAt(clip, frame, seq.fps);
    const boxes = faces.samples[Math.min(faces.samples.length - 1, Math.round(time / faces.interval))] ?? [];
    const cut = (asset.scenes ?? []).some((s) => s > Math.min(lastSource, time) && s <= Math.max(lastSource, time));
    lastSource = time;
    seen.push({ frame, boxes: [...boxes].sort((a, b) => b.w * b.h - a.w * a.h), cut });
  }
  const talking = subject ? seen.map(() => null) : speakers(seen, stepFrames / rate);
  const samples: Sample[] = [];
  let last: { x: number; y: number } | null = null;
  seen.forEach(({ frame, boxes, cut }, i) => {
    if (!boxes.length) return;
    // Follow whoever is speaking. Without that, stay with the same person while they are visible, and pick by
    // prominence only at the start and after a cut.
    const near = last ? boxes.reduce((best, f) => (Math.hypot(f.x - last!.x, f.y - last!.y) < Math.hypot(best.x - last!.x, best.y - last!.y) ? f : best)) : null;
    const pick = talking[i] !== null ? boxes[talking[i]!]! : near && !cut && !subject ? near : boxes[Math.min(subject, boxes.length - 1)]!;
    // Going from one person to another is a cut. A slow pan between them would show the empty middle of the table.
    const handover: boolean = last !== null && Math.hypot(pick.x - last.x, pick.y - last.y) > 0.2 && near !== pick;
    last = { x: pick.x, y: pick.y };
    // Eyes belong above the middle, so aim slightly below the face.
    samples.push({ frame, x: centreOn(pick.x, overflow.x), y: centreOn(pick.y + 0.08, overflow.y), cut: cut || handover });
  });
  if (!samples.length) return still;

  const zone = 0.09;
  const settle = Math.max(1, Math.round(0.7 * rate));
  const out: { x: Keyframe[]; y: Keyframe[] } = { x: [], y: [] };
  for (const axis of ['x', 'y'] as const) {
    const keys: Keyframe[] = [];
    const window = (i: number) => {
      // Median of the next few samples in the same shot: one bad detection must not swing the camera.
      const next = samples.findIndex((s, j) => j > i && s.cut);
      const near = samples.slice(i, Math.min(i + 5, next < 0 ? Infinity : next)).map((s) => s[axis]).sort((a, b) => a - b);
      return near[Math.floor(near.length / 2)]!;
    };
    let current = window(0);
    keys.push({ t: 0, v: round(current), ease: 'linear' });
    let busyUntil = 0;
    samples.forEach((sample, i) => {
      if (sample.frame < busyUntil && !sample.cut) return;
      const target = window(i);
      if (Math.abs(target - current) <= (sample.cut ? 0.02 : zone)) return;
      if (sample.cut) {
        keys.push({ t: Math.max(0, sample.frame - 1), v: round(current), ease: 'hold' }, { t: sample.frame, v: round(target), ease: 'linear' });
        busyUntil = sample.frame;
      } else {
        const start = Math.max(keys[keys.length - 1]!.t, sample.frame - Math.round(settle / 3));
        keys.push({ t: start, v: round(current), ease: 'inOut' }, { t: start + settle, v: round(target), ease: 'linear' });
        busyUntil = start + settle;
      }
      current = target;
    });
    const unique = new Map(keys.map((k) => [k.t, k]));
    out[axis] = [...unique.values()].sort((a, b) => a.t - b.t);
  }
  return out;
}

const round = (v: number) => Math.round(v * 10000) / 10000;
