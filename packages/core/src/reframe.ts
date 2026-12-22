/** Turns a face track into camera moves that keep a person inside a narrower or wider frame. */
import { exactFps } from './time';
import { sourceTimeAt } from './timeline';
import type { Asset, Clip, Keyframe, Sequence } from './types';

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
  const samples: Sample[] = [];
  let last: { x: number; y: number } | null = null;
  let lastSource = clip.sourceIn;
  for (let frame = 0; frame < clip.duration; frame += stepFrames) {
    const time = sourceTimeAt(clip, frame, seq.fps);
    const boxes = faces.samples[Math.min(faces.samples.length - 1, Math.round(time / faces.interval))] ?? [];
    const cut = (asset.scenes ?? []).some((s) => s > Math.min(lastSource, time) && s <= Math.max(lastSource, time));
    lastSource = time;
    if (!boxes.length) continue;
    const ranked = [...boxes].sort((a, b) => b.w * b.h - a.w * a.h);
    // Stay with the same person while they are visible; pick by prominence only at the start and after a cut.
    const pick: { x: number; y: number } = last && !cut && !subject ? ranked.reduce((best, f) => (Math.hypot(f.x - last!.x, f.y - last!.y) < Math.hypot(best.x - last!.x, best.y - last!.y) ? f : best)) : ranked[Math.min(subject, ranked.length - 1)]!;
    last = { x: pick.x, y: pick.y };
    // Eyes belong above the middle, so aim slightly below the face.
    samples.push({ frame, x: centreOn(pick.x, overflow.x), y: centreOn(pick.y + 0.08, overflow.y), cut });
  }
  if (!samples.length) return still;

  const zone = 0.09;
  const settle = Math.max(1, Math.round(0.7 * rate));
  const out: { x: Keyframe[]; y: Keyframe[] } = { x: [], y: [] };
  for (const axis of ['x', 'y'] as const) {
    const keys: Keyframe[] = [];
    const window = (i: number) => {
      // Median of the next few samples: one bad detection must not swing the camera.
      const near = samples.slice(i, i + 5).map((s) => s[axis]).sort((a, b) => a - b);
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
