import { emptyBrand, findClip, makeProject, runCommand, TITLE_PRESETS, type BrandKit } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { brandedTitle, brandStyle } from './titles';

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

  it('does not put an accent on a card where nobody could read it', () => {
    expect(brandStyle('quote', brand({ colors: ['#ffffff', '#111111', '#fff3a0'] }))).toEqual({});
    expect(brandStyle('quote', brand({ colors: ['#ffffff', '#111111', '#b3123a'] }))).toEqual({ accent: '#b3123a' });
  });

  it('keeps handwriting handwritten', () => {
    expect(brandStyle('handwritten', brand({ headingFont: 'Anton', bodyFont: 'Poppins' }))).toEqual({});
  });
});
