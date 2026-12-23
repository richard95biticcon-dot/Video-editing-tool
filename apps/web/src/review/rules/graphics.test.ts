import { CARDS, STICKERS, type CardValue } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { ruleOf } from '../finding';
import { aiShare } from '../made';
import { Film } from '../testing';

const RULES = ['under-buttons', 'off-frame', 'on-captions', 'too-short', 'cut-off', 'too-small', 'contrast'];

const over = (asset: 'broll' | 'still' = 'broll', kind: 'ad' | 'clip' = 'ad'): Film => {
  const film = new Film(kind);
  film.run('add_clip', { assetId: asset, at: 0, duration: 12 });
  return film;
};
const add = (film: Film, template: string, fields: Record<string, CardValue> = {}, duration?: number): string =>
  film.run('add_card', { template, at: 0, fields, ...(duration ? { duration } : {}) }).clipId as string;

describe('graphics', () => {
  it.each(CARDS.map((card) => [card.id, card]))('a new "%s" passes, apart from its blanks', (id, { fields }) => {
    const film = over();
    add(film, id);
    const found = film.check().map(ruleOf);
    expect(found.filter((rule) => RULES.includes(rule))).toEqual([]);
    expect(found.includes('unfilled')).toBe(fields.some((f) => f.type === 'text' && !f.when && (typeof f.start === 'function' ? true : f.start.includes('['))));
    expect(found).not.toContain('unsourced');
  });

  it.each(STICKERS.map((sticker) => [sticker.id, sticker]))('a new sticker "%s" passes, apart from its blanks', (id, { says, small }) => {
    const film = over();
    film.run('add_sticker', { sticker: id, at: 0, duration: 2.5 });
    const found = film.check().map(ruleOf);
    expect(found.filter((rule) => RULES.includes(rule))).toEqual([]);
    expect(found.includes('unfilled')).toBe([says, small].some((words) => typeof words === 'function' || words?.includes('[')) && id !== 'coin');
  });

  it('are read like titles', () => {
    const film = over();
    const id = add(film, 'comment', { text: 'It cures diabetes', name: 'mira' });
    expect(film.found('claim')).toMatchObject([{ clipIds: [id] }]);
    film.run('set_card', { clipIds: [id], fields: { text: 'Does it leak?', ink: '#eeeeee' } });
    expect(film.found('contrast')).toMatchObject([{ severity: 'problem', fix: { label: 'Make it black' } }]);
    expect(film.fix('contrast')).toEqual([]);
    film.run('set_clip', { clipIds: [id], y: 0.45 });
    expect(film.fix('under-buttons')).toEqual([]);
  });

  it('have to stay until all of it was shown', () => {
    const film = over();
    const chat = add(film, 'chat', { name: 'Lea', messages: 'Hot?\n> Yes\nReally?\n> Really' }, 3);
    expect(film.found('cut-off')).toMatchObject([{ severity: 'problem', clipIds: [chat] }]);
    expect(film.found('cut-off')[0]!.detail).toContain('is complete after 4.4 seconds, and the graphic is gone after 3 seconds');
    expect(film.fix('cut-off')).toEqual([]);
    // The rest of it comes in the other half.
    film.run('split_clip', { at: 2, clipIds: [chat] });
    expect(film.found('cut-off')).toEqual([]);
  });

  it('may count from an hour without getting to zero, but not from three', () => {
    const film = over();
    add(film, 'countdown', { from: 3600, look: 'clock' }, 3);
    expect(film.found('cut-off')).toEqual([]);
    add(film, 'countdown', { from: 3 }, 2);
    expect(film.found('cut-off')).toHaveLength(1);
  });

  it('count as movement while something happens on them', () => {
    const film = over('still');
    add(film, 'comment', { text: 'Does it leak?', name: 'mira' }, 12);
    expect(film.found('static')).toHaveLength(1);
    add(film, 'wave');
    expect(film.found('static')).toEqual([]);
  });

  it('need the pictures on them', () => {
    const film = over();
    add(film, 'review', { text: 'Good', source: 'Order 7', picture: 'still' });
    expect(film.found('missing')).toEqual([]);
    const { seq } = film;
    film.asset('still', { ai: { provider: 'fal', model: 'x', capability: 'text-to-image' } });
    expect(aiShare(film.project, seq, { from: 0, to: 60 })).toBe('part');
    const { still: _, ...assets } = film.project.assets;
    film.project = { ...film.project, assets };
    expect(film.found('missing')).toMatchObject([{ severity: 'blocker' }]);
  });
});

describe('words of real people', () => {
  it('need a source', () => {
    const film = over();
    const id = add(film, 'review', { text: 'Kept its heat for hours.', name: 'Mira K.' });
    expect(film.found('unsourced')).toMatchObject([{ severity: 'problem', area: 'claims', title: 'A review without a source', clipIds: [id] }]);
    expect(film.found('unsourced')[0]!.fix).toBeUndefined();
    film.run('set_card', { clipIds: [id], fields: { source: 'Order 1042' } });
    expect(film.found('unsourced')).toEqual([]);
  });

  it('are taken as seriously outside of ads, but only as advice', () => {
    const film = over('broll', 'clip');
    add(film, 'comment', { text: 'Does it leak?', name: 'mira' });
    expect(film.found('unsourced')).toMatchObject([{ severity: 'tip', title: 'A comment without a source' }]);
  });

  it('get the source that the product page gave', () => {
    const film = over();
    const { product } = film.project.ad;
    film.project = { ...film.project, ad: { ...film.project.ad, product: { ...product, proof: [{ id: 'p1', kind: 'testimonial', text: 'Kept its heat for hours.', source: 'halden.com/reviews' }] } } };
    const id = add(film, 'review');
    expect(film.found('unsourced')).toEqual([]);
    film.run('set_card', { clipIds: [id], fields: { source: '' } });
    expect(film.fix('unsourced')).toEqual([]);
    expect(film.seq.tracks.flatMap((t) => t.clips).find((c) => c.id === id)!.card!.fields.source).toBe('halden.com/reviews');
  });
});
