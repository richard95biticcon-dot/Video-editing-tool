import { describe, expect, it } from 'vitest';
import { exactFps } from '../time';
import { clipEnd } from '../timeline';
import type { Clip, Sequence } from '../types';
import type { ForeignTimelines } from './foreign';
import { secondsOf } from './fromFcpxml';
import { readTimelines } from './read';
import { FINALCUT, RESOLVE_FCPXML } from './samples';

const read = (text: string): ForeignTimelines => readTimelines('timeline.fcpxml', text);
const lostIn = (found: ForeignTimelines): string[] => found.lost.map((l) => `${l.what} → ${l.now} (${l.count})`);
const places = (seq: Sequence, kind: 'video' | 'audio'): string[][] => seq.tracks.filter((t) => t.kind === kind).map((t) => t.clips.map((c) => `${c.kind} ${c.name} ${c.start}-${clipEnd(c)}`));
const named = (seq: Sequence, name: string, kind?: Clip['kind']): Clip => seq.tracks.flatMap((t) => t.clips).find((c) => c.name === name && (!kind || c.kind === kind))!;

const around = (spine: string, resources = ''): string => `<fcpxml version="1.10"><resources><format id="f" frameDuration="1/25s" width="1920" height="1080"/><asset id="a" name="A" start="0s" duration="40s" hasVideo="1" hasAudio="1" format="f"><media-rep kind="original-media" src="file:///A.mov"/></asset>${resources}</resources><library><event><project name="P"><sequence format="f"><spine>${spine}</spine></sequence></project></event></library></fcpxml>`;

