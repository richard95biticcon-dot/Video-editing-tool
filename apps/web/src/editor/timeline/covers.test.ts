import { makeClip } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { coveredBy, coverWords, shotBehind } from './covers';

const shot = (id: string, start: number, duration: number) => makeClip('video', { id, name: `${id}.mov`, start, duration });
const row = [shot('a', 0, 60), shot('b', 60, 30), shot('c', 90, 90), shot('d', 240, 30)];
const words = (start: number, duration: number) => coverWords(coveredBy(row, [{ start, duration }]), (frames) => frames / 30);
const behind = (start: number, duration: number, reach = 5) => shotBehind(row, { start, duration }, reach)?.id;

describe('laying a clip over others', () => {
  it('says what goes, what gets shorter and what is cut in two', () => {
    expect(words(60, 30)).toBe('"b.mov" goes');
    expect(words(48, 60)).toBe('"b.mov" goes, 2 clips lose 1.00s');
    expect(words(78, 12)).toBe('"b.mov" loses 0.40s');
    expect(words(120, 30)).toBe('"c.mov" is cut in two');
    expect(words(0, 180)).toBe('3 clips go');
    expect(words(180, 60)).toBeNull();
  });

  it('goes in front of the shot at whose cut it lies, with its beginning or its end', () => {
    expect(behind(60, 30)).toBe('b');
    expect(behind(30, 30)).toBe('b');
    expect(behind(0, 200)).toBe('a');
    // In the middle of a shot it covers a part of it, as it does in every editor.
    expect(behind(70, 40)).toBeUndefined();
  });

  it('need not lie at the cut to the frame, and takes the nearer of two', () => {
    expect(behind(57, 30)).toBe('b');
    expect(behind(64, 29)).toBe('c');
    expect(behind(67, 29)).toBeUndefined();
    // Without sticking only the very frame counts.
    expect(behind(61, 40, 0)).toBeUndefined();
    expect(behind(60, 40, 0)).toBe('b');
  });

  it('leaves alone what lies in a gap', () => {
    expect(behind(180, 60)).toBeUndefined();
    // Its end lies at a cut, but there is a gap in front of that shot.
    expect(behind(150, 90)).toBeUndefined();
    expect(behind(240, 30)).toBe('d');
  });
});
