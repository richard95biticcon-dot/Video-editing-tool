import { describe, expect, it } from 'vitest';
import { captionsFor } from '../captionLook';
import { captionPreset } from '../captions';
import { beginFor } from '../clients';
import { emptyBrand } from '../defaults';
import { areaFor, captionHeight } from '../safe';
import { Editor } from './testing';

const words = Array.from({ length: 60 }, (_, i) => ({ text: i % 10 === 9 ? 'end.' : `w${i}`, start: 10 + i * 0.4, end: 10.35 + i * 0.4 }));
const editor = (): Editor => new Editor({ transcripts: { ast_wide: { assetId: 'ast_wide', language: 'en', provider: 'test', words } } });
const OWN = { font: 'Anton', fill: '#ffd23f', maxWords: 2 };

const moment = (e: Editor) => {
  const { candidates } = e.run<{ candidates: { id: string }[] }>('add_candidates', { assetId: 'ast_wide', candidates: [{ start: 10, end: 30, title: 'The turn' }] });
  e.run('build_clips', { candidateIds: [candidates[0]!.id] });
  return e.track('captions');
};

describe('the look of new captions', () => {
  it('is what clips are made with, and stands clear of the buttons of the apps', () => {
    const e = editor();
    e.run('set_usual_captions', { where: ['clips'], preset: 'clean', style: { ...OWN, y: 0.45 } });
    expect(e.project.clip.recipe).toMatchObject({ captionPreset: 'clean', captionStyle: { preset: 'clean', ...OWN } });
    expect([e.project.ad.captionStyle, e.project.brand.captionStyle]).toEqual([undefined, undefined]);
    const { captionStyle, clips } = moment(e);
    expect(captionStyle).toMatchObject({ preset: 'clean', ...OWN });
    expect(clips.every((c) => c.caption!.words.length <= 2)).toBe(true);
    expect(captionStyle!.y + captionHeight(captionStyle!, e.seq) / 2).toBeLessThanOrEqual(0.5 - areaFor(e.project, e.seq)!.bottom + 0.001);
    // The recipe stays as it was set.
    expect(e.project.clip.recipe.captionStyle!.y).toBe(0.45);
  });

  it('is what ads are written with, also before anybody has spoken', () => {
    const e = editor();
    e.run('set_usual_captions', { where: ['ads'], style: OWN });
    const { scriptId } = e.run<{ scriptId: string }>('add_script', { title: 'Short', beats: [{ role: 'hook', vo: 'Stop scrolling and look at this now.', seconds: 3, assetId: 'ast_tall' }, { role: 'cta', overlay: 'Shop now', seconds: 2, assetId: 'ast_tall' }] });
    e.run('build_ads', { scriptIds: [scriptId], aspects: ['9:16'] });
    const { captionStyle, clips } = e.track('captions');
    expect(captionStyle).toMatchObject({ preset: 'punch', ...OWN });
    expect(clips.length).toBeGreaterThan(2);
  });

  it('is the one of the brand wherever nothing else was chosen', () => {
    const e = editor();
    e.run('set_brand', { captionPreset: 'clean' });
    e.run('add_clip', { assetId: 'ast_wide', at: 0, from: 10, to: 20 });
    e.run('add_captions', {});
    expect(e.track('captions').captionStyle!.preset).toBe('clean');
    e.run('set_caption_style', { style: { fill: '#ff0000' } });
    e.run('set_usual_captions', { where: ['brand', 'clips', 'ads'], fromTimeline: true });
    const { brand, ad, clip } = e.project;
    for (const choice of [brand, ad, clip.recipe]) expect(captionsFor(choice, brand)).toMatchObject({ preset: 'clean', fill: '#ff0000' });
    // Written once more it keeps what it has, whatever the brand says by now.
    e.run('set_usual_captions', { where: ['brand'], preset: 'punch' });
    expect(e.project.brand.captionStyle).toBeUndefined();
    e.run('add_captions', {});
    expect(e.track('captions').captionStyle!.fill).toBe('#ff0000');
  });

  it('gives way to a ready-made style, and follows the brand into a new project', () => {
    const e = editor();
    e.run('set_usual_captions', { where: ['clips', 'ads', 'brand'], style: OWN });
    const { brand } = e.project;
    const fresh = beginFor({ kind: 'clip', clientId: null, brand, product: null });
    expect([fresh.ad, fresh.clip.recipe].map((choice) => captionsFor(choice, emptyBrand()).font)).toEqual(['Anton', 'Anton']);
    expect(captionsFor(beginFor({ kind: 'clip', clientId: null, brand: emptyBrand(), product: null }).ad, emptyBrand())).toEqual(captionPreset('punch'));
    e.run('set_clip_settings', { recipe: { captionPreset: 'clean' } });
    e.run('set_ad_settings', { captionPreset: 'clean' });
    e.run('set_brand', { captionPreset: 'clean' });
    const { ad, clip, brand: now } = e.project;
    for (const choice of [ad, clip.recipe, now]) expect(captionsFor(choice, now)).toEqual(captionPreset('clean'));
  });

  it('goes along with the brand kit: all of it, or what a look of its own took from there', () => {
    const e = editor();
    const colors = (accent: string) => ['#fff6e5', '#12302b', accent];
    const looks = () => (({ ad, clip, brand }) => ({ ads: captionsFor(ad, brand), clips: captionsFor(clip.recipe, brand), brand: captionsFor(brand, brand) }))(e.project);
    e.run('set_brand', { colors: colors('#ff8a3d') });
    e.run('set_usual_captions', { where: ['clips'], style: { size: 90, fill: '#ffee00' } });
    expect(looks().clips).toMatchObject({ size: 90, fill: '#ffee00', activeColor: '#ff8a3d' });
    e.run('set_brand', { colors: colors('#ff5a5f'), headingFont: 'Archivo Black' });
    expect(looks().clips).toMatchObject({ size: 90, fill: '#ffee00', activeColor: '#ff5a5f', font: 'Archivo Black' });
    expect(looks().ads).toMatchObject({ fill: '#fff6e5', activeColor: '#ff5a5f', font: 'Archivo Black' });
    // Another look for the brand is one for the ads, which had none of their own, and not for the clips.
    e.run('set_usual_captions', { where: ['brand'], preset: 'clean', style: { y: 0.1 } });
    expect(looks().ads).toEqual(looks().brand);
    expect(looks().ads).toMatchObject({ preset: 'clean', y: 0.1 });
    expect(looks().clips).toMatchObject({ preset: 'punch', size: 90 });
    e.run('set_brand', { captionPreset: 'slab' });
    expect(looks().ads.preset).toBe('slab');
    expect(looks().clips.preset).toBe('punch');
  });

  it('is no look of its own when nothing about it differs from the ready-made one', () => {
    const e = editor();
    e.run('add_clip', { assetId: 'ast_wide', at: 0, from: 10, to: 20 });
    e.run('add_captions', { preset: 'clean' });
    e.run('set_usual_captions', { where: ['clips'], fromTimeline: true });
    expect(e.project.clip.recipe).toMatchObject({ captionPreset: 'clean' });
    expect(e.project.clip.recipe).not.toHaveProperty('captionStyle');
    e.run('set_usual_captions', { where: ['clips'], preset: 'clean', style: { size: 90 } });
    expect(e.project.clip.recipe.captionStyle).toEqual({ ...captionPreset('clean'), size: 90 });
  });

  it('says what it needs', () => {
    const e = editor();
    expect(() => e.run('set_usual_captions', { where: ['ads'] })).toThrow(/Nothing to set/);
    expect(() => e.run('set_usual_captions', { where: ['ads'], fromTimeline: true })).toThrow(/no captions on the open timeline/);
  });
});
