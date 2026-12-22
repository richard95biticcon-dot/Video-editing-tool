import type { CommandInput } from '@cutroom/core';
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
