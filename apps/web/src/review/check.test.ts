import { CAPTION_PRESETS, CARDS, EFFECTS, LOOKS, MOTIONS, READY_SCENES, STICKERS, TITLE_PRESETS, TRANSITIONS, type CommandInput } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { Film, speech } from './testing';

describe('a finished video', () => {
  it.each(['ad', 'clip', 'edit'] as const)('has nothing to complain about (%s)', (kind) => {
    expect(Film.finished(kind).check()).toEqual([]);
  });
});

const summary = (film: Film): string[] => film.check().map((f) => `${f.severity} ${f.title}: ${f.detail}`);

describe('what the studios build', () => {
  const lines = { hook: 'Nobody tells you this about pans.', demo: 'This one heats up in a minute, and nothing sticks to it.', cta: 'Have a look at the Halden pan today.' };
  const ad = (opening: string | null): Film => {
    const film = new Film('ad');
    film.run('add_assets', { assets: Object.keys(lines).map((id) => ({ ...film.project.assets.talk!, id: `vo_${id}`, kind: 'audio' as const, role: 'voiceover' as const, duration: 4, hasVideo: false })) });
    film.transcripts = Object.fromEntries(Object.entries(lines).map(([id, text]) => [`vo_${id}`, { assetId: `vo_${id}`, language: 'en', provider: 'test', words: speech(text, 0.1, 0.32) }]));
    film.run('set_product', { name: 'Halden pan', imageAssetIds: ['still'] });
    film.run('set_ad_settings', { musicAssetId: 'music' });
    const beat = (role: keyof typeof lines, overlay: string, assetId: string | null) => ({ role, vo: lines[role], overlay, visual: 'A pan on a stove', seconds: 4, source: 'footage' as const, assetId, voAssetId: `vo_${role}` });
    film.run('add_script', { title: 'One', structureId: 'pas', beats: [beat('hook', 'nobody tells you this', opening), beat('demo', 'heats up in a minute', null), beat('cta', 'See the pan', 'still')] } as CommandInput<'add_script'>);
    film.run('build_ads', { scriptIds: film.project.ad.scripts.map((s) => s.id), aspects: ['9:16'] });
    return film;
  };

  it('an ad passes', () => {
    expect(summary(ad('broll'))).toEqual([]);
  });

  it('an ad without its opening shot only asks for that shot', () => {
    expect(summary(ad(null))).toEqual(['problem A shot is still missing: "A pan on a stove". Film it, generate it or pick something from the library, and drop it on the card.']);
  });

  it('a clip passes', () => {
    const film = new Film('clip');
    film.run('add_candidates', { assetId: 'talk', candidates: [{ start: 1, end: 18, title: 'The pan', headline: 'The pan nobody returns' }] });
    film.run('build_clips', { candidateIds: film.project.clip.candidates.map((c) => c.id) });
    expect(summary(film)).toEqual([]);
  });
});

describe('what the app offers ready-made', () => {
  /** What the check has to say about one of these on a finished video. Blanks that somebody has to fill in are no fault. */
  const said = (change: (film: Film, shot: string, words: string) => void): string[] => {
    const film = Film.finished('edit');
    change(film, film.track('main').clips[0]!.id, film.track('overlay').clips[0]!.id);
    return film.check().filter((f) => f.severity !== 'tip' && !f.title.includes('blank')).map((f) => `${f.title}: ${f.detail}`);
  };
  const each = <T extends { id: string }>(all: readonly T[], change: (thing: T) => (film: Film, shot: string, words: string) => void) =>
    Object.fromEntries(all.map((thing) => [thing.id, said(change(thing))]).filter(([, found]) => found!.length));

  it('never stands in the way of an export', () => {
    expect(each(LOOKS, ({ id }) => (film, shot) => film.run('set_color', { clipIds: [shot], lut: id }))).toEqual({});
    expect(each(EFFECTS, ({ id }) => (film, shot) => film.run('add_effect', { clipIds: [shot], type: id }))).toEqual({});
    expect(each(TRANSITIONS, ({ id }) => (film) => film.run('set_transition', { clipIds: [film.track('main').clips[1]!.id], type: id, seconds: 0.4 }))).toEqual({});
    expect(each(MOTIONS.filter((m) => m.kind !== 'camera'), ({ id, kind }) => (film, _, words) => film.run('set_motion', { clipIds: [words], [kind === 'loop' ? 'loop' : 'in']: { id } }))).toEqual({});
    expect(each(CAPTION_PRESETS, ({ id }) => (film) => film.run('set_caption_style', { preset: id }))).toEqual({});
  });

  it('keeps clear of the captions and of other words', () => {
    expect(each(STICKERS, ({ id }) => (film) => film.run('add_sticker', { sticker: id, at: 6 }))).toEqual({});
    expect(each(TITLE_PRESETS, ({ id }) => (film) => film.run('add_text', { text: 'Pan of the year', preset: id, at: 8, duration: 3 }))).toEqual({});
    expect(each(CARDS, ({ id }) => (film) => film.run('add_card', { template: id, at: 6 }))).toEqual({});
    expect(each(READY_SCENES.filter((s) => s.id !== 'features'), ({ id }) => (film) => film.run('add_ready_scene', { scene: id, at: 6 }))).toEqual({});
  });
});

describe('any sequence', () => {
  it('can be checked and fixed without being open', () => {
    const film = Film.finished();
    const { id } = film.seq;
    film.run('set_sequence', { loudness: -24 });
    film.run('create_sequence', { name: 'Other' });
    const [found] = film.check(id);
    expect(found!.fix!.edits.map((e) => e.name)).toEqual(['activate_sequence', 'set_sequence']);
    for (const { name, input } of found!.fix!.edits) film.run(name, input as never);
    expect(film.seq.id).toBe(id);
    expect(film.check(id)).toEqual([]);
  });

  it('puts the worst first, then goes by time', () => {
    const film = Film.finished();
    film.run('add_clip', { assetId: 'broll', at: 9, duration: 2, role: 'broll' });
    film.run('add_marker', { at: 2, name: 'Check the price', kind: 'todo' });
    film.run('add_text', { text: 'Low', at: 12, duration: 2, y: 0.45 });
    film.run('add_text', { text: 'Low too', at: 6, duration: 2, y: 0.45 });
    film.asset('broll', { status: 'offline' });
    expect(film.check().map((f) => [f.severity, f.at])).toEqual([['blocker', 9], ['problem', 6], ['problem', 12], ['tip', 2]]);
  });

  it('empty ones have one thing wrong, and unknown ones nothing', () => {
    const film = new Film();
    expect(film.check()).toMatchObject([{ id: 'empty', severity: 'blocker' }]);
    expect(film.check('nope')).toEqual([]);
  });

  it('takes a long project in its stride', () => {
    const film = new Film('clip');
    const words = Array.from({ length: 6000 }, (_, i) => ({ text: i % 12 === 11 ? 'pan.' : 'word', start: i * 0.4, end: i * 0.4 + 0.3, confidence: 0.9 }));
    film.asset('talk', { duration: 2400 });
    film.transcripts = { talk: { assetId: 'talk', language: 'en', provider: 'test', words } };
    film.run('add_clip', { assetId: 'talk', at: 0, from: 0, to: 2400 });
    film.run('punch_ins', { splitSentences: true });
    film.run('add_captions', {});
    const from = performance.now();
    film.check();
    expect(performance.now() - from).toBeLessThan(2000);
  });
});
