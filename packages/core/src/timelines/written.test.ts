import { describe, expect, it } from 'vitest';
import type { Editor } from '../commands/testing';
import type { OpenedTimelines } from '../commands/timelines';
import { exactFps, frameOfTimecode } from '../time';
import { checkSequence } from '../timeline';
import type { Asset, Clip, Project, Sequence } from '../types';
import { clone } from '../util';
import { anything, blend, clip, editorWith, everything, track, words } from './full';
import { Plain, type Written } from './plain';
import { differences, outline, type Leeway } from './seen';
import { codeOf, drops, hasCuts, toEdl } from './toEdl';
import { toFcpxml } from './toFcpxml';
import { toOtio } from './toOtio';
import { toXmeml } from './toXmeml';
import { writeTimeline } from './write';

const pathOf = ({ name }: { name: string }): string => `file://localhost/${encodeURIComponent(name)}`;

/** The plain copy as a project of its own, so that it can be looked at like any other. */
function plainOf(e: Editor): [Project, Sequence] {
  const plain = new Plain(e.project);
  const seq = plain.whole(e.seq);
  const inner = Object.fromEntries(Object.keys(e.project.sequences).map((id) => [id, id === e.seq.id ? seq : plain.inner({ sequenceId: id })!]));
  return [{ ...e.project, sequences: inner }, seq];
}

/** Writes the open timeline, opens the file again and says what is not the same. */
function thereAndBack(e: Editor, name: string, write: (e: Editor) => Written, leeway?: Leeway): string[] {
  const { text } = write(e);
  const plain = plainOf(e);
  const { lost } = e.run<OpenedTimelines>('open_timeline', { name, text, ...(name.endsWith('.edl') ? { fps: e.seq.fps } : {}) });
  expect(checkSequence(e.seq, e.project)).toEqual([]);
  const found = differences(plain, [e.project, e.seq], leeway);
  return found.length ? [...found.slice(0, 12), ...lost.map(({ what, now }) => `lost: ${what} (${now})`), ...outline(plain[1]), 'became', ...outline(e.seq)] : [];
}

/** Timelines that nobody would think of, always the same ones. */
const ANY = Array.from({ length: 12 }, (_, i) => i + 1);
/** Whole frames are all that some formats know, and curves become lines. */
const CLOSE: Leeway = { frames: 1, time: 1.5, pixels: 3.5 };

