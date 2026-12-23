import { makeAsset, makeClip, makeProject, makeSequence, makeTrack, type Asset, type CaptionStyle, type Clip, type Track } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { colourWords, compared, heardAndCut, ownManner, sizeLike, type Manner, type Trait } from './manner';

const beats = Array.from({ length: 60 }, (_, i) => i * 0.5);
const film = (more: Partial<Manner> = {}): Manner => ({
  ...heardAndCut(makeAsset({ id: 'ref', kind: 'video', name: 'ref', duration: 30, width: 1080, height: 1920, fps: 30, scenes: [0.05, 2, 4, 5, 7, 9, 12, 14, 18, 22], beats, loudness: -9.4 })),
  colours: { tones: [0.02, 0.1, 0.2, 0.3, 0.45, 0.6, 0.7, 0.75, 0.9], casts: [[0, 0], [-0.03, 0.02], [-0.03, 0.02]], colour: 0.15 },
  captions: { letter: 0.058, y: 0.1, words: 3, lines: 1, seen: 0.8 }, ...more,
});

const files: Record<string, Partial<Asset>> = { talk: { role: 'talking-head', hasAudio: true }, bottle: { role: 'product' }, song: { kind: 'audio', role: 'music', beats, hasAudio: true }, cutout: { hasAlpha: true } };
const clip = (id: string, start: number, duration: number, more: Partial<Clip> = {}): Clip => makeClip('video', { id, start, duration, assetId: 'talk', ...more });
function timeline(tracks: Partial<Track>[]) {
  const seq = makeSequence({ id: 'seq', width: 1080, height: 1920, fps: 30, tracks: tracks.map(({ kind = 'video', ...t }, i) => makeTrack(kind, { id: `t${i}`, ...t })) });
  const assets = Object.fromEntries(Object.entries(files).map(([id, more]) => [id, makeAsset({ id, kind: 'video', name: id, duration: 60, width: 1080, height: 1920, fps: 30, ...more } as Parameters<typeof makeAsset>[0])]));
  return ownManner(makeProject('Test', 'edit', { assets, sequences: { seq }, activeSequenceId: 'seq' }), seq);
}
const style = { size: 86, y: 0.1, maxWords: 3 } as CaptionStyle;
const row = (trait: Trait, theirs: Manner, own: ReturnType<typeof timeline>) => compared(theirs, own, 0.727).find((r) => r.trait === trait)!;

describe('how a film is made', () => {
  it('comes from its cuts, its beats and its loudness, and a cut right at the start is none', () => {
    const { pace, rhythm, loudness } = film();
    expect(pace).toEqual({ shots: 10, perMinute: 20, usual: 2 });
    expect(rhythm).toEqual({ on: 9, of: 9, every: 2 });
    expect(loudness).toBe(-9.4);
    expect(heardAndCut(makeAsset({ id: 'x', kind: 'video', name: 'x', duration: 12 }))).toMatchObject({ pace: { shots: 1 }, rhythm: null, loudness: null });
  });

  it('is told in words', () => {
    expect(compared(film(), timeline([]), 0.727).map((r) => r.theirs)).toEqual([
      '20 shots a minute, mostly 2.0 s each', '9 of 9 cuts on every second beat', 'Size 86, below the middle, up to 3 words at once', 'Warm, strong colours', '-9.4 LUFS',
    ]);
    const none = film({ pace: { shots: 1, perMinute: 2, usual: 30 }, rhythm: null, captions: null, colours: null, loudness: null });
    expect(compared(none, timeline([]), 0.727).every((r) => r.why)).toBe(true);
  });

  it('has colours that people have words for', () => {
    const grey = { casts: [[0, 0], [0, 0], [0, 0]] as [number, number][], colour: 0.09, tones: [0.02, 0.12, 0.2, 0.3, 0.45, 0.55, 0.62, 0.7, 0.9] };
    expect(colourWords(grey)).toBe('Natural light and colours');
    expect(colourWords({ ...grey, tones: [0.14, 0.18, 0.2, 0.22, 0.25, 0.3, 0.35, 0.4, 0.5], colour: 0.05 })).toBe('Dark, soft, muted colours, faded blacks');
    expect(colourWords({ ...grey, casts: [[0, 0], [0.04, -0.01], [0.03, -0.02]] })).toBe('Cool');
  });

  it('gives letters the same height in another font', () => {
    expect(sizeLike({ letter: 0.058 }, 0.727)).toBe(86);
    expect(sizeLike({ letter: 0.058 }, 0.86)).toBe(73);
  });
});

