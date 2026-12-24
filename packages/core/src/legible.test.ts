import { describe, expect, it } from 'vitest';
import { Editor } from './commands/testing';
import { contrast } from './contrast';
import { emptyBrand, makeAsset, makeProject } from './defaults';
import { behindWords, groundFor, inkFor, logoOn, mostOf, showsOn, standsOutOn } from './legible';
import { DEFAULT_TEXT_STYLE } from './textStyles';
import { tonesOf } from './tones';
import type { Asset, TextStyle, Tones } from './types';

type Rgba = [number, number, number, number];

/** A picture painted by a function, for ones small enough to reason about. */
function paint(size: number, color: (x: number, y: number) => Rgba) {
  const data = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) data.set(color(x, y), (y * size + x) * 4);
  return { data, width: size, height: size };
}
const NONE: Rgba = [0, 0, 0, 0];
const WHITE: Rgba = [255, 255, 255, 255];
const NAVY: Rgba = [20, 33, 61, 255];
const RED: Rgba = [217, 72, 15, 255];
const disc = (x: number, y: number, r: number) => Math.hypot(x - 29.5, y - 29.5) < r;

describe('the colour behind a logo', () => {
  const project = { ...makeProject('x', 'edit'), brand: { ...emptyBrand(), colors: ['#ffffff', '#14213d', '#fca311'] } };
  const ground = (picture: ReturnType<typeof paint>, wanted: string) => groundFor(tonesOf(picture), wanted, project);

  it('is the wanted one when the logo shows on it', () => {
    expect(ground(paint(60, (x, y) => (disc(x, y, 24) ? WHITE : NONE)), '#14213d')).toBe('#14213d');
  });

  it('is another one of the brand when it does not', () => {
    // White on orange, and navy on navy.
    expect(ground(paint(60, (x, y) => (disc(x, y, 24) ? WHITE : NONE)), '#fca311')).toBe('#14213d');
    expect(ground(paint(60, (x, y) => (disc(x, y, 24) ? NAVY : NONE)), '#14213d')).toBe('#ffffff');
  });

  it('goes by the outline: what is inside of a logo may have the colour of the ground', () => {
    expect(ground(paint(60, (x, y) => (disc(x, y, 14) ? WHITE : disc(x, y, 24) ? RED : NONE)), '#ffffff')).toBe('#ffffff');
  });

  it('is the paper a logo was saved on, or that would stand there as a box', () => {
    expect(ground(paint(60, (x, y) => (disc(x, y, 24) ? RED : [250, 249, 246, 255])), '#14213d')).toBe('#faf9f6');
  });

  it('sees the outline of a logo that fills its file to the edge', () => {
    expect(tonesOf(paint(40, (x, y) => (x + y < 40 ? NAVY : NONE))).rim!.map((r) => r.color)).toEqual(['#14213d']);
  });

  it('is the best there is for a logo in many colours', () => {
    const many = paint(60, (x, y) => (!disc(x, y, 24) ? NONE : x < 30 ? WHITE : NAVY));
    expect(['#fca311', '#14213d', '#ffffff']).toContain(ground(many, '#14213d'));
  });
});

describe('the version of a logo for a card', () => {
  const seen = (color: string, more: Partial<Tones> = {}): Tones => ({ colors: '', busy: '', rim: [{ color, share: 1 }], ...more });
  const file = (id: string, color: string, more: Partial<Asset> = {}): Asset =>
    makeAsset({ id, kind: 'image', name: `${id}.png`, role: 'logo', width: 1400, height: 520, tones: seen(color, { subject: { x: 0.1, y: 0.2, width: 0.8, height: 0.6 } }), ...more });
  const on = (ground: string, ...files: Asset[]) => logoOn({ assets: Object.fromEntries(files.map((a) => [a.id, a])), brand: { ...emptyBrand(), logoAssetId: 'green' } }, ground)?.id;
  const green = file('green', '#1f3a34');
  const white = file('white', '#fefefe');

  it('is the one of the brand kit as long as it can be seen', () => {
    expect(on('#e8d9b5', white, green)).toBe('green');
  });

  it('is the other one of the library where the first would vanish', () => {
    expect(on('#1f3a34', green, white)).toBe('white');
    // Cut closer to the letters, it is still the same sign.
    expect(on('#1f3a34', green, file('white', '#fefefe', { width: 1120, height: 312, tones: seen('#fefefe') }))).toBe('white');
  });

  it('is never the logo of somebody else, a picture of another kind, or one in a box of its own', () => {
    for (const other of [
      file('partner', '#ffffff', { width: 600, height: 600 }), file('photo', '#ffffff', { role: 'product' }), file('gone', '#ffffff', { status: 'offline' }),
      file('boxed', '#ffffff', { tones: seen('#ffffff', { ground: '#ffffff' }) }),
    ]) expect(on('#1f3a34', green, other), other.id).toBe('green');
  });
});

