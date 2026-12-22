import { describe, expect, it } from 'vitest';
import { readTime } from './time';

const at = (text: string, end = 3600, fps = 30) => readTime(text, fps, end)?.seconds;

describe('reading a time', () => {
  it('takes the ways people write one', () => {
    expect(['0:12', '1:02:03', '0:12.5', '0:12,5', '12 s', '12s', '90 sec', '1m 20s', '1h 5m', '2 min', ':12'].map((t) => at(t, 7200))).toEqual([12, 3723, 12.5, 12.5, 12, 12, 90, 80, 3900, 120, undefined]);
  });

  it('takes a sentence too', () => {
    expect(['jump to 0:12', 'go to 12.5 s', 'Go 1:00', 'playhead 0:03', 'jump to 12'].map((t) => at(t))).toEqual([12, 12.5, 60, 3, 12]);
  });

  it('counts frames in a timecode', () => {
    expect(at('00:00:12:15')).toBeCloseTo(12.5);
    expect(readTime('00:01:00:00', 29.97, 100)!.seconds).toBe(60);
    // Three numbers are hours, minutes and seconds, unless the video is far too short for that.
    expect(at('0:12:15', 3600)).toBe(735);
    expect(at('0:12:15', 20)).toBeCloseTo(12.5);
  });

  it('is not sure about a bare number, and leaves names alone', () => {
    expect(readTime('12', 30, 60)).toEqual({ seconds: 12, sure: false });
    expect(readTime('jump to 12', 30, 60)).toEqual({ seconds: 12, sure: true });
    expect(['take 2', 'hook 3 v2', '', 'jump to', 'go', '0:', '50%', '9:16 vertical', 'm', 's'].map((t) => at(t))).toEqual(Array(10).fill(undefined));
  });
});
