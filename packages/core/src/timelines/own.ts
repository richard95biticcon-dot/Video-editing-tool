/**
 * What this program knows about a timeline and OpenTimelineIO has no words for: size, place, crop, levels, titles. It is written into the metadata, which
 * other programs leave alone. A file can come from anybody, so all of it is checked before any of it counts.
 */
import { z } from 'zod';
import { blend, ease, fit, hex, textStyle } from '../commands/schemas';
import { DEFAULT_TEXT_STYLE } from '../defaults';
import { SILENCE_DB, type Clip, type TextStyle } from '../types';

const size = z.number().int().min(16).max(8192);
const share = z.number().min(0).max(1);
const place = z.number().min(-20).max(20);
const level = z.number().min(SILENCE_DB).max(12);
const pan = z.number().min(-1).max(1);
const frames = z.number().int().min(0).max(1e7);

const clip = z.object({
  fit, opacity: share, blend, fill: hex, preservePitch: z.boolean(),
  ramp: z.array(z.object({ t: share, speed: z.number().min(0.05).max(20) })).min(2).max(24),
  transform: z.object({ x: place, y: place, scale: z.number().min(0).max(100), scaleX: z.number().min(0).max(100), scaleY: z.number().min(0).max(100), rotation: z.number().min(-36000).max(36000), anchorX: place, anchorY: place, flipX: z.boolean(), flipY: z.boolean() }).partial(),
  crop: z.object({ left: share, top: share, right: share, bottom: share }).partial(),
  audio: z.object({ volume: level, pan, channels: z.enum(['stereo', 'left', 'right', 'mono']), muted: z.boolean(), fadeIn: frames, fadeOut: frames }).partial(),
  keyframes: z.partialRecord(z.enum(['transform.x', 'transform.y', 'transform.scale', 'transform.scaleX', 'transform.scaleY', 'transform.rotation', 'opacity', 'crop.left', 'crop.top', 'crop.right', 'crop.bottom', 'audio.volume', 'audio.pan']), z.array(z.object({ t: z.number().int().min(-1e7).max(1e7), v: z.number().min(-36000).max(36000), ease })).min(1).max(5000)),
  text: z.object({ text: z.string().min(1).max(1000), width: z.number().min(0.05).max(1), style: textStyle }),
}).partial();

const own = z.object({ width: size, height: size, fps: z.number().min(1).max(240), inPoint: frames, outPoint: frames, clip, track: z.object({ volume: level, pan }) }).partial();

export type Own = z.output<typeof own>;
export type OwnClip = z.output<typeof clip>;

/** Reads it out of the metadata of anything. Broken or foreign words there count as none. */
export function ownOf(node: Record<string, unknown>): Own | null {
  const { metadata } = node;
  const written = typeof metadata === 'object' && metadata !== null ? (metadata as Record<string, unknown>).cutroom : undefined;
  const read = own.safeParse(written);
  return read.success ? read.data : null;
}

/** Lays it onto a clip that was made from what every program understands. */
export function takeOwn(to: Clip, { text, keyframes = {}, transform, crop, audio, ...plain }: OwnClip): void {
  Object.assign(to, plain, plain.ramp ? { speed: 1 } : {}, {
    transform: { ...to.transform, ...transform }, crop: { ...to.crop, ...crop }, audio: { ...to.audio, ...audio },
    keyframes: Object.fromEntries(Object.entries(keyframes).filter((entry) => entry[1])),
  });
  if (text) to.text = { ...text, style: styled(text.style) };
}

/** A whole style out of the parts that were written down. */
export function styled({ stroke, shadow, box, fillTo, ...plain }: z.output<typeof textStyle>): TextStyle {
  const base = DEFAULT_TEXT_STYLE;
  return { ...base, ...plain, ...(fillTo ? { fillTo } : {}), stroke: { ...base.stroke, ...stroke }, shadow: { ...base.shadow, ...shadow }, box: { ...base.box, ...box } };
}
