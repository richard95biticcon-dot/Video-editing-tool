import { describe, expect, it } from 'vitest';
import { PRESETS } from '../../export/presets';
import { reviewSequence } from '../check';
import { Film, speech } from '../testing';

const plain = (seconds: number, kind: 'clip' | 'ad' = 'clip'): Film => {
  const film = new Film(kind).asset('broll', { duration: 3600 });
  film.run('add_clip', { assetId: 'broll', at: 0, duration: seconds });
  return film;
};

describe('length', () => {
  it('names the platforms that refuse a long video', () => {
    const [found] = plain(200).found('too-long');
    expect(found).toMatchObject({ severity: 'problem', at: 180 });
    expect(found!.detail).toBe('Instagram and YouTube Shorts take up to 3 minutes, and this runs 3:20.');
  });

  it('goes by the placement when one is chosen', () => {
    const film = plain(20, 'ad');
    film.run('set_sequence', { aspect: '16:9', placement: 'yt-bumper' });
    expect(film.found('too-long')).toMatchObject([{ at: 6 }]);
  });

  it('says what usually works', () => {
    expect(plain(150).found('length')).toEqual([]);
    expect(plain(170).found('length')).toMatchObject([{ severity: 'tip', title: 'Longer than what usually works' }]);
    expect(plain(4).found('length')).toMatchObject([{ title: 'Very short' }]);
    expect(plain(30).found('length')).toEqual([]);
  });
});

describe('one platform', () => {
  const titlesFor = (film: Film, runsOn?: string) => reviewSequence(film.project, film.seq.id, film.transcripts, undefined, undefined, runsOn);

  it('is all that counts when the file is made for it', () => {
    const film = plain(30, 'ad');
    film.run('set_sequence', { aspect: '4:5' });
    film.run('set_ad_settings', { platforms: ['meta', 'tiktok'] });
    expect(titlesFor(film).find((f) => f.id === 'no-slot')!.title).toBe('TikTok does not take this shape');
    expect(titlesFor(film, 'meta').some((f) => f.id === 'no-slot')).toBe(false);
    // The project itself is for as many platforms as before.
    expect(film.project.ad.platforms).toEqual(['meta', 'tiktok']);
  });

  it('has buttons over the captions, also where only its margins for ads are known', () => {
    const film = Film.finished('clip');
    film.run('set_caption_style', { style: { y: 0.4 } } as never);
    for (const { name, runsOn } of PRESETS.filter((p) => p.group === 'platform' && ['tiktok', 'instagram', 'meta', 'snapchat', 'pinterest'].includes(p.runsOn ?? ''))) {
      expect(titlesFor(film, runsOn).map((f) => f.id.split(':')[0]), name).toContain('captions-covered');
    }
  });

  it('has captions put where its own buttons are not, for good', () => {
    for (const kind of ['clip', 'ad'] as const) for (const runsOn of ['meta', 'pinterest', 'snapchat', 'youtube', 'tiktok']) {
      const film = Film.finished(kind);
      film.run('set_ad_settings', { platforms: ['tiktok'] });
      film.run('set_caption_style', { style: { y: 0.4 } } as never);
      const covered = () => titlesFor(film, runsOn).find((f) => f.id.startsWith('captions-covered'));
      for (const { name, input } of covered()!.fix!.edits) film.run(name, input as never);
      expect(covered(), `${runsOn} ${kind}`).toBeUndefined();
      expect(titlesFor(film).some((f) => f.id.startsWith('captions-covered')), `${runsOn} ${kind}`).toBe(false);
      // Only what covers more than the apps that the video is for anyway has to be remembered.
      expect(film.seq.clearOf, `${runsOn} ${kind}`).toEqual((kind === 'clip' ? ['meta', 'pinterest'] : ['meta', 'pinterest', 'youtube']).includes(runsOn) ? [runsOn] : undefined);
      // Captions that are made anew find a place there as well.
      film.run('add_captions', {});
      expect(covered(), `${runsOn} ${kind} again`).toBeUndefined();
    }
  });

  it('leaves out of its fixes what has nothing to do with a place', () => {
    const film = Film.finished('clip');
    film.run('set_sequence', { loudness: -30 });
    const quiet = titlesFor(film, 'pinterest').find((f) => f.fix?.edits.some((e) => 'loudness' in (e.input as object)))!;
    expect(quiet.fix!.edits.some((e) => 'clearOf' in (e.input as object))).toBe(false);
  });

  it('makes an ad of what goes to Meta as one', () => {
    const film = plain(20);
    expect(titlesFor(film, 'instagram').some((f) => f.id === 'no-cta')).toBe(false);
    expect(titlesFor(film, 'meta').some((f) => f.id === 'no-cta')).toBe(true);
  });

  it('counts for a normal post as well', () => {
    const film = plain(200);
    expect(titlesFor(film).find((f) => f.id === 'too-long')!.detail).toContain('Instagram and YouTube Shorts');
    expect(titlesFor(film, 'instagram').find((f) => f.id === 'too-long')!.detail).toMatch(/^Instagram takes/);
    expect(titlesFor(film, 'tiktok').some((f) => f.id === 'too-long')).toBe(false);
  });
});

