import { shotAt, shotParts } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { ruleOf } from '../finding';
import { Film } from '../testing';

const ABOUT = ['logo-off-frame', 'logo-covered', 'crowded', 'product-off-frame', 'product-covered', 'logo-on-face', 'under-buttons', 'on-words', 'off-frame'];
const about = (film: Film): string[] => film.check().map(ruleOf).filter((rule) => ABOUT.includes(rule));

/** A closing card: a bottle that was cut out, the logo, a line and a button, all in their places. */
function card(aspect: '9:16' | '4:5' | '16:9' = '9:16', kind: 'ad' | 'clip' = 'ad') {
  const film = new Film(kind).asset('still', { width: 1000, height: 2000, hasAlpha: true, role: 'cutout', tones: { colors: '224433'.repeat(64), busy: '0'.repeat(64), subject: { x: 0.3, y: 0.05, width: 0.4, height: 0.9 } } });
  film.run('set_brand', { logoAssetId: 'logo' });
  film.run('set_sequence', { aspect });
  film.run('add_solid', { color: '#f1ece0', at: 0, duration: 4, role: 'main' });
  for (const assetId of ['still', 'logo']) film.run('add_clip', { assetId, at: 0, duration: 4, role: 'overlay' });
  film.run('add_text', { text: '$34, free returns', at: 0, duration: 4 });
  film.run('add_text', { text: 'Shop now', at: 0, duration: 4, preset: 'button', beat: 'cta' });
  film.run('arrange_shot', {});
  const { product, logo, button } = shotAt(film.project, film.seq, 30)!;
  return { film, product: product!.id, logo: logo!.id, button: button!.id };
}