describe('a timeline from Final Cut Pro', () => {
  const found = read(FINALCUT);
  const seq = found.sequences.find((s) => s.name === 'Launch cut')!;
  const rate = exactFps(29.97);
  const frame = (clip: Clip): number => Math.round(clip.sourceIn * rate * 100) / 100;

  it('reads its times, which are fractions', () => {
    expect(secondsOf('1001/30000s')).toBeCloseTo(0.03337, 5);
    expect(secondsOf('5s')).toBe(5);
    expect(secondsOf('-3/2s')).toBe(-1.5);
    for (const none of ['', 'x', '1/0s', undefined, '1e9s', '5 s 3']) expect(secondsOf(none)).toBeUndefined();
  });

  it('puts the storyline, what is connected and the second storyline on tracks', () => {
    expect(seq).toMatchObject({ width: 1920, height: 1080, fps: 29.97 });
    expect(places(seq, 'video')).toEqual([
      ['video Interview 0-150', 'video Slow 150-270', 'video Early sound 300-390', 'sequence Opener 390-450', 'video Close 450-540', 'video Close 540-630', 'video Take two 630-690', 'video Backwards 690-750'],
      ['image Product 30-90', 'video Up one 270-285', 'video Up two 285-300'],
      ['text Learn it in a day 30-120'],
    ]);
  });

  it('sorts sounds by their roles', () => {
    expect(places(seq, 'audio')).toEqual([['audio Early sound 285-390', 'audio Interview 450-540', 'audio Bed 540-630'], ['audio Bed 0-1200']]);
    expect(seq.tracks.slice(-2).map((t) => t.role)).toEqual(['voice', 'music']);
    expect(seq.tracks.at(-1)!.clips[0]!.audio.volume).toBe(-12);
  });

  it('knows where each clip begins in its file', () => {
    expect(found.media.find((m) => m.name === 'Interview.mov')).toMatchObject({ kind: 'video', width: 1920, height: 1080, startsAt: 107999892 / 30000 });
    expect(frame(named(seq, 'Interview', 'video'))).toBeCloseTo(300000 / 1001, 1);
    // Up two begins 999999/30000 s after the first picture.
    expect(named(seq, 'Up two').sourceIn).toBeCloseTo(999999 / 30000, 3);
  });

  it('reads place, size, turn, crop, opacity, blend and level', () => {
    const clip = named(seq, 'Interview', 'video');
    expect(clip.fit).toBe('contain');
    expect(clip.transform).toMatchObject({ scale: 0.5, rotation: -12, scaleX: 1, scaleY: 1 });
    expect(clip.transform.x).toBeCloseTo(0.1, 4);
    expect(clip.transform.y).toBeCloseTo(0.1, 4);
    expect(clip.crop.left).toBeCloseTo(0.05625, 4);
    expect(clip.crop.right).toBeCloseTo(0.1, 4);
    expect(clip).toMatchObject({ opacity: 0.8, blend: 'screen', audio: { volume: -6, fadeIn: 15, muted: false } });
  });

  it('reads keyframes, counted from the first picture of the clip', () => {
    const photo = named(seq, 'Product');
    expect(photo.keyframes['transform.x']!.map((k) => [k.t, Math.round(k.v * 1000) / 1000, k.ease])).toEqual([[0, -0.281, 'in'], [30, 0.281, 'linear']]);
    expect(photo.keyframes['transform.y']!.map((k) => [k.t, k.v])).toEqual([[0, -0], [30, -0.25]]);
    expect(photo.keyframes['transform.scale']!.map((k) => [k.t, k.v])).toEqual([[0, 1], [30, 2]]);
  });

  it('writes a title in its first style', () => {
    const { text, transform } = named(seq, 'Learn it in a day');
    expect(text).toMatchObject({ text: 'Learn it in a day', style: { font: 'Helvetica Neue', size: 96, weight: 700, fill: '#ffcc00', align: 'center', stroke: { color: '#000000', width: 3 } } });
    expect(transform).toMatchObject({ x: 0, y: 0.25 });
  });

  it('reads a transition over a cut, slow motion and a clip that runs backwards', () => {
    const slow = named(seq, 'Slow');
    expect(slow.transitionIn).toMatchObject({ type: 'dissolve', duration: 30, align: 'center' });
    expect(slow.speed).toBeCloseTo(0.5, 5);
    // 20.02 seconds into the slowed clip are 10.01 into its file.
    expect(slow.sourceIn).toBeCloseTo(10.01, 3);
    const back = named(seq, 'Backwards');
    expect(back).toMatchObject({ speed: 1, reversed: true });
    // From 50.05 seconds back to 48.048.
    expect(back.sourceIn).toBeCloseTo(48.048, 3);
  });

  it('lets a sound begin before its picture and links the two', () => {
    const [picture, sound] = [named(seq, 'Early sound', 'video'), named(seq, 'Early sound', 'audio')];
    expect(picture.audio.muted).toBe(true);
    expect(sound.linkId).toBe(picture.linkId);
    expect((picture.sourceIn - sound.sourceIn) * rate).toBeCloseTo(15, 3);
  });

  it('opens compound clips, several cameras, synchronized clips and auditions', () => {
    const inner = found.sequences.find((s) => s.name === 'Opener')!;
    expect(found.inside).toEqual([inner.id]);
    expect(inner.tracks[0]!.clips[0]).toMatchObject({ kind: 'solid', fill: '#ff6600', duration: 90 });
    expect(named(seq, 'Opener')).toMatchObject({ kind: 'sequence', sequenceId: inner.id });
    expect(frame(named(seq, 'Opener'))).toBe(30);
    // The close camera starts a second after the wide one: ten seconds into the recording it is nine seconds in.
    const [close, synced] = seq.tracks[0]!.clips.filter((c) => c.name === 'Close');
    expect(close!.sourceIn).toBeCloseTo(9.009, 3);
    expect(close!.audio.muted).toBe(true);
    expect(seq.tracks.find((t) => t.role === 'voice')!.clips[1]!.sourceIn).toBeCloseTo(10.01, 3);
    // The camera's own sound was switched off in favour of the recorder.
    expect(synced!.audio.muted).toBe(true);
    expect(synced!.sourceIn).toBeCloseTo(2.002, 3);
    expect(synced!.linkId).toBe(seq.tracks.find((t) => t.role === 'voice')!.clips[2]!.linkId);
  });

  it('reads markers and says what is lost', () => {
    expect(seq.markers.map((m) => [m.at, m.name, m.kind])).toEqual([[0, 'Beginning', 'chapter'], [60, 'Offer starts', 'note'], [90, 'Check the price', 'todo']]);
    expect(lostIn(found)).toEqual([
      'Effect "Gaussian" → left out (1)', 'Several styles in one title → the first of them for all words (1)', 'The other cameras of a recording → only the one that is seen came along (1)',
      'The other takes of an audition → only the one that is seen came along (1)',
    ]);
  });
});

