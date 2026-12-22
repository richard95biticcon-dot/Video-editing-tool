import { exactFps } from '@cutroom/core';

const COMMAND = /^(?:(?:jump|go|playhead|seek)(?:\s+to)?\s+)?/i;

/**
 * Reads a place on the timeline the way people type it: "0:12", "1:02:03", "0:12.5", "12 s", "1m 20s", "go to 90 sec", and the
 * timecode of the picture, "00:00:12:08". Returns seconds. `sure` is false for a bare number, which could be part of a name.
 */
export function readTime(text: string, fps: number, end: number): { seconds: number; sure: boolean } | null {
  const asked = text.trim();
  const time = asked.replace(COMMAND, '').replace(/\s*(?:timecode|on the timeline)$/i, '');
  const rate = exactFps(fps);
  if (/^\d{1,5}(?:[.,]\d+)?$/.test(time)) return { seconds: number(time), sure: time !== asked };
  const named = /^(?:(\d+)\s*(?:h|hours?))?\s*(?:(\d+)\s*(?:m|min|minutes?))?\s*(?:(\d+(?:[.,]\d+)?)\s*(?:s|sec|seconds?))?$/i.exec(time);
  if (time && named && named.slice(1).some(Boolean)) return { seconds: Number(named[1] ?? 0) * 3600 + Number(named[2] ?? 0) * 60 + number(named[3] ?? '0'), sure: true };
  if (!/^\d+(?::\d{1,2}){1,3}(?:[.,]\d+)?$/.test(time)) return null;
  const parts = time.split(':').map(number);
  if (parts.length === 4) return { seconds: clock(parts.slice(0, 3)) + parts[3]! / rate, sure: true };
  const seconds = clock(parts);
  // "0:12:08" on a video of 20 seconds is second 12 and frame 8, not twelve minutes.
  if (parts.length === 3 && seconds > end && parts[2]! < Math.round(rate)) return { seconds: clock(parts.slice(0, 2)) + parts[2]! / rate, sure: true };
  return { seconds, sure: true };
}

const number = (text: string): number => Number(text.replace(',', '.'));
const clock = (parts: number[]): number => parts.reduce((sum, part) => sum * 60 + part, 0);