describe('cards', () => {
  it.each(['9:16', '4:5', '16:9'] as const)('are fine once they are arranged, in %s', (aspect) => {
    expect(about(card(aspect).film)).toEqual([]);
  });

  it('show a logo that the apps would cover, and put it right', () => {
    const { film, logo } = card();
    film.run('set_clip', { clipIds: [logo], x: -0.3, y: -0.45 });
    expect(film.found('logo-covered')).toMatchObject([{ severity: 'problem', clipIds: [logo], fix: { label: 'Arrange the card' } }]);
    expect(film.found('logo-covered')[0]!.detail).toBe('Meta and TikTok draw a menu there. Nobody would see who this is from.');
    expect(film.fix('logo-covered')).toEqual([]);
    expect(about(film)).toEqual([]);
  });

  it('show a product without its cap', () => {
    const { film, product } = card('4:5');
    film.run('set_clip', { clipIds: [product], y: -0.4 });
    expect(film.found('product-off-frame')).toMatchObject([{ severity: 'tip', clipIds: [product] }]);
    film.fix('product-off-frame');
    expect(about(film)).toEqual([]);
    film.run('set_sequence', { aspect: '9:16' });
    film.run('set_clip', { clipIds: [product], y: -0.3, scale: 0.4 });
    expect(film.found('product-covered')).toHaveLength(1);
    film.fix('product-covered');
    expect(about(film)).toEqual([]);
  });

  it('show things that lie on each other, as one finding', () => {
    const { film, product, logo, button } = card();
    const place = film.seq.tracks.flatMap((t) => t.clips).find((c) => c.id === product)!.transform;
    film.run('set_clip', { clipIds: [logo, button], x: place.x, y: place.y });
    expect(film.found('crowded')).toHaveLength(1);
    expect(film.found('crowded')[0]!.detail).toMatch(/^On this card the logo and the product, "Shop now" and the product and "Shop now" and the logo are in the same place\.$/);
    film.fix('crowded');
    expect(about(film)).toEqual([]);
  });

  it('see a product that grows until it touches the rest, and let it grow in its place', () => {
    const { film, product } = card();
    const { scale, y } = film.seq.tracks.flatMap((t) => t.clips).find((c) => c.id === product)!.transform;
    film.run('set_keyframes', { clipId: product, path: 'transform.scale', keys: [{ t: 0, v: scale }, { t: 2, v: scale * 2.4 }] });
    film.run('set_keyframes', { clipId: product, path: 'transform.y', keys: [{ t: 0, v: y + 0.1 }, { t: 1, v: y }] });
    expect(film.found('crowded')).toMatchObject([{ fix: { label: 'Arrange the card' } }]);
    film.fix('crowded');
    expect(about(film)).toEqual([]);
    const { keyframes } = film.seq.tracks.flatMap((t) => t.clips).find((c) => c.id === product)!;
    const [small, large] = keyframes['transform.scale']!.map((k) => k.v);
    expect(large! / small!).toBeCloseTo(2.4);
    const [low, high] = keyframes['transform.y']!.map((k) => k.v);
    expect(low! - high!).toBeCloseTo(0.1);
  });

  it('may show a review in the place of a title', () => {
    const film = new Film('ad').asset('still', { width: 3000, height: 2000, role: 'product' });
    film.run('set_product', { name: 'Fig & Cedar candle', imageAssetIds: ['still'], proof: [{ kind: 'testimonial', text: 'My whole flat smells like a cabin.', source: 'Priya' }] });
    const [review] = film.project.ad.product.proof;
    const beat = { role: 'proof' as const, vo: '"My whole flat smells like a cabin."', assetId: 'still', review: review!.id, seconds: 4 };
    const { scriptId } = film.run('add_script', { title: 'Photos', beats: [{ role: 'hook', overlay: 'Christmas', seconds: 3 }, beat] }) as { scriptId: string };
    film.run('build_ads', { scriptIds: [scriptId], aspects: ['9:16'] });
    const told = film.seq.tracks.flatMap((t) => t.clips).find((c) => c.card?.template === 'review')!;
    expect(told.seat).toBeDefined();
    expect(about(film)).toEqual([]);
    const { x, y } = shotAt(film.project, film.seq, told.start)!.product!.transform;
    film.run('set_clip', { clipIds: [told.id], x, y });
    expect(film.found('crowded')[0]!.detail).toMatch(/^On this card "Review: My whole flat .*" and the product are in the same place\.$/);
  });

  it('are left alone on a locked track', () => {
    const { film, logo } = card();
    film.run('set_clip', { clipIds: [logo], y: -0.45 });
    film.run('set_track', { trackId: film.seq.tracks.find((t) => t.clips.some((c) => c.id === logo))!.id, locked: true });
    expect(film.found('logo-covered')[0]!.fix).toBeUndefined();
  });

  it('show a logo that has the colour of its card', () => {
    const inColor = (color: string) => ({ role: 'logo' as const, width: 1400, height: 520, hasAlpha: true, tones: { colors: '', busy: '', rim: [{ color, share: 1 }] } });
    const closing = () => {
      const film = new Film('ad').asset('logo', inColor('#1f3a34')).asset('still', inColor('#5a5a5a'));
      film.run('set_brand', { logoAssetId: 'logo', colors: ['#e8d9b5', '#1f3a34', '#d8562a'] });
      film.run('add_solid', { color: '#1f3a34', at: 0, duration: 3, role: 'main' });
      const { clipId } = film.run('add_clip', { assetId: 'logo', at: 0, duration: 3, role: 'overlay' });
      film.run('set_clip', { clipIds: [clipId as string], scale: 0.4 });
      return film;
    };
    const shown = (film: Film) => film.seq.tracks.flatMap((t) => t.clips).map((c) => c.assetId ?? c.fill);
    // The only other version is no better, so the card gives way.
    const alone = closing();
    expect(alone.found('logo-lost')).toMatchObject([{ severity: 'problem', fix: { label: 'Arrange the card' } }]);
    expect(alone.fix('logo-lost')).toEqual([]);
    expect(shown(alone)).toEqual(['#e8d9b5', 'logo']);
    const both = closing().asset('still', inColor('#fefefe'));
    expect(both.found('logo-lost')).toMatchObject([{ fix: { label: 'Use the version for this colour' } }]);
    expect(both.fix('logo-lost')).toEqual([]);
    expect(shown(both)).toEqual(['#1f3a34', 'still']);
  });

  it('know every part of a card', () => {
    const { film } = card();
    expect(shotParts(shotAt(film.project, film.seq, 30)!)).toHaveLength(4);
  });
});

describe('a logo over a film', () => {
  const film = (y: number, kind: 'ad' | 'clip' = 'ad') => {
    const f = new Film(kind);
    f.run('add_clip', { assetId: 'talk', at: 0, duration: 6 });
    const { clipId } = f.run('add_clip', { assetId: 'logo', at: 0, duration: 6, role: 'overlay' });
    f.run('set_clip', { clipIds: [clipId as string], scale: 0.2, y });
    return f;
  };
  it('is moved out from under the header', () => {
    const f = film(-0.44);
    expect(f.found('logo-covered')).toMatchObject([{ fix: { label: 'Move it down' } }]);
    expect(f.fix('logo-covered')).toEqual([]);
    expect(about(film(-0.3))).toEqual([]);
  });
  it('is moved back into the picture', () => {
    const f = film(-0.52);
    expect(f.found('logo-off-frame')).toHaveLength(1);
    f.fix('logo-off-frame');
    expect(about(f)).toEqual([]);
  });
  it('is kept off faces', () => {
    const f = film(-0.15).asset('talk', { faces: { interval: 0.5, samples: Array.from({ length: 80 }, () => [{ x: 0.5, y: 0.35, w: 0.5, h: 0.3 }]) } });
    expect(f.found('logo-on-face')).toHaveLength(1);
    f.fix('logo-on-face');
    expect(about(f)).toEqual([]);
  });
});
