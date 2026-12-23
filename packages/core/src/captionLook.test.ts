import { describe, expect, it } from 'vitest';
import { CAPTION_PRESETS, captionPreset } from './captions';
import { brandedCaptions, captionsFor, shadeOn } from './captionLook';
import { contrast } from './contrast';
import { emptyBrand } from './defaults';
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
      } else if (plain.activeColor === plain.fill) expect(style.activeColor, id).toBe(plain.fill);
      else expect(contrast(style.activeColor, style.box.mode === 'none' ? '#000000' : style.box.color), id).toBeGreaterThanOrEqual(4.5);
    }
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

it('a shade stays in its hue', () => {
  expect(shadeOn('#ffd400', '#000000')).toBe('#ffd400');
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(shadeOn('#183c2e', '#000000').slice(i, i + 2), 16)) as [number, number, number];
  expect(g).toBeGreaterThan(b);
  expect(b).toBeGreaterThan(r);
});
