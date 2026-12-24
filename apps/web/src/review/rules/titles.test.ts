import { CAPTION_PRESETS, TITLE_PRESETS } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { ruleOf } from '../finding';
import { Film } from '../testing';

const RULES = ['under-buttons', 'off-frame', 'on-captions', 'too-short', 'too-small', 'contrast'];

describe('the app\'s own styles', () => {
  it.each(TITLE_PRESETS.map((p) => [p.id, p.sample]))('title "%s" passes', (preset, text) => {
    const film = new Film();
    film.run('add_clip', { assetId: 'broll', at: 0, duration: 8 });
    film.run('add_text', { text, at: 0, duration: 4, preset: preset as 'headline' });
    expect(film.check().filter((f) => RULES.includes(ruleOf(f)))).toEqual([]);
  });

  it.each(CAPTION_PRESETS.map((p) => p.id))('captions "%s" pass', (preset) => {
    const film = new Film();
    film.run('add_clip', { assetId: 'talk', at: 0, from: 0.95, to: 18 });
    film.run('add_captions', { preset: preset as 'punch' });
    expect(film.check().filter((f) => f.id.startsWith('captions'))).toEqual([]);
  });
});

describe('titles', () => {
  const film = () => {
    const f = Film.finished();
    const { clipId } = f.run('add_text', { text: 'Half the weight', at: 5, duration: 3 });
    return { f, id: clipId as string };
  };

  it('moves text out from under the app\'s buttons, both ways', () => {
    const { f, id } = film();
    f.run('set_clip', { clipIds: [id], y: 0.4 });
    expect(f.found('under-buttons')).toMatchObject([{ severity: 'problem', at: 5, fix: { label: 'Move it up' } }]);
    expect(f.found('under-buttons')[0]!.detail).toContain('Meta and TikTok draw the caption and buttons there');
    expect(f.fix('under-buttons')).toEqual([]);
    f.run('set_clip', { clipIds: [id], y: -0.45 });
    expect(f.found('under-buttons')[0]!.fix!.label).toBe('Move it down');
    expect(f.fix('under-buttons')).toEqual([]);
  });

  it('does not offer to move text that is animated or on a locked track', () => {
    const { f, id } = film();
    f.run('set_clip', { clipIds: [id], y: 0.4 });
    f.run('set_track', { trackId: f.seq.tracks.find((t) => t.clips.some((c) => c.id === id))!.id, locked: true });
    expect(f.found('under-buttons')[0]!.fix).toBeUndefined();
  });

  it('finds text outside the frame', () => {
    const { f, id } = film();
    f.run('set_clip', { clipIds: [id], x: 0.4 });
    expect(f.found('off-frame')).toMatchObject([{ severity: 'problem', clipIds: [id] }]);
  });

  it('says when words that stand behind the person come out in front', () => {
    const { f, id } = film();
    const cut = { ...f.project.assets.talk!, id: 'cut', name: 'cut.webm', hasAlpha: true, hasTranscript: false, createdAt: 5, role: 'cutout' as const };
    f.asset('cut', { ...cut, ai: { provider: 'x', model: 'y', capability: 'remove-video-background', sourceAssetIds: ['talk'], params: { from: 0, to: 9 } } });
    const before = f.check().map((found) => found.id);
    f.run('set_text_behind', { clipId: id });
    // What lies in front is no fault of its own.
    expect(f.check().map((found) => found.id)).toEqual(before);
    f.run('move_clips', { clipIds: [id], by: 1 });
    expect(f.found('came-forward')).toMatchObject([{ severity: 'problem', clipIds: [id] }]);
    expect(f.found('came-forward')[0]!.fix).toBeUndefined();
    f.run('move_clips', { clipIds: [id], by: -1 });
    expect(f.found('came-forward')).toEqual([]);
    const front = () => f.seq.tracks.flatMap((t) => t.clips).filter((c) => c.front);
    const there = front().length;
    f.run('delete_clips', { clipIds: [front()[0]!.id] });
    expect(f.fix('came-forward')).toEqual([]);
    expect(front()).toHaveLength(there);
  });

  it('separates a title from the captions', () => {
    const { f, id } = film();
    f.run('set_clip', { clipIds: [id], y: f.track('captions').captionStyle!.y });
    expect(f.found('on-captions')).toHaveLength(1);
    expect(f.fix('on-captions')).toEqual([]);
    expect(f.found('under-buttons')).toEqual([]);
  });

  it('gives people time to read', () => {
    const { f } = film();
    f.run('add_text', { text: 'It heats up in one minute and nothing ever sticks to it', at: 9, duration: 1 });
    expect(f.found('too-short')).toMatchObject([{ severity: 'problem', at: 9 }]);
    expect(f.fix('too-short')).toEqual([]);
  });

  it('adds up the same words in clips that follow each other', () => {
    const { f } = film();
    const { clipId } = f.run('add_text', { text: 'It heats up in one minute flat', at: 9, duration: 2.4 });
    f.run('split_clip', { at: 10, clipIds: [clipId as string] });
    expect(f.found('too-short')).toEqual([]);
  });

  it('wants text large enough for a phone, but leaves legal lines small', () => {
    const { f, id } = film();
    f.run('set_text', { clipIds: [id], style: { size: 20 } });
    expect(f.found('too-small')).toMatchObject([{ severity: 'problem' }]);
    expect(f.fix('too-small')).toEqual([]);
    f.run('add_text', { text: 'Results vary. Based on a study of 104 people.', at: 9, duration: 5, preset: 'disclaimer' });
    expect(f.found('too-small')).toEqual([]);
  });

  it('compares text with the box or the card behind it', () => {
    const { f, id } = film();
    f.run('set_text', { clipIds: [id], style: { fill: '#e8e8e8', box: { mode: 'block', color: '#ffffff' } } });
    expect(f.found('contrast')).toMatchObject([{ severity: 'problem', fix: { label: 'Make it black' } }]);
    expect(f.fix('contrast')).toEqual([]);

    const card = new Film();
    card.run('add_solid', { color: '#ffffff', at: 0, duration: 4, role: 'main' });
    card.run('add_text', { text: 'White on *white*', at: 0, duration: 4 });
    // New words are readable from the start, unless somebody wants it otherwise.
    expect(card.found('contrast')).toEqual([]);
    card.run('set_text', { clipIds: card.track('overlay').clips.map((c) => c.id), style: { fill: '#ffffff' } });
    expect(card.fix('contrast')).toEqual([]);
  });

  it('lets an outline hold letters together on a card, but not when there is nothing except the card inside of it', () => {
    const f = new Film();
    f.run('set_brand', { colors: ['#e8d9b5', '#1f3a34', '#d8562a'] });
    f.run('add_solid', { color: '#e8d9b5', at: 0, duration: 4, role: 'main' });
    const { clipId } = f.run('add_text', { text: 'Cold *brew*', at: 0, duration: 4, style: { size: 90, fill: '#ffffff', accent: '#ffffff', stroke: { color: '#000000', width: 9 } } });
    expect(f.found('contrast')).toEqual([]);
    f.run('set_text', { clipIds: [clipId as string], style: { fill: '#e8d9b5' } });
    expect(f.found('contrast')).toMatchObject([{ fix: { label: 'Make it readable' } }]);
    expect(f.fix('contrast')).toEqual([]);
    expect(f.track('overlay').clips[0]!.text!.style).toMatchObject({ fill: '#1f3a34', stroke: { width: 0 } });
  });

  it('writes in the dark colour of the brand when a card turns light, without the shadow that light letters needed', () => {
    const f = new Film();
    f.run('set_brand', { colors: ['#e8d9b5', '#1f3a34', '#d8562a'] });
    const { clipId: card } = f.run('add_solid', { color: '#1f3a34', at: 0, duration: 4, role: 'main' });
    const { clipId: id } = f.run('add_text', { text: 'Contains 180 mg caffeine', at: 0, duration: 4, style: { fill: '#ffffff', shadow: { enabled: true, color: '#000000cc', blur: 12 } } });
    f.run('set_clip', { clipIds: [card as string], fill: '#e8d9b5' });
    expect(f.fix('contrast')).toEqual([]);
    expect(f.track('overlay').clips.find((c) => c.id === id)!.text!.style).toMatchObject({ fill: '#1f3a34', shadow: { enabled: false } });
  });

  it('compares text with the photo behind it', () => {
    // Cream all over, with a black band in the middle.
    const cream = 'f1ece0'.repeat(24) + '151515'.repeat(16) + 'f1ece0'.repeat(24);
    const f = new Film().asset('still', { width: 1080, height: 1920, tones: { colors: cream, busy: '0'.repeat(64) } });
    f.run('add_clip', { assetId: 'still', at: 0, duration: 6, fit: 'cover' });
    const { clipId } = f.run('add_text', { text: '24 hours cold', at: 0, duration: 4, y: -0.3, style: { fill: '#ffffff' } });
    expect(f.found('contrast')).toMatchObject([{ severity: 'problem', fix: { label: 'Make it readable' } }]);
    expect(f.fix('contrast')).toEqual([]);
    f.run('set_text', { clipIds: [clipId as string], preset: 'headline', style: { fill: '#ffffff' } });
    f.run('set_clip', { clipIds: [clipId as string], y: 0 });
    expect(f.found('contrast')).toEqual([]);
  });

  it('goes by how much of the photo is too close, and not by how many colours it has', () => {
    // One pale tone left of a bottle in many shades.
    const row = 'f1ece0'.repeat(4) + ['151515', '1c2430', '223344', '2a2018'].join('');
    const f = new Film().asset('still', { width: 1080, height: 1920, tones: { colors: row.repeat(8), busy: '0'.repeat(64) } });
    f.run('add_clip', { assetId: 'still', at: 0, duration: 6, fit: 'cover' });
    f.run('add_text', { text: '24 hours cold for you', at: 0, duration: 4, y: -0.3, width: 0.9, style: { fill: '#ffffff', shadow: { enabled: false } } });
    expect(f.found('contrast')).toMatchObject([{ severity: 'problem', detail: expect.stringContaining('in some places') }]);
  });

  it('keeps words off faces', () => {
    const { f, id } = film();
    f.run('delete_clips', { clipIds: f.track('overlay').clips.filter((c) => c.id !== id).map((c) => c.id) });
    f.asset('talk', { faces: { interval: 0.5, samples: Array.from({ length: 80 }, () => [{ x: 0.5, y: 0.35, w: 0.5, h: 0.3 }]) } });
    // A box around the words hides the face from everything else, but not from the check.
    for (const mode of ['none', 'block'] as const) {
      f.run('set_text', { clipIds: [id], style: { box: { mode, color: '#101010' } } });
      f.run('set_clip', { clipIds: [id], y: -0.15 });
      expect(f.found('on-face'), mode).toMatchObject([{ clipIds: [id], fix: {} }]);
      expect(f.fix('on-face'), mode).toEqual([]);
    }
    for (const rule of ['on-captions', 'under-buttons', 'on-words']) expect(f.found(rule), rule).toEqual([]);
  });

  it('never repairs one thing by covering another', () => {
    // Under the buttons, with captions above it and the headline above those.
    const { f, id } = film();
    f.run('set_clip', { clipIds: [id], y: 0.4 });
    f.run('add_text', { text: 'Nothing sticks to it any more', at: 5, duration: 3, y: 0 });
    expect(f.fix('under-buttons')).toEqual([]);
    for (const rule of ['on-captions', 'on-words', 'on-face', 'off-frame']) expect(f.found(rule), rule).toEqual([]);
  });

  it('lets a name stand in the lower third of a normal wide video', () => {
    const f = new Film('clip');
    f.run('set_sequence', { aspect: '16:9' });
    f.run('add_clip', { assetId: 'broll', at: 0, duration: 6 });
    const { clipId } = f.run('add_text', { text: 'Maya Chen', at: 0, duration: 4, preset: 'lower-third', y: 0.36 });
    expect(f.found('under-buttons')).toEqual([]);
    f.run('set_clip', { clipIds: [clipId as string], y: 0.47 });
    expect(f.found('under-buttons')).toMatchObject([{ severity: 'tip', title: 'Text is very close to the edge' }]);
    expect(f.fix('under-buttons')).toEqual([]);
  });

  it('warns about bare text over footage', () => {
    const { f, id } = film();
    f.run('set_text', { clipIds: [id], style: { shadow: { enabled: false } } });
    expect(f.found('contrast')).toMatchObject([{ severity: 'tip', fix: { label: 'Add a shadow' } }]);
    expect(f.fix('contrast')).toEqual([]);
  });

  it('finds blanks and samples that were left in', () => {
    const { f, id } = film();
    f.run('set_text', { clipIds: [id], text: 'Only {price} today' });
    expect(f.found('unfilled')[0]!.detail).toContain('"{price}"');
    f.run('set_text', { clipIds: [id], text: TITLE_PRESETS.find((p) => p.id === 'question')!.sample });
    expect(f.found('unfilled')).toMatchObject([{ title: 'Sample text was left in' }]);
  });
});