describe('posts', () => {
  it('are not judged like ads', () => {
    const film = plain(69);
    film.run('set_sequence', { aspect: '16:9' });
    for (const rule of ['length', 'too-long', 'no-cta', 'music-rights']) expect(film.found(rule), rule).toEqual([]);
    // The same video as an ad is.
    film.run('set_sequence', { runsAs: 'ad' });
    expect(film.found('no-cta')).toHaveLength(1);
    expect(film.found('length')).toHaveLength(1);
  });
});

describe('a wide cut of a conversation', () => {
  const talk = (): Film => {
    const film = new Film('clip').asset('talk', { width: 1920, height: 1080, duration: 480 });
    film.transcripts = { talk: { assetId: 'talk', language: 'en', provider: 'test', words: speech('We had forty things on the shelf and nobody could choose. '.repeat(18).trim(), 2) } };
    film.run('set_sequence', { aspect: '16:9' });
    film.run('add_clip', { assetId: 'talk', at: 0, from: 0, to: 74.5 });
    return film;
  };

  it('may take its time, stay on one shot and begin quietly', () => {
    const film = talk();
    for (const rule of ['length', 'too-long', 'no-slot', 'static', 'no-hook', 'quiet-start', 'no-cta']) expect(film.found(rule), rule).toEqual([]);
    expect(film.found('no-captions')).toMatchObject([{ severity: 'tip', detail: expect.stringContaining('A captions file beside the video') }]);
  });

  it('is judged as a clip when it was cut from a moment', () => {
    const film = talk();
    film.run('set_clip_settings', { recipe: { aspect: '16:9', layout: 'fill', headline: false, captions: false } });
    film.run('add_candidates', { assetId: 'talk', candidates: [{ start: 0, end: 60, title: 'Forty things' }] });
    film.run('build_clips', { candidateIds: [film.project.clip.candidates[0]!.id] });
    expect(film.seq.width).toBeGreaterThan(film.seq.height);
    expect(film.found('no-captions')).toMatchObject([{ severity: 'problem' }]);
    expect(film.found('no-slot')).toMatchObject([{ title: 'Instagram and TikTok show bars around this shape' }]);
  });

  it('has bars around it where it goes as a normal post, and is refused as an ad', () => {
    const film = talk();
    film.run('set_sequence', { aspect: '1:1' });
    expect(film.found('no-slot')).toMatchObject([{ title: 'Instagram, TikTok and YouTube show bars around this shape' }]);
  });
});

