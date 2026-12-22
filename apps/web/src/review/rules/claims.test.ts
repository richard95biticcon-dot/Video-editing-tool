import { describe, expect, it } from 'vitest';
import { Film, speech } from '../testing';

const saying = (text: string, kind: 'ad' | 'clip' = 'ad'): Film => {
  const film = new Film(kind);
  film.transcripts = { talk: { assetId: 'talk', language: 'en', provider: 'test', words: speech(text, 1) } };
  film.run('add_clip', { assetId: 'talk', at: 0, from: 0.95, to: 12 });
  return film;
};

describe('claims', () => {
  it('reads what is said, once, although the captions repeat it', () => {
    const film = saying('Well, this tea cures diabetes.');
    film.run('add_captions', {});
    const found = film.found('claim');
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ severity: 'problem', area: 'claims', title: 'A health claim that needs care' });
    expect(found[0]!.detail).toContain('said at 0:00');
    expect(found[0]!.at).toBeCloseTo(0.05, 1);
  });

  it('reads titles, captions without a transcript and the text beside the post', () => {
    const film = new Film();
    film.run('add_clip', { assetId: 'broll', at: 0, duration: 12 });
    film.run('add_text', { text: 'This tea cures diabetes', at: 2, duration: 3 });
    film.run('write_captions', { lines: [{ text: 'It cures cancer', start: 6, end: 8 }] });
    film.run('set_sequence', { posts: { tiktok: { title: '', text: 'Our tea cures arthritis' } } });
    const found = film.found('claim');
    expect(found.map((f) => f.at)).toEqual([undefined, 2, 6]);
    expect(found[0]!.detail).toContain('in the post text');
    expect(found[0]!.clipIds).toBeUndefined();
  });

  it('lets people talk outside of ads, apart from what gets videos taken down', () => {
    expect(saying('I have been using it for a year and it is the number one pan.', 'clip').found('claim')).toEqual([]);
    expect(saying('This tea cures diabetes.', 'clip').found('claim')).toMatchObject([{ severity: 'tip' }]);
  });

  it('does not let a made-up person claim an experience', () => {
    const film = saying('I have been using this pan for a year.');
    expect(film.found('claim')).toMatchObject([{ severity: 'tip' }]);
    film.asset('talk', { syntheticPerson: true });
    expect(film.found('claim')).toMatchObject([{ severity: 'problem' }]);
    expect(film.found('claim')[0]!.detail).toContain('A person made with AI cannot say this.');
  });
});