describe('the plain copy of a timeline', () => {
  it('looks and sounds like the timeline', () => {
    const e = everything();
    expect(differences([e.project, e.seq], plainOf(e), { pixels: 1.5, level: 0.4 })).toEqual([]);
  });

  it.each(ANY)('looks and sounds like any timeline whose files are long enough (%s)', (seed) => {
    const e = anything(seed);
    const short = [...new Plain(e.project).lost, ...toOtio(e.project, e.seq, pathOf).lost].some((what) => what.startsWith('transitions'));
    expect(short || differences([e.project, e.seq], plainOf(e), CLOSE)).toEqual(short || []);
  });

  it('has the passages of a voice as loud as they are heard here', () => {
    const e = editorWith({ tracks: [track('audio', 'Voice', [
      clip('audio', 0, 150, { assetId: 'ast_voice', sourceIn: 1, audio: { volume: 2, even: true } }), clip('audio', 150, 200, { assetId: 'ast_voice', sourceIn: 2, speed: 2, audio: { even: true } }),
    ])] });
    e.project = { ...e.project, assets: { ...e.project.assets, ast_voice: { ...e.project.assets['ast_voice']!, levels: [{ from: 0, to: 2, by: 0 }, { from: 2.4, to: 4, by: -6 }, { from: 4.4, to: 9, by: 3 }] } } };
    const plain = plainOf(e);
    expect(differences([e.project, e.seq], plain, { level: 0.4 })).toEqual([]);
    // Two seconds of the file are one here: the level begins to go down there.
    expect(plain[1].tracks[0]!.clips[0]!.keyframes['audio.volume']!.map((k) => Math.round(k.v))).toEqual([2, 2, -4, -4, 5, 5]);
    expect(thereAndBack(e, 'cut.xml', () => toXmeml(e.project, e.seq, pathOf), { level: 0.6 })).toEqual([]);
  });

  it('would notice what is not the same', () => {
    const changed = (change: (seq: Sequence) => void): number => {
      const [e, other] = [everything(), everything()];
      const seq = clone(e.seq);
      change(seq);
      return differences([e.project, e.seq], [{ ...other.project, sequences: { ...other.project.sequences, [seq.id]: seq } }, seq]).length;
    };
    const first = (seq: Sequence, name: string): Clip => seq.tracks.find((t) => t.name === name)!.clips[0]!;
    expect(changed(() => {})).toBe(0);
    expect(changed((seq) => (first(seq, 'Voice').audio.volume -= 2))).toBeGreaterThan(20);
    expect(changed((seq) => (first(seq, 'Music').audio.pan += 0.1))).toBeGreaterThan(20);
    expect(changed((seq) => (first(seq, 'Main').sourceIn += 0.1))).toBeGreaterThan(20);
    expect(changed((seq) => (first(seq, 'Above').transform.y += 0.01))).toBeGreaterThan(20);
    expect(changed((seq) => (seq.tracks[0]!.clips[1]!.transitionIn!.duration -= 4))).toBeGreaterThan(10);
    expect(changed((seq) => (first(seq, 'Voice').duration -= 3))).toBeGreaterThan(0);
  });
});

describe('what is named', () => {
  const lostOf = (...clips: Clip[]): string[] => {
    const e = editorWith({ width: 1920, height: 1080, tracks: [track('video', 'Main', clips)] });
    return writeTimeline('fcpxml', e.project, e.seq, pathOf).lost;
  };
  const wide = (start: number, end: number, sourceIn: number, transitionIn?: Clip['transitionIn']): Clip => clip('video', start, end, { assetId: 'ast_wide', sourceIn, ...(transitionIn ? { transitionIn } : {}) });

  it('is how a transition runs, when somebody chose it', () => {
    expect(lostOf(wide(0, 60, 2), wide(60, 120, 20, blend('dissolve', 12, { ease: 'inOut' })))).toEqual([]);
    expect(lostOf(wide(0, 60, 2), wide(60, 120, 20, blend('dissolve', 12, { ease: 'bounce' })))).toEqual(['how some transitions run (evenly there)']);
  });

  it('is a transition for which a file is too short, or another one is in the way', () => {
    expect(lostOf(wide(0, 60, 2), wide(60, 120, 0, blend('dissolve', 12)))).toEqual(['transitions that need more of a file than there is (they are shorter there, moved a little, or a plain cut)']);
    expect(lostOf(wide(0, 60, 2), wide(60, 70, 20, blend('dissolve', 16)), wide(70, 120, 10, blend('dissolve', 16)))).toEqual(['transitions that lie over each other (the later one is shorter there, or a plain cut)']);
  });
});

const KINDS = [[30, 1080, 1920], [23.976, 1920, 1080], [29.97, 1920, 1080], [25, 1080, 1080]] as const;

