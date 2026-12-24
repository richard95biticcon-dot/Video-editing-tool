import { describe, expect, it } from 'vitest';
import { CAPTION_PRESETS, captionPreset } from './captions';
import { brandedCaptions, captionLabel, captionsFor, shadeAmongWhite, shadeOn } from './captionLook';
import { contrast } from './contrast';
import { emptyBrand } from './defaults';
import { labOf, rgbOf } from './kept';
import type { BrandKit } from './types';

const halden: BrandKit = { ...emptyBrand(), colors: ['#183c2e', '#f1ece0', '#183c2e'], headingFont: 'Archivo Black', bodyFont: 'DM Sans' };

describe('ready-made captions', () => {
  it('keep their own character without a brand', () => {
    for (const { id } of CAPTION_PRESETS) expect(brandedCaptions(id, emptyBrand())).toEqual(captionPreset(id));
  });

  it('mark the spoken word in the colour of the brand, light enough to be read', () => {
    for (const { id } of CAPTION_PRESETS) {
      const [plain, style] = [captionPreset(id), brandedCaptions(id, halden)];
      if (style.animation === 'box') {
        expect(style.activeBox, id).toBe('#183c2e');
        expect(contrast(style.activeColor, style.activeBox), id).toBeGreaterThan(4.5);
      } else if (plain.activeColor === plain.fill) expect(style.activeColor, id).toBe(style.fill);
      else expect(contrast(style.activeColor, style.box.mode === 'none' ? '#000000' : style.box.color), id).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('write in the light colour of the brand where they were white, as long as it is as bright', () => {
    expect(brandedCaptions('punch', halden).fill).toBe('#f1ece0');
    expect(brandedCaptions('native', halden).fill).toBe('#111111');
    expect(brandedCaptions('punch', { ...halden, colors: ['#183c2e', '#9a8f78', '#183c2e'] }).fill).toBe('#ffffff');
  });

  it('take the fonts of the brand where the typeface is not the point', () => {
    expect(brandedCaptions('punch', halden).font).toBe('Archivo Black');
    expect(brandedCaptions('native', halden).font).toBe('DM Sans');
    expect(brandedCaptions('comic', halden).font).toBe(captionPreset('comic').font);
  });

  it('give way to a look that somebody has saved', () => {
    const own = { ...captionPreset('native'), size: 61 };
    const chosen = captionsFor({ captionPreset: 'punch', captionStyle: own }, halden);
    expect(chosen).toEqual(own);
    expect(chosen).not.toBe(own);
    expect(captionsFor({ captionPreset: 'punch' }, halden)).toEqual(brandedCaptions('punch', halden));
  });
});

describe('a label behind captions', () => {
  const brisk: BrandKit = { ...emptyBrand(), colors: ['#e8d9b5', '#1f3a34', '#d8562a'] };

  it('comes in a colour of the brand on which every word can be read, and takes over from the outline', () => {
    for (const brand of [emptyBrand(), halden, brisk]) for (const { id } of CAPTION_PRESETS) {
      const style = brandedCaptions(id, brand);
      if (style.box.mode !== 'none') continue;
      const next = { ...style, ...captionLabel(style, 'line', brand) };
      for (const letters of [next.fill, next.accent, ...(next.animation === 'box' ? [] : [next.activeColor])]) expect(contrast(letters, next.box.color), `${id} ${letters}`).toBeGreaterThanOrEqual(4.5);
      expect([next.box.mode, next.stroke.width, next.shadow.enabled]).toEqual(['line', 0, false]);
    }
    expect(captionLabel(brandedCaptions('clean', brisk), 'block', brisk).box!.color).toBe('#1f3a34');
  });

  it('can be left out, and then an outline holds the letters together', () => {
    for (const id of ['native', 'broadcast', 'terminal']) {
      const style = brandedCaptions(id, brisk);
      const next = { ...style, ...captionLabel(style, 'none', brisk) };
      expect(next.stroke.width, id).toBeGreaterThanOrEqual(3);
      for (const letters of [next.fill, next.activeColor, next.accent]) expect(contrast(letters, next.stroke.color), `${id} ${letters}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('keeps its colour when it only changes its shape', () => {
    const style = brandedCaptions('broadcast', brisk);
    expect(captionLabel(style, 'line', brisk)).toEqual({ box: { ...style.box, mode: 'line' } });
    expect(captionLabel(style, 'block', brisk)).toEqual({});
  });
});

describe('a word among white ones', () => {
  const lch = (hex: string) => {
    const [l, a, b] = labOf(rgbOf(hex));
    return { l, chroma: Math.hypot(a, b), hue: (Math.atan2(b, a) * 180) / Math.PI };
  };

  it('is the lighter the duller its colour is, and stays in its hue', () => {
    for (const color of ['#183c2e', '#14213d', '#3d2b1f']) {
      const [was, is] = [lch(color), lch(shadeAmongWhite(color)!)];
      expect(is.l, color).toBeGreaterThan(0.74);
      expect(is.chroma, color).toBeGreaterThan(was.chroma * 1.5);
      expect(Math.abs(is.hue - was.hue), color).toBeLessThan(4);
      expect(contrast(shadeAmongWhite(color)!, '#000000'), color).toBeGreaterThan(8);
    }
  });

  it('keeps a vivid colour as it is, so that a red never turns pink', () => {
    for (const color of ['#ff8a3d', '#d7f64a', '#ffd400']) expect(shadeAmongWhite(color)).toBe(color);
    const [was, is] = [lch('#e60023'), lch(shadeAmongWhite('#e60023')!)];
    expect(is.l - was.l).toBeLessThan(0.03);
    expect(is.chroma).toBeGreaterThan(was.chroma - 0.01);
  });

  it('has the colour of the look where the brand has none, such as black or cream', () => {
    for (const color of ['#000000', '#808080', '#fff6e5']) {
      expect(shadeAmongWhite(color)).toBeNull();
      const style = brandedCaptions('punch', { ...emptyBrand(), colors: ['#ffffff', '#111111', color] });
      expect([style.activeColor, style.accent]).toEqual([captionPreset('punch').activeColor, captionPreset('punch').accent]);
    }
    // On a label it only has to be read there.
    const label = brandedCaptions('native', { ...emptyBrand(), colors: ['#ffffff', '#111111', '#183c2e'] });
    expect(label.accent).toBe('#183c2e');
  });
});

it('a shade stays in its hue', () => {
  expect(shadeOn('#ffd400', '#000000')).toBe('#ffd400');
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(shadeOn('#183c2e', '#000000').slice(i, i + 2), 16)) as [number, number, number];
  expect(g).toBeGreaterThan(b);
  expect(b).toBeGreaterThan(r);
});
