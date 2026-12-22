import { describe, expect, it } from 'vitest';
import { seeded } from './commands/testing';
import { makeClip, makeTrack } from './defaults';
import { clearRange, clipAt, clipEnd, extractRanges, sourceTimeAt } from './timeline';
import type { Track } from './types';
import { clone } from './util';

function filled(roll: () => number): Track {
  const track = makeTrack('video', { id: 'trk' });
  for (let at = 0, i = 0; i < 40; i++) {
    at += roll() < 0.4 ? Math.ceil(roll() * 9) : 0;
    const clip = makeClip('video', { id: `clip-${i}`, assetId: `asset-${i}`, start: at, duration: 1 + Math.floor(roll() * 30), sourceIn: roll() * 50, speed: roll() < 0.3 ? 2 : 1 });
    track.clips.push(clip);
    at = clipEnd(clip);
  }
  return track;
}

/** What is on screen: which file, and which moment of it. */
function shown(track: Track, frame: number): string {
  const clip = clipAt(track, frame);
  return clip ? `${clip.assetId} ${sourceTimeAt(clip, frame - clip.start, 30).toFixed(4)}` : 'nothing';
}

const frames = (track: Track, count: number): string[] => Array.from({ length: count }, (_, frame) => shown(track, frame));

function apart(roll: () => number): [number, number][] {
  const ranges: [number, number][] = [];
  for (let at = 0; ranges.length < 25; ) {
    const start = at + 1 + Math.floor(roll() * 30);
    const end = start + 1 + Math.floor(roll() * 20);
    ranges.push([start, end]);
    at = end;
  }
  return ranges;
}

let next = 0;
const newId = () => `new-${next++}`;

describe('cutting time out of a track', () => {
  it.each(Array.from({ length: 30 }, (_, i) => i + 1))('leaves every other frame as it was, tried with %i', (seed) => {
    const roll = seeded(seed);
    const track = filled(roll);
    const ranges = apart(roll);
    const before = frames(track, 1200);
    const inside = (frame: number) => ranges.some(([start, end]) => frame >= start && frame < end);

    const emptied = clone(track);
    for (const [start, end] of ranges) clearRange(emptied, start, end, 30, newId);
    expect(frames(emptied, 1200)).toEqual(before.map((what, frame) => (inside(frame) ? 'nothing' : what)));

    extractRanges([track], ranges, 30, newId);
    const left = before.filter((_, frame) => !inside(frame));
    expect(frames(track, left.length)).toEqual(left);
    expect(track.clips.every((clip, i) => clip.duration > 0 && (i === 0 || clip.start >= clipEnd(track.clips[i - 1]!)))).toBe(true);
    expect(new Set(track.clips.map((clip) => clip.id)).size).toBe(track.clips.length);
  });

  it('puts a clip that is on its way in order again, and leaves it whole', () => {
    const track = makeTrack('video', { id: 'trk' });
    const clip = (id: string, start: number, duration: number) => makeClip('video', { id, assetId: id, start, duration });
    // "moved" was the first clip and has just been given its new place.
    track.clips.push(clip('moved', 30, 20), clip('a', 20, 20), clip('b', 40, 20));
    clearRange(track, 30, 50, 30, newId, new Set(['moved']));
    expect(track.clips.map((c) => [c.id, c.start, c.duration])).toEqual([['a', 20, 10], ['moved', 30, 20], ['b', 50, 10]]);
  });
});