describe('XML for Premiere and Resolve', () => {
  it.each(KINDS)('can be read again at %s pictures a second', (fps, width, height) => {
    expect(thereAndBack(everything(fps, { width, height }), 'cut.xml', (e) => toXmeml(e.project, e.seq, pathOf))).toEqual([]);
  });

  it.each(ANY)('can be read again whatever is in the timeline (%s)', (seed) => {
    const e = anything(seed);
    // It has no words for pictures that are mirrored or pulled out of shape, and says so.
    for (const { clips } of Object.values(e.project.sequences).flatMap((seq) => seq.tracks)) for (const { transform } of clips) Object.assign(transform, { flipX: false, scaleY: 1 });
    expect(thereAndBack(e, 'cut.xml', () => toXmeml(e.project, e.seq, pathOf), CLOSE)).toEqual([]);
  });

  it('blends two sounds that are the same wave at constant gain', () => {
    const e = editorWith({ tracks: [track('audio', 'Song', [
      clip('audio', 0, 60, { assetId: 'ast_music', sourceIn: 1 }), clip('audio', 60, 120, { assetId: 'ast_music', sourceIn: 9, transitionIn: blend('dissolve', 2, { same: 0.9 }) }),
      clip('audio', 120, 180, { assetId: 'ast_voice', sourceIn: 2, transitionIn: blend('dissolve', 10) }),
    ])] });
    const { text } = toXmeml(e.project, e.seq, pathOf);
    // Both sides of a stereo sound have each of them.
    expect(text.match(/KGAudioTransCrossFade\ddB/g)).toEqual(['0dB', '3dB', '0dB', '3dB'].map((kind) => `KGAudioTransCrossFade${kind}`));
    e.run('open_timeline', { name: 'cut.xml', text });
    expect(e.seq.tracks.flatMap(({ clips }) => clips).map((c) => c.transitionIn?.same)).toEqual([undefined, 1, undefined]);
  });
});

describe('OpenTimelineIO', () => {
  it.each(KINDS)('can be read again at %s pictures a second', (fps, width, height) => {
    expect(thereAndBack(everything(fps, { width, height }), 'cut.otio', (e) => toOtio(e.project, e.seq, pathOf))).toEqual([]);
  });

  it.each(ANY)('can be read again whatever is in the timeline (%s)', (seed) => {
    expect(thereAndBack(anything(seed), 'cut.otio', (e) => toOtio(e.project, e.seq, pathOf), CLOSE)).toEqual([]);
  });
});

describe('XML for Final Cut Pro', () => {
  it.each(KINDS)('can be read again at %s pictures a second', (fps, width, height) => {
    expect(thereAndBack(everything(fps, { width, height }), 'cut.fcpxml', (e) => toFcpxml(e.project, e.seq, pathOf))).toEqual([]);
  });

  it.each(ANY)('can be read again whatever is in the timeline (%s)', (seed) => {
    expect(thereAndBack(anything(seed), 'cut.fcpxml', (e) => toFcpxml(e.project, e.seq, pathOf), CLOSE)).toEqual([]);
  });
});