describe('a product on a card', () => {
  const rim = (color: string): Pick<Tones, 'rim'> => ({ rim: [{ color, share: 1 }] });

  it('is told from it by another colour as well, where a logo needs another lightness', () => {
    for (const [thing, card] of [['#ac4521', '#1f3a34'], ['#2255aa', '#8a1c2b'], ['#3366cc', '#33aa66']] as const) {
      expect(showsOn(rim(thing), card), thing).toBe(0);
      expect(standsOutOn(rim(thing), card), thing).toBe(1);
    }
  });

  it('is lost on its own colour, a little lighter or darker', () => {
    for (const [thing, card] of [['#192f2a', '#1f3a34'], ['#ac4521', '#d8562a'], ['#101010', '#1f2a44'], ['#e8d9b5', '#f3ead9'], ['#7a7a7a', '#5a5a5a']] as const) expect(standsOutOn(rim(thing), card), thing).toBe(0);
  });
});

const style = (fields: Partial<TextStyle> = {}): TextStyle => ({ ...DEFAULT_TEXT_STYLE, ...fields });
const brand = { light: '#ffffff', dark: '#1d3b2a' };
const CREAM = '#f5eede';

describe('letters that can be read', () => {
  it('leaves words alone that can be read already', () => {
    expect(inkFor(style(), { colors: ['#101010'], calm: true }, brand)).toBeNull();
    // They stand on a label of their own, or are held together by an outline.
    expect(inkFor(style({ box: { mode: 'line', color: '#ffffff', padX: 20, padY: 10, radius: 12 }, fill: '#101010', accent: '#101010' }), { colors: [], calm: false }, brand)).toBeNull();
    expect(inkFor(style({ stroke: { color: '#000000', width: 10 } }), { colors: [CREAM], calm: true }, brand)).toBeNull();
  });

  it('does not leave an outline with nothing but the card inside of it', () => {
    // As they come from a photo on which they needed it.
    const outlined = style({ fill: CREAM, accent: CREAM, stroke: { color: '#1d3b2a', width: 10 } });
    expect(inkFor(outlined, { colors: [CREAM], calm: true }, brand)).toMatchObject({ fill: '#1d3b2a', accent: '#1d3b2a', stroke: { width: 0 } });
    expect(inkFor(outlined, { colors: ['#f7c948'], calm: true }, brand)).toBeNull();
    expect(inkFor(style({ fill: '#ffffff', accent: CREAM, stroke: { color: '#1d3b2a', width: 10 } }), { colors: [CREAM], calm: true }, brand)).toEqual({ fill: '#ffffff', accent: '#ffffff' });
  });

  it('writes in the dark colour of the brand on something bright, without a shadow', () => {
    expect(inkFor(style(), { colors: [CREAM], calm: true }, brand)).toEqual({ fill: '#1d3b2a', accent: '#1d3b2a', shadow: { enabled: false } });
  });

  it('draws an outline where it is busy, where it moves and where nobody knows', () => {
    for (const behind of [{ colors: [], calm: false }, { colors: ['#101010', CREAM], calm: true }]) expect(inkFor(style({ size: 90 }), behind, brand)).toMatchObject({ fill: '#ffffff', stroke: { color: '#000000', width: 8 } });
    // Small print would be eaten by an outline.
    expect(inkFor(style({ size: 26 }), { colors: [], calm: false }, brand)).toMatchObject({ box: { mode: 'line' } });
  });

  it('puts the colour of a card around letters that cross what stands on it', () => {
    const can = { colors: [CREAM, '#19302a'], calm: false, shares: [{ [CREAM]: 0.6, '#19302a': 0.4 }] };
    expect(inkFor(style({ size: 90 }), can, brand)).toEqual({ fill: '#1d3b2a', accent: '#1d3b2a', stroke: { color: CREAM, width: 8 }, shadow: { enabled: false } });
    expect(inkFor(style({ size: 26 }), can, brand)).toMatchObject({ fill: '#1d3b2a', box: { mode: 'line', color: CREAM } });
    // Then it can be read, and nothing changes any more.
    expect(inkFor(style({ size: 90, ...inkFor(style({ size: 90 }), can, brand), box: style().box, shadow: style().shadow } as Partial<TextStyle>), can, brand)).toBeNull();
    // When there is another card after a cut, one colour will not do, and the brand's dark one holds light letters together on both.
    expect(inkFor(style({ size: 90 }), { ...can, shares: [...can.shares, { '#19302a': 1 }] }, brand)).toMatchObject({ fill: '#ffffff', stroke: { color: '#1d3b2a' } });
    expect(inkFor(style({ size: 90 }), { ...can, shares: [...can.shares, { '#19302a': 0.3, '#ffffff': 0.3 }] }, brand)).toMatchObject({ fill: '#ffffff', stroke: { color: '#000000' } });
  });

  it('keeps the second colour, a little darker where it would only just be missed', () => {
    const accent = (color: string) => inkFor(style({ accent: color }), { colors: [CREAM], calm: true }, brand)!.accent!;
    expect(accent('#b3123a')).toBe('#b3123a');
    expect(accent('#ee7b3a')).not.toBe('#ee7b3a');
    expect(contrast(accent('#ee7b3a'), CREAM)).toBeGreaterThanOrEqual(3);
    expect(accent('#d7f64a')).toBe('#1d3b2a');
  });

  it('puts letters on a button that can be told from the button', () => {
    const button = style({ fill: '#101010', accent: '#101010', box: { mode: 'block', color: '#1d3b2a', padX: 70, padY: 30, radius: 999 } });
    const ink = inkFor(button, { colors: [CREAM], calm: true }, brand)!;
    expect(contrast(ink.fill!, '#1d3b2a')).toBeGreaterThan(4.5);
    expect(ink.stroke).toBeUndefined();
  });
});

