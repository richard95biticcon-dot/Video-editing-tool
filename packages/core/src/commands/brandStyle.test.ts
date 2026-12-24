import { describe, expect, it } from 'vitest';
import { shadeOn } from '../captionLook';
import { contrast } from '../contrast';
import { emptyBrand, makeProject } from '../defaults';
import { TITLE_PRESETS, titlePreset } from '../textStyles';
import { findClip } from '../timeline';
import type { BrandKit } from '../types';
import { brandedTitle, brandStyle, CLEAR_LINES } from './brandStyle';
import { runCommand } from './index';

const brand = (fields: Partial<BrandKit>): BrandKit => ({ ...emptyBrand(), ...fields });

describe('title presets in the brand kit', () => {
  it('leaves every preset alone while the brand kit is untouched', () => {
    for (const { id } of TITLE_PRESETS) expect(brandStyle(id, emptyBrand())).toEqual({});
  });

  it('shows exactly what the add_text command will make', () => {
    const own = brand({ colors: ['#fff8ee', '#0f173c', '#dc2626'], headingFont: 'Anton', bodyFont: 'Poppins' });
    for (const { id } of TITLE_PRESETS) {
      const { project, output } = runCommand(makeProject('Test', 'edit'), 'add_text', { text: 'Hello', at: 0, preset: id, style: brandStyle(id, own) });
      const { clip } = findClip(project.sequences[project.activeSequenceId]!, (output as { clipId: string }).clipId)!;
      expect(brandedTitle(id, own), id).toEqual(clip.text!.style);
    }
  });

  it('fills a button with the accent and picks type that reads on it', () => {
    expect(brandStyle('button', brand({ colors: ['#ffffff', '#111111', '#0f173c'] }))).toMatchObject({ fill: '#ffffff', box: { color: '#0f173c' } });
  });

  it('takes another shade of the accent for a card on which nobody could read it', () => {
    expect(brandStyle('quote', brand({ colors: ['#ffffff', '#111111', '#b3123a'] }))).toEqual({ accent: '#b3123a' });
    for (const [preset, mint] of [['quote', '#fff3a0'], ['native', '#8fd3ae']] as const) {
      const { accent } = brandStyle(preset, brand({ colors: ['#ffffff', '#111111', mint] }));
      expect(contrast(accent!, '#ffffff')).toBeGreaterThanOrEqual(4.5);
      expect(accent).not.toBe(titlePreset(preset).style.accent);
      expect(accent).toBe(shadeOn(mint, '#ffffff'));
    }
  });

  it('shows one hand in all of them when that is wanted', () => {
    expect(['headline', 'price', 'stat', 'step'].map((id) => brandStyle(id, emptyBrand(), true).font)).toEqual(Array(4).fill(emptyBrand().headingFont));
    expect(['native', 'button', 'quote'].map((id) => brandStyle(id, emptyBrand(), true).font)).toEqual(Array(3).fill(emptyBrand().bodyFont));
    expect(brandStyle('handwritten', emptyBrand(), true)).toEqual({});
    // The heavy font of the price has one weight, which would be thin in another.
    expect(brandStyle('price', emptyBrand(), true).weight).toBe(900);
  });

  it('gives two lines enough room when the letters are those of the brand', () => {
    const poppins = brand({ headingFont: 'Poppins' });
    // Close lines are set for the font of the preset. In Poppins the tail of a "g" would touch the line below.
    expect(['headline', 'price', 'stat', 'question'].map((id) => brandedTitle(id, poppins).lineHeight)).toEqual(Array(4).fill(CLEAR_LINES));
    // Capitals have no tails, and lines that are further apart stay so.
    expect(brandedTitle('shout', poppins).lineHeight).toBe(titlePreset('shout').style.lineHeight);
    expect(brandedTitle('quote', brand({ bodyFont: 'Poppins' })).lineHeight).toBe(titlePreset('quote').style.lineHeight);
    expect(brandStyle('step', poppins)).not.toHaveProperty('lineHeight');
  });

  it('is as heavy as the brand sets its headings, and nothing else is', () => {
    const own = brand({ headingFont: 'Poppins', headingWeight: 600, bodyFont: 'Poppins' });
    expect(['headline', 'shout', 'question', 'price', 'stat', 'step'].map((id) => brandedTitle(id, own).weight)).toEqual(Array(6).fill(600));
    for (const id of ['button', 'badge', 'quote', 'handwritten', 'disclaimer']) expect(brandedTitle(id, own).weight, id).toBe(brandedTitle(id, { ...own, headingWeight: 900 }).weight);
    // It belongs to the font the app starts with as well.
    expect(brandStyle('headline', brand({ headingWeight: 700 }))).toEqual({ font: emptyBrand().headingFont, weight: 700 });
  });

  it('keeps handwriting handwritten', () => {
    expect(brandStyle('handwritten', brand({ headingFont: 'Anton', bodyFont: 'Poppins' }))).toEqual({});
  });
});
