import { describe, expect, it } from 'vitest';
import { bitsFor, endingOf, pickType } from './format';

const HD = { width: 1920, height: 1080 };
/** What the browsers answer, by the beginnings of what they know. */
const browser = (...known: string[]) => (type: string) => known.includes(type);

describe('the kind of file', () => {
  it('is H.264 in WebM in Chrome, although it could write MP4 too', () => {
    expect(pickType(() => true, HD, true)).toBe('video/webm;codecs=avc1.640028,opus');
  });
  it('is MP4 in Safari, also when it has learned to write WebM', () => {
    expect(pickType(browser('video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp8,opus', 'video/webm'), HD, true)).toBe('video/mp4;codecs=avc1.640028,mp4a.40.2');
  });
  it('is VP8 in Firefox', () => {
    expect(pickType(browser('video/webm;codecs=vp8,opus', 'video/webm;codecs=vp9,opus', 'video/webm'), HD, true)).toBe('video/webm;codecs=vp8,opus');
  });
  it('falls back to what the browser likes', () => {
    expect(pickType(browser('video/mp4'), HD, true)).toBe('video/mp4');
    expect(pickType(() => false, HD, true)).toBe('');
  });
  it('allows for a picture larger than full HD', () => {
    expect(pickType(() => true, { width: 3840, height: 2160 }, true)).toContain('avc1.640033');
  });
  it('names no sound when there is none', () => {
    expect(pickType(() => true, HD, false)).toBe('video/webm;codecs=avc1.640028');
  });
  it('is known by the ending of the file', () => {
    expect(['video/x-matroska;codecs=avc1.640028,opus', 'video/webm;codecs=vp8,opus', 'video/mp4;codecs=avc1.640028,mp4a.40.2', ''].map(endingOf)).toEqual(['mkv', 'webm', 'mp4', 'webm']);
  });
});

describe('the bits', () => {
  it('follow the picture, within limits', () => {
    expect(bitsFor({ ...HD, fps: 30 })).toBe(7_464_960);
    expect(bitsFor({ width: 640, height: 360, fps: 15 })).toBe(2.5e6);
    expect(bitsFor({ width: 5120, height: 2880, fps: 60 })).toBe(40e6);
  });
});
