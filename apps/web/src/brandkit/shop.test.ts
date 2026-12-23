import { emptyBrand, FONTS } from '@cutroom/core';
import { expect, it } from 'vitest';
import { brandOfShop, newToKit } from './shop';

const shop = (look: Parameters<typeof brandOfShop>[0]['look'], over = {}) => brandOfShop({ url: 'https://www.amberandoak.example/fig', brand: 'Amber & Oak', look, ...over }, FONTS);

it('takes the colours of a shop as they are, and the closest typeface there is', () => {
  expect(shop({ text: '#343f32', ground: '#f6f1e6', accent: '#b4682a', headingFont: 'Georgia,serif', bodyFont: 'Georgia,serif' })).toEqual({
    kit: { name: 'Amber & Oak', website: 'amberandoak.example', colors: ['#343f32', '#f6f1e6', '#b4682a'], headingFont: 'DM Serif Display', bodyFont: 'Inter', captionPreset: 'editorial' }, instead: 'Georgia',
  });
});

it('knows a typeface that is here, also under the name a web kit gives it', () => {
  expect(shop({ headingFont: '__Playfair_Display_ab12, serif', bodyFont: "'Poppins', sans-serif" })).toMatchObject({ kit: { headingFont: 'Playfair Display', bodyFont: 'Poppins' }, instead: null });
  expect(shop({ headingFont: 'International Grotesque, sans-serif' })).toMatchObject({ kit: { headingFont: 'Inter' }, instead: 'International Grotesque' });
});

it('leaves out colours nobody could read, and says nothing about a page that says nothing', () => {
  expect(shop({ text: '#cccccc', ground: '#ffffff', accent: '#ff0000' })!.kit.colors).toBeUndefined();
  expect(shop({ text: '#111111', ground: '#ffffff' })!.kit.colors).toEqual(['#111111', '#ffffff', '#111111']);
  expect(shop(undefined, { brand: '' })).toBeNull();
});

it('brings quiet captions along with quiet titles, unless somebody chose others', () => {
  const { kit } = shop({ headingFont: 'Georgia, serif' })!;
  expect(newToKit(kit, emptyBrand()).captionPreset).toBe('editorial');
  expect(newToKit(kit, { ...emptyBrand(), captionPreset: 'native' }).captionPreset).toBeUndefined();
  expect(shop({ headingFont: 'Poppins' })!.kit.captionPreset).toBeUndefined();
});

it('never writes over a name or an address that is there', () => {
  const { kit } = shop({ text: '#343f32', ground: '#f6f1e6', accent: '#b4682a' })!;
  expect(newToKit(kit, { ...emptyBrand(), name: 'A&O', colors: ['#343f32', '#f6f1e6', '#b4682a', '#ffffff'] })).toEqual({ website: 'amberandoak.example' });
});
