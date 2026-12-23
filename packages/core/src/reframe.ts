/** Turns a face track into camera moves that keep a person inside a narrower or wider frame. */
import type { Scene } from './floor';
import { exactFps } from './time';
import { clipEnd } from './timeline';
import type { Asset, Clip, Keyframe, Sequence } from './types';

/** How much bigger than the frame the picture is, per axis, once it covers it. 1 = exactly fills that axis. */
export function coverOverflow(asset: Pick<Asset, 'width' | 'height'>, frame: Pick<Sequence, 'width' | 'height'>, zoom = 1): { x: number; y: number } {
  const source = asset.width / asset.height || 1;
  const target = frame.width / frame.height;
  return source > target ? { x: (source / target) * zoom, y: zoom } : { x: zoom, y: (target / source) * zoom };
}

/** How much of a picture is in sight when it fills the frame. */
export function shareInSight(asset: Pick<Asset, 'width' | 'height'>, frame: Pick<Sequence, 'width' | 'height'>): number {
  const { x, y } = coverOverflow(asset, frame);
  return 1 / (x * y);
}
/** Less than this share of a picture left is a hard cut: of an upright film in a wide frame it is a third. */
export const cutsHard = (asset: Pick<Asset, 'width' | 'height'>, frame: Pick<Sequence, 'width' | 'height'>): boolean => shareInSight(asset, frame) < 0.6;

/** Offset that brings a point of the source to the centre of the frame without uncovering an edge. */
export function centreOn(point: number, overflow: number): number {
  const limit = Math.max(0, (overflow - 1) / 2);
  return Math.min(limit, Math.max(-limit, -(point - 0.5) * overflow));
}

/**
 * Behaves like a camera operator, not a tracker: it holds still while the person stays inside a comfortable zone, makes one
 * smooth move when they leave it, and jumps when the footage itself cuts or somebody else is shown.
 */
export function reframe(clip: Clip, asset: Pick<Asset, 'width' | 'height'>, seq: Pick<Sequence, 'width' | 'height' | 'fps'>, scenes: readonly Scene[], zoom = 1): { x: Keyframe[]; y: Keyframe[] } {
  const overflow = coverOverflow(asset, seq, zoom);
  const rate = exactFps(seq.fps);
  const samples = scenes.flatMap(({ start, end, people, seen }) => (start >= clipEnd(clip) || end <= clip.start ? [] : seen
    .filter(({ frame, faces }) => frame >= clip.start && frame < clipEnd(clip) && faces.length && faces.length === people)
    .map(({ frame, faces }, i) => {
      const mean = (axis: 'x' | 'y') => faces.reduce((sum, f) => sum + f[axis], 0) / faces.length;
      // Eyes belong above the middle, so aim slightly below the face. Going from one person to another is a cut: a slow
      // pan between them would show the empty middle of the table.
      return { frame: frame - clip.start, x: centreOn(mean('x'), overflow.x), y: centreOn(mean('y') + 0.08, overflow.y), cut: !i };
    })));
  if (!samples.length) return { x: [{ t: 0, v: 0, ease: 'linear' }], y: [{ t: 0, v: 0, ease: 'linear' }] };

  const zone = 0.09;
  const settle = Math.max(1, Math.round(0.7 * rate));
  const out: { x: Keyframe[]; y: Keyframe[] } = { x: [], y: [] };
  for (const axis of ['x', 'y'] as const) {
    const keys: Keyframe[] = [];
    const window = (i: number) => {
      // Median of the next few samples in the same shot: one bad detection must not swing the camera.
      const [first, ...next] = samples.slice(i, i + 5);
      const cut = next.findIndex((s) => s.cut);
      const near = [first!, ...(cut < 0 ? next : next.slice(0, cut))].map((s) => s[axis]).sort((a, b) => a - b);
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