describe('what lies behind words', () => {
  const dash = (n: number) => '------'.repeat(n);
  /** Black at the top, cream below. */
  const cap: Tones = { colors: '101010'.repeat(24) + 'f5eede'.repeat(40), busy: '0'.repeat(64) };

  function lab(tones?: Tones, extra: Partial<Asset> = {}) {
    const e = new Editor();
    const shot = makeAsset({ id: 'ast_shot', kind: 'image', name: 'shot.png', width: 1080, height: 1920, ...(tones ? { tones } : {}), ...extra });
    e.project = { ...e.project, assets: { ...e.project.assets, ast_shot: shot } };
    const words = (y: number, at = 0) => {
      const { clipId } = e.run<{ clipId: string }>('add_text', { text: 'Hello you', at, duration: 2, y });
      const track = e.seq.tracks.find((t) => t.clips.some((c) => c.id === clipId))!;
      return behindWords(e.project, e.seq, track.clips.find((c) => c.id === clipId)!, track);
    };
    return { e, words };
  }

  it('is the part of the picture they stand on', () => {
    const { e, words } = lab(cap);
    e.run('add_clip', { assetId: 'ast_shot', at: 0, duration: 5 });
    expect(words(-0.35)).toMatchObject({ colors: ['#101010'], calm: true });
    expect(words(0.2)).toMatchObject({ colors: ['#f5eede'], calm: true });
  });

  it('follows a picture that was moved and made larger', () => {
    const { e, words } = lab(cap);
    const { clipId } = e.run<{ clipId: string }>('add_clip', { assetId: 'ast_shot', at: 0, duration: 5 });
    e.run('set_clip', { clipIds: [clipId], scale: 2, y: 0.4 });
    expect(words(0).colors).toEqual(['#101010']);
  });

  it('looks through a cut-out at what is below', () => {
    const { e, words } = lab({ colors: dash(32) + '101010'.repeat(32), busy: '0'.repeat(64), rim: [] }, { hasAlpha: true });
    e.run('add_solid', { color: '#f5eede', at: 0, duration: 5, role: 'main' });
    e.run('add_clip', { assetId: 'ast_shot', at: 0, duration: 5, role: 'broll' });
    expect(words(-0.25)).toMatchObject({ colors: ['#f5eede'], calm: true });
    expect(words(0.25).colors).toEqual(['#101010']);
  });

  it('is nothing anybody could rely on over a film, or over a picture nobody has looked at', () => {
    const { e, words } = lab();
    e.run('add_clip', { assetId: 'ast_tall', at: 0, duration: 3 });
    e.run('add_clip', { assetId: 'ast_shot', at: 3, duration: 3 });
    expect(words(0, 0.5).calm).toBe(false);
    expect(words(0, 3.5).calm).toBe(false);
  });

  it('knows how much of the place has a colour, at the moment most of it does', () => {
    const { e, words } = lab({ colors: ('ffffff'.repeat(4) + '101010' + 'ffffff'.repeat(3)).repeat(8), busy: '0'.repeat(64) });
    e.run('add_clip', { assetId: 'ast_shot', at: 0, duration: 1 });
    e.run('add_solid', { color: '#101010', at: 1, duration: 3, role: 'main' });
    const pale = mostOf(words(0), (color) => color === '#ffffff');
    expect(pale).toBeGreaterThan(0.5);
    expect(pale).toBeLessThan(0.9);
    expect(mostOf(words(0), (color) => color === '#101010')).toBeCloseTo(1);
  });

  it('counts every shot the words are shown over', () => {
    const { e, words } = lab(cap);
    e.run('add_clip', { assetId: 'ast_shot', at: 0, duration: 1 });
    e.run('add_solid', { color: '#ffffff', at: 1, duration: 3, role: 'main' });
    expect(words(-0.35).colors).toEqual(['#101010', '#ffffff']);
  });
});