describe('shape', () => {
  it('makes a version for a platform that does not take this one', () => {
    const film = plain(20, 'ad');
    film.run('set_ad_settings', { platforms: ['tiktok', 'linkedin'] });
    const [found] = film.found('no-slot');
    expect(found).toMatchObject({ severity: 'tip', title: 'LinkedIn does not take this shape', fix: { label: 'Make a 4:5 version' } });
    const before = film.seq.id;
    expect(film.fix('no-slot')).toEqual([]);
    expect(film.seq.id).toBe(before);
    expect(Object.values(film.project.sequences).map((s) => s.width / s.height)).toEqual([1080 / 1920, 1080 / 1350]);
  });

  it('does not like sizes in between', () => {
    const film = plain(20);
    film.run('set_sequence', { width: 1000, height: 1400 });
    expect(film.found('odd-shape')).toMatchObject([{ fix: { label: 'Change it to 2:3' } }]);
    expect(film.fix('odd-shape')).toEqual([]);
  });
});

describe('ads', () => {
  it('have to ask for something at the end', () => {
    const film = plain(20, 'ad');
    expect(film.found('no-cta')).toMatchObject([{ severity: 'problem', fix: { label: 'Add "Shop now"' } }]);
    expect(film.fix('no-cta')).toEqual([]);
    expect(plain(20).found('no-cta')).toEqual([]);
  });

  it('may ask in words', () => {
    const film = Film.finished();
    film.run('delete_clips', { clipIds: film.track('overlay').clips.filter((c) => c.beat === 'cta').map((c) => c.id) });
    expect(film.found('no-cta')).toEqual([]);
  });

  it('get a button that does not cover the captions', () => {
    const film = new Film();
    film.transcripts = { talk: { assetId: 'talk', language: 'en', provider: 'test', words: speech('My pan is light and it heats up very fast every single morning now', 1) } };
    film.run('add_clip', { assetId: 'talk', at: 0, from: 0.95, to: 6.6 });
    film.run('add_captions', {});
    expect(film.fix('no-cta')).toEqual([]);
    expect(film.found('on-captions')).toEqual([]);
    expect(film.found('under-buttons')).toEqual([]);
  });

  it('show the price of the product', () => {
    const film = plain(20, 'ad');
    film.run('set_product', { price: '$1,079.00', offer: 'Now $979' });
    film.run('add_text', { text: 'Only $979', at: 3, duration: 3 });
    film.run('add_text', { text: 'Was $1079, now *$879*', at: 8, duration: 3 });
    expect(film.found('price')).toMatchObject([{ at: 8, severity: 'tip' }]);
    expect(film.found('price')[0]!.detail).toContain('The screen says $879');
  });

  it('may say from what sum on the delivery is free, and a wrong price is seen in every way of writing', () => {
    const film = plain(20, 'ad');
    film.run('set_product', { price: '59 €' });
    film.run('add_text', { text: 'Nur €59.\nVersandkostenfrei ab 80 €', at: 3, duration: 3 });
    expect(film.found('price')).toEqual([]);
    film.run('add_text', { text: 'Jetzt 49,00 €', at: 8, duration: 3 });
    expect(film.found('price')).toMatchObject([{ at: 8 }]);
  });

  it('show the price of its row in a version from a table', () => {
    const film = plain(20, 'ad');
    film.run('set_product', { price: '$59' });
    const { clipId } = film.run('add_text', { text: 'Only $59', at: 3, duration: 3 }) as { clipId: string };
    film.run('add_text', { text: 'Before: $89', at: 8, duration: 3 });
    film.run('set_text', { clipIds: [clipId], text: 'Only $59', pattern: 'Only ${Price}' });
    const { sequences } = film.run('fill_table', { rows: [{ Name: 'Halden 28', Price: '79' }, { Name: 'Halden 32', Price: '89' }] }) as { sequences: { sequenceId: string }[] };
    film.run('activate_sequence', { sequenceId: sequences[0]!.sequenceId });
    expect(film.found('price')).toMatchObject([{ at: 8 }]);
    film.run('activate_sequence', { sequenceId: sequences[1]!.sequenceId });
    expect(film.found('price')).toEqual([]);
  });
});
