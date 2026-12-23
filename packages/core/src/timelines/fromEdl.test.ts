import { describe, expect, it } from 'vitest';
import { exactFps, frameOfTimecode } from '../time';
import { clipEnd } from '../timeline';
import type { Clip, Sequence } from '../types';
import type { ForeignTimelines } from './foreign';
import { readTimelines } from './read';
import { EDL } from './samples';

const read = (text: string, fps?: number): ForeignTimelines => readTimelines('cut.edl', text, fps);
const lostIn = (found: ForeignTimelines): string[] => found.lost.map((l) => `${l.what} → ${l.now} (${l.count})`);
const places = (seq: Sequence, kind: 'video' | 'audio'): string[][] => seq.tracks.filter((t) => t.kind === kind).map((t) => t.clips.map((c) => `${c.kind} ${c.name} ${c.start}-${clipEnd(c)}`));

describe('timecode', () => {
  it('skips two numbers a minute in drop frame, but not in every tenth', () => {
    expect(frameOfTimecode('00:01:00;02', 29.97)).toBe(1800);
    expect(frameOfTimecode('00:00:59;29', 29.97)).toBe(1799);
    expect(frameOfTimecode('00:10:00;00', 29.97)).toBe(17982);
    expect(frameOfTimecode('01:00:00;00', 29.97)).toBe(107892);
    expect(frameOfTimecode('01:00:00:00', 29.97)).toBe(108000);
    expect(frameOfTimecode('00:01:00:02', 29.97, true)).toBe(1800);
    expect(frameOfTimecode('00:01:00;04', 59.94)).toBe(3600);
    // Rates that have no such thing count on.
    expect(frameOfTimecode('01:00:00;00', 25)).toBe(90000);
    expect(frameOfTimecode('00:01:00;02', 23.976)).toBe(1442);
  });
});