describe('beside the open timeline', () => {
  const slow = timeline([{ role: 'main', clips: [clip('a', 0, 450), clip('b', 450, 300, { assetId: 'bottle' })] }]);

  it('says what is different and what can be done', () => {
    expect(row('pace', film(), slow)).toMatchObject({ ours: '5 shots a minute, mostly 12.5 s each', alike: false, why: null });
    expect(row('beat', film(), slow).why).toContain('music track');
    expect(row('captions', film(), slow)).toMatchObject({ ours: null, alike: false, why: null });
    expect(row('loudness', film(), slow)).toMatchObject({ ours: '-14.0 LUFS', alike: false, why: null });
    expect(row('loudness', film(), slow).note).toContain('turn everything down');
  });

  it('moves no cuts in what people say', () => {
    const song = { kind: 'audio', role: 'music', clips: [makeClip('audio', { id: 'm', start: 0, duration: 720, assetId: 'song' })] } as const;
    const said = { role: 'main', clips: [clip('a', 0, 90), clip('b', 90, 90, { motionLoop: { id: 'punch-in', duration: 90, strength: 1 } })] } as const;
    expect(row('beat', film(), timeline([said as never, song as never])).why).toContain('clip words');
    expect(row('beat', film(), timeline([said as never, { role: 'broll', clips: [clip('x', 0, 50, { assetId: 'bottle' }), clip('y', 50, 35, { assetId: 'cutout' }), clip('z', 85, 40, { assetId: 'bottle' })] }, song as never]))).toMatchObject({ why: null, alike: false });
    // Pictures that lie apart from each other have no cut between them.
    expect(timeline([said as never, { role: 'broll', clips: [clip('x', 0, 50, { assetId: 'bottle' }), clip('y', 60, 35, { assetId: 'cutout' })] }, song as never]).beatTrack).toBeNull();
  });

  it('changes the colours of footage, but not of products, logos and cut-outs', () => {
    expect(timeline([{ role: 'main', clips: [clip('a', 0, 90), clip('b', 90, 90, { assetId: 'bottle' }), clip('c', 180, 90, { assetId: 'cutout' })] }, { locked: true, clips: [clip('d', 0, 30)] }]).footage).toEqual(['a']);
    expect(row('colours', film(), timeline([{ clips: [clip('b', 0, 90, { assetId: 'bottle' })] }])).why).toContain('no footage');
  });

  it('knows what is alike already', () => {
    const own = timeline([
      { role: 'main', clips: Array.from({ length: 12 }, (_, i) => clip(`c${i}`, i * 60, 60, { assetId: i % 2 ? 'bottle' : 'talk' })) },
      { kind: 'audio', role: 'music', clips: [makeClip('audio', { id: 'm', start: 0, duration: 720, assetId: 'song' })] },
      { role: 'captions', captionStyle: style, clips: [makeClip('caption', { id: 'w', start: 0, duration: 30, caption: { words: [], style: {} } })] },
    ]);
    expect(row('pace', film(), own)).toMatchObject({ alike: true, note: 'Yours changes more often than that.' });
    // Also where people speak: nothing has to move there any more.
    expect(row('beat', film(), own)).toMatchObject({ ours: '11 of 11 cuts on every fourth beat', alike: true });
    expect(row('beat', film({ rhythm: { on: 9, of: 9, every: 4 } }), { ...own, rhythm: { on: 9, of: 9, every: 2 } }).alike).toBe(false);
    expect(row('captions', film(), own).alike).toBe(true);
    expect(row('captions', film({ captions: { ...film().captions!, y: 0.3 } }), own).alike).toBe(false);
    expect(row('loudness', film({ loudness: -14.4 }), own).alike).toBe(true);
  });

  it('asks nothing of an empty timeline', () => {
    expect(row('pace', film(), timeline([])).why).toContain('empty');
    expect(row('captions', film(), timeline([])).why).toContain('Nobody');
  });
});
