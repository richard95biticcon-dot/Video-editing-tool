import { describe, expect, it } from 'vitest';
import { Film, speech } from '../testing';

describe('captions', () => {
  it('asks for them when someone speaks', () => {
    const film = Film.finished();
    film.run('delete_clips', { clipIds: film.track('captions').clips.map((c) => c.id) });
    expect(film.found('no-captions')).toMatchObject([{ severity: 'problem', title: 'There are no captions', fix: { label: 'Add captions' } }]);
    expect(film.fix('no-captions')).toEqual([]);
  });

  it('finds speech that was left without', () => {
    const film = Film.finished();
    film.run('delete_clips', { clipIds: film.track('captions').clips.filter((c) => c.start > 120 && c.start < 300).map((c) => c.id) });
    const [found] = film.found('no-captions');
    expect(found!.title).toBe('Some speech has no captions');
    expect(found!.at).toBeGreaterThan(3.5);
    expect(film.fix('no-captions')).toEqual([]);
  });

  it('notices a line without one, however little of the video it is, but not a word or two', () => {
    const without = (words: number): Film => {
      const film = Film.finished();
      const { clips } = film.track('captions');
      const from = clips.findIndex((c) => c.start > 120);
      let to = from;
      for (let n = 0; n < words; to++) n += clips[to]!.caption!.words.length;
      film.run('delete_clips', { clipIds: clips.slice(from, to).map((c) => c.id) });
      return film;
    };
    expect(without(1).found('no-captions')).toEqual([]);
    const film = without(4);
    const [found, ...others] = film.found('no-captions');
    expect(others).toEqual([]);
    expect(found).toMatchObject({ severity: 'tip', title: 'A line has no caption', detail: expect.stringMatching(/^“?"?\S+( \S+){3,}.* is heard, and nothing is written\.$/) });
    expect(found!.at).toBeGreaterThan(4);
    expect(film.fix('no-captions')).toEqual([]);
  });

  it('does without them where a card shows the words that are read out', () => {
    const film = Film.finished();
    const [from, to] = [4, 10];
    const said = film.transcripts.talk!.words.filter((w) => w.end > from && w.start < to + 1).map((w) => w.text).join(' ');
    film.run('delete_clips', { clipIds: film.track('captions').clips.filter((c) => c.start > from * 30 && c.start < to * 30).map((c) => c.id) });
    film.run('add_card', { template: 'review', at: from, duration: to - from + 0.5, fields: { text: 'Something else entirely.' } });
    expect(film.found('no-captions')).toHaveLength(1);
    film.run('add_card', { template: 'review', at: from, duration: to - from + 0.5, fields: { text: said } });
    expect(film.found('no-captions')).toEqual([]);
  });

  it('cannot offer them before there is a transcript, and is less sure when nobody may speak', () => {
    const film = Film.finished();
    film.run('delete_clips', { clipIds: film.track('captions').clips.map((c) => c.id) });
    film.transcripts = {};
    expect(film.found('no-captions')[0]).toMatchObject({ severity: 'problem' });
    expect(film.found('no-captions')[0]!.fix).toBeUndefined();
    const { role: _, hasTranscript: __, ...plain } = film.project.assets.talk!;
    film.project = { ...film.project, assets: { ...film.project.assets, talk: plain } };
    expect(film.found('no-captions')).toMatchObject([{ severity: 'tip' }]);
  });

  it('asks for the words of one that was put there by hand and never written', () => {
    const film = Film.finished();
    const [first] = film.track('captions').clips;
    film.run('delete_clips', { clipIds: [first!.id] });
    const { clipId } = film.run('add_caption', { text: '[What is said here]', at: first!.start / 30 });
    expect(film.found('unwritten')).toMatchObject([{ severity: 'problem', clipIds: [clipId] }]);
    film.run('edit_caption', { clipId: clipId as string, text: 'I do not know what to say.' });
    expect(film.found('unwritten')).toEqual([]);
  });

  it('shows hidden ones again', () => {
    const film = Film.finished();
    film.run('set_track', { trackId: film.track('captions').id, hidden: true });
    expect(film.found('no-captions')).toMatchObject([{ title: 'Captions are hidden' }]);
    expect(film.fix('no-captions')).toEqual([]);
  });

  it('is only a tip for long landscape videos', () => {
    const film = new Film('edit');
    film.run('set_sequence', { aspect: '16:9' });
    film.run('add_clip', { assetId: 'talk', at: 0, from: 0.95, to: 18 });
    expect(film.found('no-captions')).toMatchObject([{ severity: 'tip' }]);
  });

  it('lifts them off the app\'s buttons, all of them or only the odd ones', () => {
    const film = Film.finished();
    film.run('set_caption_style', { style: { y: 0.42 } });
    expect(film.found('captions-covered')).toMatchObject([{ severity: 'problem', fix: { label: 'Put them in the clear' } }]);
    expect(film.fix('captions-covered')).toEqual([]);
    const odd = film.track('captions').clips[2]!.id;
    film.run('set_caption_style', { clipIds: [odd], style: { y: 0.45 } });
    expect(film.found('captions-covered')).toMatchObject([{ clipIds: [odd] }]);
    const shared = film.track('captions').captionStyle!.y;
    expect(film.fix('captions-covered')).toEqual([]);
    expect(film.track('captions').captionStyle!.y).toBe(shared);
  });

  it('keeps them off the face of whoever speaks', () => {
    const face = (y: number, h: number) => ({ interval: 0.5, samples: Array.from({ length: 80 }, () => [{ x: 0.5, y, w: 0.6, h }]) });
    const film = Film.finished('clip').asset('talk', { faces: face(0.45, 0.4) });
    film.run('place_captions', {});
    expect(film.found('captions-on-face')).toEqual([]);
    film.run('set_caption_style', { style: { y: 0.02 } });
    expect(film.found('captions-on-face')).toMatchObject([{ severity: 'problem', fix: { label: 'Put them in the clear' } }]);
    expect(film.fix('captions-on-face')).toEqual([]);
    expect(film.found('captions-covered')).toEqual([]);
    // A face that fills the picture leaves no room anywhere, and then a button would promise too much.
    film.asset('talk', { faces: face(0.5, 0.98) });
    expect(film.found('captions-on-face')).toMatchObject([{ severity: 'tip' }]);
    expect(film.found('captions-on-face')[0]!.fix).toBeUndefined();
  });

  it('notices that they are beside the words, which a cut does not do to them any more', () => {
    const film = Film.finished();
    film.run('delete_clips', { clipIds: [film.track('main').clips[0]!.id], ripple: 'track' });
    expect(film.found('captions-late')).toEqual([]);
    // Dragged by hand, or cut in a version of the app that left them where they were.
    film.run('move_clips', { clipIds: film.track('captions').clips.map((c) => c.id), by: 1.5 });
    expect(film.found('captions-late')).toMatchObject([{ severity: 'problem' }]);
    expect(film.fix('captions-late')).toEqual([]);
  });

  it('does not mind words that were corrected', () => {
    const film = Film.finished();
    film.run('fix_words', { words: [{ assetId: 'talk', index: 1, text: 'skillet' }, { assetId: 'talk', index: 2, text: '' }] });
    expect(film.found('captions-late')).toEqual([]);
  });

  it('lists the words the transcriber was not sure about', () => {
    const film = Film.finished();
    film.transcripts = { talk: { ...film.transcripts.talk!, words: film.transcripts.talk!.words.map((w) => (w.text === 'pan' ? { ...w, confidence: 0.3 } : w)) } };
    film.run('add_captions', {});
    expect(film.found('unsure-words')[0]!.detail).toContain('"pan"');
  });

  it('checks size and colours', () => {
    const film = Film.finished();
    film.run('set_caption_style', { style: { size: 28 } });
    expect(film.found('captions-small')).toMatchObject([{ severity: 'problem' }]);
    expect(film.fix('captions-small')).toEqual([]);
    film.run('set_caption_style', { preset: 'slider', style: { activeColor: '#d7f64a' } });
    expect(film.found('captions-contrast')).toMatchObject([{ fix: { label: 'Make it black' } }]);
    expect(film.fix('captions-contrast')).toEqual([]);
  });
});

describe('names and words', () => {
  it('writes a brand name the way the brand does', () => {
    const film = Film.finished();
    film.run('set_brand', { name: 'Halden' });
    film.run('add_text', { text: 'The Haldin pan', at: 5, duration: 2 });
    film.run('add_text', { text: 'Holden\'s promise', at: 8, duration: 2 });
    expect(film.found('misspelled').map((f) => f.detail)).toEqual(['"Haldin" should be "Halden". It is written like this once.', '"Holden" should be "Halden". It is written like this once.']);
    expect(film.fix('misspelled')).toHaveLength(1);
    expect(film.fix('misspelled')).toEqual([]);
  });

  it('knows spellings that were noted, and does not trip over names inside names', () => {
    const film = new Film();
    film.transcripts = { talk: { assetId: 'talk', language: 'en', provider: 'test', words: speech('I love my hall den pan and the Halden Pan bag', 1) } };
    film.run('add_clip', { assetId: 'talk', at: 0, from: 0.95, to: 6 });
    film.run('add_captions', { preset: 'clean' });
    film.run('set_brand', { spellings: [{ heard: 'hall den', write: 'Halden' }, { heard: 'Halden', write: 'Halden Pan' }] });
    expect(film.found('misspelled').map((f) => f.fix!.label)).toContain('Write "Halden"');
  });

  it('leaves everyday words and plurals alone', () => {
    const film = Film.finished();
    film.run('set_brand', { name: 'Apple' });
    film.run('add_text', { text: 'Apply today', at: 5, duration: 2 });
    film.run('set_brand', { name: 'Halden' });
    film.run('add_text', { text: 'Two Haldens and a garden', at: 8, duration: 2 });
    expect(film.found('misspelled')).toEqual([]);
  });

  it('finds words the brand avoids, in the voice and on screen', () => {
    const film = Film.finished();
    film.run('set_brand', { avoid: ['sticks', 'cheap'] });
    film.run('add_text', { text: 'CHEAP and cheerful', at: 1, duration: 2 });
    const found = film.found('avoided');
    expect(found.map((f) => f.id)).toEqual(['avoided:cheap', 'avoided:sticks']);
    // Said and captioned at the same moment is one place.
    expect(found[1]!.detail).toMatch(/used at \d:\d\d\.$/);
  });

  it('hears swearing where it matters, and bleeps it', () => {
    const swearing = 'My damn pan burned every egg. Then this shit worked. No bullshit, honestly.';
    const say = (film: Film) => { film.transcripts = { talk: { assetId: 'talk', language: 'en', provider: 'test', words: speech(swearing, 1) } }; return film; };
    const ad = say(Film.finished());
    expect(ad.found('swearing')).toMatchObject([{ severity: 'problem', title: 'Swear words can be heard', detail: '"sh*t" at 0:03 and "b*llsh*t" at 0:04. Ad platforms turn down swearing.', fix: { label: 'Bleep them' } }]);
    expect(ad.fix('swearing')).toEqual([]);
    // The list of words stays when the bleep is switched off, but they can be heard again.
    ad.run('set_bleep', { on: false });
    expect(ad.found('swearing')).toHaveLength(1);
    expect(ad.fix('swearing')).toEqual([]);
    expect(say(Film.finished('clip')).found('swearing')).toMatchObject([{ severity: 'tip' }]);
  });
});