describe('FCPXML from Resolve', () => {
  const found = read(RESOLVE_FCPXML);

  it('counts from the timecode of the timeline and finds the address on the asset', () => {
    const [seq] = found.sequences as [Sequence];
    expect(seq).toMatchObject({ name: 'Timeline 7 (Resolve)', width: 1080, height: 1920, fps: 25 });
    expect(places(seq, 'video')).toEqual([['video B002.mov 0-100', 'video B002.mov 150-200']]);
    expect(seq.tracks[0]!.clips.map((c) => [c.fit, c.enabled, c.sourceIn])).toEqual([['cover', true, 2], ['contain', false, 20]]);
    expect(found.media[0]).toMatchObject({ path: 'D:/Dreh/B002.mov', duration: 40, startsAt: 36000 });
    expect(found.lost).toEqual([]);
  });
});

describe('what FCPXML allows', () => {
  it('zooms with a crop and with a crop that moves', () => {
    const [still, moving] = read(around(`<asset-clip ref="a" name="crop" duration="2s"><adjust-crop mode="crop"><crop-rect left="0" right="88.8889" top="0" bottom="50"/></adjust-crop></asset-clip>
      <asset-clip ref="a" name="pan" duration="2s"><adjust-crop mode="pan"><pan-rect/><pan-rect left="44.4444" right="44.4444" top="25" bottom="25"/></adjust-crop></asset-clip>`)).sequences[0]!.tracks[0]!.clips;
    // The upper left quarter fills the frame.
    expect(still!.transform.scale).toBeCloseTo(2, 3);
    expect(still!.transform.x).toBeCloseTo(0.5, 3);
    expect(still!.transform.y).toBeCloseTo(0.5, 3);
    expect(moving!.keyframes['transform.scale']!.map((k) => [k.t, Math.round(k.v * 100) / 100])).toEqual([[0, 1], [49, 2]]);
  });

  it('knows blend modes by their numbers', () => {
    const [one, two, three, four] = ['4 (Multiply)', '14', 'Screen', '17'].map((mode) => read(around(`<asset-clip ref="a" name="x" duration="2s"><adjust-blend mode="${mode}" amount="0.5"/></asset-clip>`)));
    expect([one, two, three, four].map((found) => found!.sequences[0]!.tracks[0]!.clips[0]!.blend)).toEqual(['multiply', 'overlay', 'screen', 'normal']);
    expect(lostIn(four!)).toEqual(['Blend mode "Vivid Light" → the clip covers what is below it (1)']);
  });

  it('lets both clips go on under a transition that has no place of its own', () => {
    const { sequences: [seq] } = read(around('<asset-clip ref="a" name="one" start="1s" duration="5s"/><transition name="Cross Dissolve" duration="2s"/><asset-clip ref="a" name="two" start="1s" duration="5s"/><transition duration="1s"/>'));
    expect(places(seq!, 'video')).toEqual([['video one 0-100', 'video two 100-200']]);
    const [one, two] = seq!.tracks[0]!.clips;
    expect(two).toMatchObject({ sourceIn: 2, transitionIn: { type: 'dissolve', duration: 50, align: 'center' }, transitionOut: { duration: 25 } });
    expect(one!.transitionOut).toBeUndefined();
  });

  it('takes a file for what it says that it has', () => {
    const has = (attrs: string): boolean[] => read(around('<asset-clip ref="b" name="x" duration="2s"/>', `<asset id="b" name="B" duration="40s" ${attrs}/>`)).media.flatMap((m) => [m.hasVideo, m.hasAudio]);
    expect(has('hasAudio="1"')).toEqual([false, true]);
    expect(has('hasVideo="1"')).toEqual([true, false]);
    expect(has('')).toEqual([true, true]);
  });

  it('reads the points of a speed on either clock', () => {
    const footage = '<asset id="b" name="B" start="3600s" duration="40s" hasVideo="1" format="f"><media-rep src="file:///B.mov"/></asset>';
    const clip = (start: number, points: [number, number][]): string => `<asset-clip ref="b" name="x" start="${start}s" duration="2s"><timeMap>${points.map(([time, value]) => `<timept time="${time}s" value="${value}s" interp="linear"/>`).join('')}</timeMap></asset-clip>`;
    for (const [start, points] of [[4, [[0, 3600], [20, 3640]]], [3604, [[3600, 3600], [3620, 3640]]], [3604, [[0, 0], [20, 40]]], [4, [[0, 0], [20, 40]]]] as [number, [number, number][]][]) {
      const made = read(around(clip(start, points), footage)).sequences[0]!.tracks[0]!.clips[0]!;
      expect([made.speed, made.sourceIn]).toEqual([2, 8]);
    }
  });

  it('cuts what is connected in a clip only where both end', () => {
    const { sequences } = read(around('<asset-clip ref="a" name="short" duration="1s"><video ref="a" name="over" lane="1" offset="0.48s" duration="3.04s"/></asset-clip><asset-clip ref="a" name="next" duration="4s"/>'));
    expect(places(sequences[0]!, 'video')).toEqual([['video short 0-25', 'video next 25-125'], ['video over 12-88']]);
  });

  it('names subtitles and things it has never heard of', () => {
    const found = read(around('<asset-clip ref="a" name="one" duration="4s"><note>Good take</note><caption lane="1" offset="1s" name="Hello" duration="1s" start="3600s" role="iTT?captionFormat=ITT.en"><text>Hello</text></caption><hologram lane="2" offset="2s" name="Ship" duration="1s"/></asset-clip>'));
    expect(lostIn(found)).toEqual(['A subtitle → left out. Export the subtitles as an SRT file and add that under Captions (1)', '"hologram" → left out (1)']);
  });

  it('gives up where recordings unfold without end, and takes a timeline out of itself', () => {
    const bomb = Array.from({ length: 9 }, (_, i) => `<media id="m${i}" name="m${i}"><multicam format="f"><mc-angle name="a" angleID="a">${`<mc-clip ref="m${i + 1}" offset="0s" duration="1s"><mc-source angleID="a" srcEnable="all"/></mc-clip>`.repeat(10)}</mc-angle></multicam></media>`).join('');
    const started = Date.now();
    expect(() => read(around('<mc-clip ref="m0" duration="10s"/>', bomb + '<media id="m9"><multicam format="f"><mc-angle angleID="a"><asset-clip ref="a" duration="1s"/></mc-angle></multicam></media>'))).toThrow('There are more than 30,000 clips in this file, so it was not read.');
    expect(Date.now() - started).toBeLessThan(8000);
    const own = read(around('<asset-clip ref="a" name="one" duration="1s"/><ref-clip ref="m" name="me" duration="1s"/>', '<media id="m" name="M"><sequence format="f" duration="5s"><spine><ref-clip ref="m" duration="1s"/></spine></sequence></media>'));
    expect(lostIn(own)).toContain('A timeline that lies in itself → left out (1)');
  });
});