describe('EDL', () => {
  /** What an EDL can say, on one track of pictures and two of sound. */
  const cuts = (fps: number): Editor => editorWith({ fps, width: 1920, height: 1080, markers: [{ id: 'mrk_1', at: 45, duration: 0, name: 'Look here', color: '#5aa9ff', kind: 'note' }], tracks: [
    track('video', 'Main', [
      clip('video', 0, 90, { assetId: 'ast_wide', sourceIn: 10 }),
      clip('video', 90, 180, { assetId: 'ast_cam', sourceIn: 20, transitionIn: blend('dissolve', 20), audio: { volume: -4 } }),
      clip('image', 180, 240, { assetId: 'ast_still' }),
      clip('video', 260, 320, { assetId: 'ast_wide', sourceIn: 1, speed: 2, preservePitch: false, transitionIn: blend('dissolve', 10), transitionOut: blend('dissolve', 12) }),
      clip('video', 330, 390, { assetId: 'ast_wide', sourceIn: 30, reversed: true }),
      clip('video', 390, 420, { assetId: 'ast_wide', sourceIn: 12.5, speed: 0 }),
      clip('video', 420, 1500, { assetId: 'ast_cam', sourceIn: 14, speed: 0.7, preservePitch: false, audio: { muted: true } }),
    ], { role: 'main' }),
    track('audio', 'Voice', [
      clip('audio', 0, 60, { assetId: 'ast_voice', sourceIn: 0 }),
      clip('audio', 60, 150, { assetId: 'ast_voice', sourceIn: 1.3, transitionIn: blend('dissolve', 10) }),
      clip('audio', 200, 260, { assetId: 'ast_voice', sourceIn: 1.111, audio: { volume: -3, fadeIn: 15, fadeOut: 20 } }),
    ], { role: 'voice' }),
  ] });

  it.each([23.976, 24, 25, 29.97, 30, 50, 59.94, 60])('can be read again at %s pictures a second', (fps) => {
    const e = cuts(fps);
    // The still is not as wide as the frame, and nobody knows how the other program lays it in.
    expect(toEdl(e.project, e.seq, pathOf).lost).toEqual(['places, sizes, crops, opacity and blend modes']);
    expect(thereAndBack(e, 'cut.edl', () => toEdl(e.project, e.seq, pathOf), { except: ['x', 'y', 'width', 'height'] })).toEqual([]);
    expect(e.seq.markers).toMatchObject([{ at: 45, name: 'Look here', color: '#5aa9ff' }]);
  });

  /** Which channels its events are on. A dissolve is a second line of the same event. */
  const channelsOf = (text: string): string[] => [...new Map([...text.matchAll(/^(\d{3})  \S+\s+(\S+)/gm)].map(([, id, channel]) => [id!, channel!])).values()];

  it('shows whoever fills the frame, and the others where nothing else is', () => {
    const e = editorWith({ width: 1920, height: 1080, tracks: [
      track('video', 'Main', [clip('video', 0, 100, { assetId: 'ast_wide', sourceIn: 10 }), clip('video', 100, 300, { assetId: 'ast_cam', sourceIn: 20, transitionIn: blend('dissolve', 20) })], { role: 'main' }),
      track('video', 'Above', [
        clip('video', 40, 80, { assetId: 'ast_wide', sourceIn: 30, transitionIn: blend('dissolve', 10), transitionOut: blend('dissolve', 10) }),
        clip('video', 95, 120, { assetId: 'ast_wide', sourceIn: 40 }),
        clip('image', 200, 340, { assetId: 'ast_still', transform: { scale: 0.3 } }),
        clip('video', 340, 400, { assetId: 'ast_wide', sourceIn: 50 }),
      ]),
      track('video', 'Words', [words('Only now', 30, 90)]),
      track('video', 'Off', [clip('video', 0, 400, { assetId: 'ast_wide' })], { hidden: true, muted: true }),
    ] });
    const { text, lost } = toEdl(e.project, e.seq, pathOf);
    e.run('open_timeline', { name: 'cut.edl', text, fps: 30 });
    expect(e.seq.tracks[0]!.clips.map(({ start, duration, sourceIn, transitionIn: into }) => [start, start + duration, Math.round(sourceIn * 100) / 100, into && [into.type, into.duration, into.align]])).toEqual([
      [0, 40, 10, undefined], [40, 70, 30, ['dissolve', 10, 'start']], [70, 95, 12.33, ['dissolve', 10, 'start']], [95, 120, 40, undefined], [120, 300, 20.67, undefined], [300, 340, 0, undefined], [340, 400, 50, undefined],
    ]);
    expect(lost).toEqual([
      'tracks that are switched off', 'pictures that only cover a part of the frame, such as a logo or a picture in the picture', 'transitions that lie partly below another picture (a plain cut there)', 'titles',
      'places, sizes, crops, opacity and blend modes',
    ].sort((a, b) => lost.indexOf(a) - lost.indexOf(b)));
  });

  it('keeps the sound of the main pictures and the voice, and names the others', () => {
    const e = editorWith({ width: 1920, height: 1080, tracks: [
      track('video', 'Main', [clip('video', 0, 100, { assetId: 'ast_wide', sourceIn: 10 })], { role: 'main' }), track('video', 'Above', [clip('video', 0, 50, { assetId: 'ast_wide', sourceIn: 30 })]),
      track('audio', 'Song', [clip('audio', 0, 100, { assetId: 'ast_music' })], { role: 'music' }), track('audio', 'Talk', [clip('audio', 20, 90, { assetId: 'ast_voice' })], { role: 'voice' }),
    ] });
    const { text, lost } = toEdl(e.project, e.seq, pathOf);
    expect(lost).toEqual(['the sound of "Song", "Above" (there are only two tracks for sound)']);
    expect(channelsOf(text)).toEqual(['V', 'A', 'A2', 'V']);
  });

  it('has one line for a picture and its sound where both are cut in the same places', () => {
    const e = editorWith({ width: 1920, height: 1080, tracks: [
      track('video', 'Main', [
        clip('video', 0, 90, { assetId: 'ast_wide', sourceIn: 10 }), clip('video', 90, 150, { assetId: 'ast_wide', sourceIn: 30, transitionIn: blend('dissolve', 10), transitionOut: blend('dissolve', 10) }),
        clip('video', 160, 200, { assetId: 'ast_wide', sourceIn: 5, audio: { muted: true } }), clip('video', 200, 230, { assetId: 'ast_wide', sourceIn: 2, audio: { muted: true } }),
      ], { role: 'main' }),
      // Of one camera, but the second was moved against its picture.
      track('audio', 'Main sound', [clip('audio', 160, 200, { assetId: 'ast_wide', sourceIn: 5, audio: { volume: -6 } }), clip('audio', 200, 230, { assetId: 'ast_wide', sourceIn: 2.5 })], { role: 'main' }),
    ] });
    const { text } = toEdl(e.project, { ...e.seq, tracks: e.seq.tracks.filter(({ kind }) => kind === 'video') }, pathOf);
    expect(channelsOf(text)).toEqual(['B', 'B', 'B', 'V', 'V']);
    const apart = toEdl(e.project, { ...e.seq, tracks: e.seq.tracks.map((t) => (t.kind === 'video' ? { ...t, muted: true } : t)) }, pathOf);
    expect(channelsOf(apart.text)).toEqual(['V', 'V', 'V', 'B', 'V', 'A']);
    expect(apart.text).toContain('* AUDIO LEVEL AT 01:00:05:10 IS -6.00 DB  (REEL AX A1)');
  });

  it('goes through black in two lines, one to it and one out of it', () => {
    const e = editorWith({ width: 1920, height: 1080, tracks: [
      track('video', 'Main', [
        clip('video', 0, 90, { assetId: 'ast_wide', sourceIn: 10, audio: { muted: true } }), clip('video', 90, 150, { assetId: 'ast_wide', sourceIn: 30, transitionIn: blend('dip', 20, { params: { color: '#000000' } }), audio: { muted: true } }),
      ], { role: 'main' }),
      // Both sounds are at their edges here, and do not blend into each other.
      track('audio', 'Song', [clip('audio', 0, 70, { assetId: 'ast_music', sourceIn: 1, audio: { fadeOut: 12 } }), clip('audio', 70, 150, { assetId: 'ast_music', sourceIn: 5, audio: { fadeIn: 9 } })]),
    ] });
    const { text, lost } = toEdl(e.project, e.seq, pathOf);
    expect(lost).toEqual([]);
    expect(text.split('\r\n').filter((line) => / D /.test(line)).map((line) => line.split(/\s+/).slice(1, 5).join(' '))).toEqual(['BL A D 012', 'AX A D 009', 'BL V D 010', 'AX V D 010']);
    expect(thereAndBack(e, 'cut.edl', () => toEdl(e.project, e.seq, pathOf))).toEqual([]);
  });

  it('says it when there is nothing in a timeline that a list of cuts can hold', () => {
    const e = editorWith({ tracks: [track('video', 'Main', [words('Only now', 0, 90)])] });
    expect(hasCuts(e.seq)).toBe(false);
    expect(() => toEdl(e.project, e.seq, pathOf)).toThrow('An EDL only knows cuts between files, and there are none in this timeline.');
    // Below a colour there may still be something.
    const covered = editorWith({ tracks: [track('video', 'Main', [clip('video', 0, 90, { assetId: 'ast_wide' })], { muted: true }), track('video', 'Red', [clip('solid', 0, 90, { fill: '#ff0000' })])] });
    expect(toEdl(covered.project, covered.seq, pathOf).text).toContain('001  BL       V     C        00:00:00:00 00:00:03:00 01:00:00:00 01:00:03:00');
  });

  it('stays with the clock where the count skips numbers', () => {
    expect([1799, 1800, 17981, 17982].map((frame) => codeOf(frame, 29.97))).toEqual(['00:00:59;29', '00:01:00;02', '00:09:59;29', '00:10:00;00']);
    for (const fps of [23.976, 25, 29.97, 59.94]) {
      expect(drops(fps)).toBe(fps > 29);
      const day = Math.round(exactFps(fps) * 7300);
      const wrong = Array.from({ length: day }, (_, i) => i).filter((frame) => frameOfTimecode(codeOf(frame, fps), fps, drops(fps)) !== frame);
      expect(wrong.slice(0, 5)).toEqual([]);
    }
  });
});