describe('an EDL', () => {
  const found = read(EDL);
  const [seq] = found.sequences as [Sequence];
  const rate = exactFps(29.97);
  const at = (clip: Clip): number => Math.round(clip.sourceIn * rate);

  it('begins at zero, though its timecode says one o\'clock', () => {
    expect(found).toMatchObject({ format: 'edl', guessedFps: true, unsized: [seq.id] });
    expect(seq).toMatchObject({ name: 'Launch cut v2', fps: 29.97 });
    expect(places(seq, 'video')).toEqual([['video Interview wide.mov 0-150', 'video Product close.mov 150-270', 'video Product close.mov 270-330', 'video Outro.mov 360-450']]);
    expect(places(seq, 'audio')).toEqual([['audio Interview wide.mov 0-150', 'audio Outro.mov 360-450'], ['audio Interview wide.mov 0-150']]);
  });

  it('names its files by reel and clip, with the timecode where each clip begins', () => {
    expect(found.media.map((m) => [m.name, m.others, m.path, m.byTimecode])).toEqual([
      ['Interview wide.mov', ['A001C003'], undefined, true], ['Product close.mov', ['A002C001'], undefined, true], ['Outro.mov', undefined, '/Volumes/Work Disk/Outro.mov', true],
    ]);
    const [wide, close] = seq.tracks[0]!.clips as [Clip, Clip];
    expect(at(wide)).toBe(frameOfTimecode('10:00:10;00', 29.97));
    expect(at(close)).toBe(1800);
  });

  it('reads a dissolve, a speed and a level', () => {
    const [, close, slow] = seq.tracks[0]!.clips as [Clip, Clip, Clip];
    expect(close.transitionIn).toMatchObject({ type: 'dissolve', duration: 30, align: 'start' });
    expect(slow.speed).toBeCloseTo(0.5, 2);
    expect(seq.tracks[1]!.clips[0]!.audio.volume).toBe(-6);
    expect(seq.tracks[0]!.clips[0]!.audio.muted).toBe(true);
    expect(seq.tracks[1]!.clips[1]!.linkId).toBe(seq.tracks[0]!.clips[3]!.linkId);
  });

  it('reads markers and says what it leaves out', () => {
    expect(seq.markers.map((m) => [m.at, m.name, m.color])).toEqual([[60, 'Offer starts', '#ff5a5a'], [420, 'Check the logo', '#5aa9ff']]);
    expect(lostIn(found)).toEqual(['Colour values of a clip → left out (2)']);
  });

  it('counts in another rate when somebody says so', () => {
    const lines = 'TITLE: Cut\n001 AX V C 00:00:00:00 00:00:02:00 00:00:00:00 00:00:02:00\n002 AX V C 00:00:05:00 00:00:06:10 00:00:02:00 00:00:03:10\n';
    expect(read(lines)).toMatchObject({ guessedFps: true, sequences: [{ fps: 24 }] });
    const told = read(lines, 25);
    expect(told.guessedFps).toBeUndefined();
    expect(places(told.sequences[0]!, 'video')).toEqual([['video Clip 0-50', 'video Clip 50-85']]);
    expect(told.sequences[0]!.tracks[0]!.clips[1]!.sourceIn).toBe(5);
  });

  it('reads a fade out to black and one in from it, a wipe and a frozen picture', () => {
    const { sequences: [made], lost } = read(`TITLE: Fades
001  ONE V C 00:00:00:00 00:00:02:00 00:00:00:00 00:00:02:00
002  ONE V C 00:00:02:00 00:00:02:00 00:00:02:00 00:00:02:00
002  BL  V D 012 00:00:00:00 00:00:01:00 00:00:02:00 00:00:03:00
003  BL  V C 00:00:00:00 00:00:00:00 00:00:03:00 00:00:03:00
003  TWO V D 024 00:00:10:00 00:00:12:00 00:00:03:00 00:00:05:00
004  TWO V C 00:00:12:00 00:00:12:00 00:00:05:00 00:00:05:00
004  SIX V W001 010 00:00:01:00 00:00:03:00 00:00:05:00 00:00:07:00
005  SIX V C 00:00:03:00 00:00:03:01 00:00:07:00 00:00:08:00
M2   SIX       000.0       00:00:03:00
`);
    const [one, two, six, still] = made!.tracks[0]!.clips as [Clip, Clip, Clip, Clip];
    // The first one plays on while it disappears.
    expect(places(made!, 'video')).toEqual([['video ONE 0-60', 'video TWO 72-120', 'video SIX 120-168', 'video SIX 168-192']]);
    expect(one.transitionOut).toMatchObject({ duration: 12, align: 'end' });
    expect(two.transitionIn).toMatchObject({ duration: 24, align: 'start' });
    expect(six.transitionIn).toMatchObject({ type: 'wipe', duration: 10 });
    expect(still.speed).toBe(0);
    expect(lost.map((l) => l.what)).toEqual(['Transition "Wipe 001"']);
  });

  it('refuses what is no list of cuts, and is not slowed down by it', () => {
    expect(() => read('')).toThrow('There are no cuts in this list.');
    expect(() => read('hello\nworld')).toThrow('There are no cuts in this list.');
    expect(() => read('TITLE: x\n001  001 V C 01:00:14:00 01:00:14:01 01:00:14:00 01:00:14:01\n |C:ResolveColorBlue |M:Only a marker |D:1')).toThrow('This list only holds markers and no cuts.');
    const started = Date.now();
    for (const line of [`001 ${'x '.repeat(100_000)}`, `* FROM CLIP NAME: ${'y'.repeat(300_000)}`, `* ${'A '.repeat(100_000)}`, `M2 ${'- '.repeat(100_000)}`]) expect(() => read(`TITLE: x\n${line}`)).toThrow('There are no cuts');
    expect(Date.now() - started).toBeLessThan(1500);
  });

  it('takes odd times as they come', () => {
    const { sequences: [made] } = read('TITLE: x\n001 A V C 00:00:05:00 00:00:04:00 00:00:00:00 00:00:01:00\n002 A V C 99:99:99:99 00:00:00:00 00:00:01:00 00:00:00:12\n003 A V C 00:00:00:00 00:00:01:00 00:00:01:00 00:00:02:00\n');
    for (const c of made!.tracks.flatMap((t) => t.clips)) expect(c.duration > 0 && c.sourceIn >= 0).toBe(true);
  });
});