describe('every format', () => {
  it.each(['xmeml', 'fcpxml', 'otio', 'edl'] as const)('finds the copies in a project again, which are all called the same (%s)', (format) => {
    const e = everything();
    const copy = ({ id, name }: Asset): string => `media/${id}/original${/\.\w+$/.exec(name)![0]}`;
    e.project = { ...e.project, assets: Object.fromEntries(Object.values(e.project.assets).map((asset) => [asset.id, { ...asset, files: { original: `/${copy(asset)}` } }])) };
    const { text } = writeTimeline(format, e.project, e.seq, (asset) => `file://localhost/Users/me/data/${copy(asset)}`);
    const { media } = e.run<OpenedTimelines>('open_timeline', { name: 'cut.edl', text, fps: 30 });
    const found = media.filter(({ path }) => path);
    expect(found.length).toBeGreaterThan(4);
    expect(found.filter(({ missing, doubt, path, assetId }) => missing || doubt || !path!.includes(`/${assetId}/`))).toEqual([]);
  });

  it.each(['xmeml', 'fcpxml', 'otio'] as const)('keeps a nested timeline that is silent, and one of which only the sound is used (%s)', (format) => {
    const e = everything();
    const [silent, unseen] = [clip('sequence', 0, 60, { sequenceId: 'seq_inner', audio: { muted: true } }), clip('sequence', 60, 120, { sequenceId: 'seq_inner', sourceIn: 1 })];
    e.project = { ...e.project, sequences: { ...e.project.sequences, [e.seq.id]: { ...e.seq, markers: [], tracks: [track('video', 'Main', [silent]), track('audio', 'Below', [{ ...unseen, kind: 'audio' }])] } } };
    expect(thereAndBack(e, 'cut', () => writeTimeline(format, e.project, e.seq, pathOf))).toEqual([]);
  });

  it.each(['xmeml', 'fcpxml', 'otio', 'edl'] as const)('loses nothing of a simple cut (%s)', (format) => {
    const e = editorWith({ width: 1920, height: 1080, tracks: [
      track('video', 'Main', [clip('video', 0, 100, { assetId: 'ast_wide', sourceIn: 10 }), clip('video', 100, 200, { assetId: 'ast_wide', sourceIn: 30, transitionIn: blend('dissolve', 10) })], { role: 'main' }),
      track('audio', 'Music', [clip('audio', 0, 200, { assetId: 'ast_music', audio: { fadeOut: 30 } })]),
    ] });
    expect(writeTimeline(format, e.project, e.seq, pathOf).lost).toEqual([]);
  });
});
