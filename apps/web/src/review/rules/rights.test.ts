import type { MediaRights } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { LANGUAGES } from '../../studios/clips/languages';
import { reviewSequence } from '../check';
import { openSentence, saysSo } from '../openness';
import { Film } from '../testing';

const music = (rights: Partial<MediaRights>, kind: 'ad' | 'clip' = 'ad') => Film.finished(kind).asset('music', { rights: { source: 'Label', ...rights } });
const NOW = Date.parse('2026-06-15T12:00:00Z');

describe('rights', () => {
  it('watches the date', () => {
    const at = (expires: string) => music({ expires }).check(undefined, NOW).filter((f) => f.area === 'rights').map((f) => [f.id, f.severity]);
    expect(at('2026-06-01')).toEqual([['expired:music', 'problem']]);
    expect(at('2026-06-20')).toEqual([['expires:music', 'tip']]);
    expect(at('2027-06-20')).toEqual([]);
  });

  it.each([
    ['TikTok only', 'problem', 'also meant for Meta.'],
    ['Only for use on Meta and TikTok', 'tip', 'keeps to it'],
    ['Not on TikTok', 'problem', 'also meant for TikTok.'],
    ['Organic posts only', 'problem', 'Replace it for this ad.'],
    ['Not on TV', 'tip', 'keeps to it'],
  ])('reads "%s"', (limits, severity, says) => {
    const [found, ...rest] = music({ limits }).found('limited');
    expect(rest).toEqual([]);
    expect(found).toMatchObject({ severity });
    expect(found!.detail).toContain(says);
  });

  it('says once what applies to several files', () => {
    const note = { source: 'ElevenLabs', limits: 'Commercial use needs a paid plan' };
    const film = music(note).asset('talk', { rights: note });
    expect(film.found('limited')).toMatchObject([{ severity: 'tip', detail: expect.stringMatching(/^"(talk\.mp4|music\.mp3)" and "(talk\.mp4|music\.mp3)" are marked/) }]);
    expect(film.found('limited')[0]!.clipIds!.length).toBeGreaterThan(1);
  });

  it('knows licences that ask for a credit or rule out ads', () => {
    expect(music({ license: 'CC BY 4.0', author: 'Kim Lee', url: 'https://example.com' }).found('credit')[0]!.detail).toContain('"Music: music by Kim Lee, CC BY 4.0 (edited)"');
    expect(music({ license: 'CC0 1.0', author: 'Kim Lee' }).found('credit')).toEqual([]);
    const banned = music({ license: 'CC BY-NC 4.0' });
    expect(banned.found('limited')).toMatchObject([{ severity: 'problem' }]);
    expect(banned.found('credit')).toEqual([]);
    expect(music({ license: 'CC BY-NC 4.0' }, 'clip').found('limited')).toEqual([]);
  });

  it('names the maker on the picture, or in every text that is posted with the video', () => {
    const rights = { license: 'CC BY 4.0', author: 'Kim Lee', url: 'https://example.com/7' };
    const ad = music(rights);
    expect(ad.found('credit')).toMatchObject([{ fix: { label: 'Put it on the picture' } }]);
    expect(ad.fix('credit')).toEqual([]);
    const clip = music(rights, 'clip');
    clip.run('set_sequence', { posts: { tiktok: { title: '', text: 'Eggs again.' }, youtube: { title: 'Eggs', text: 'Song by KIM  LEE' } } });
    expect(clip.found('credit')).toMatchObject([{ fix: { label: 'Add it to the post texts' } }]);
    expect(clip.fix('credit')).toEqual([]);
    expect(clip.seq.posts).toEqual({
      tiktok: { title: '', text: 'Eggs again.\n\nMusic: music by Kim Lee, CC BY 4.0 (edited), https://example.com/7' },
      youtube: { title: 'Eggs', text: 'Song by KIM  LEE' },
    });
  });

  it('asks where the music of an ad comes from', () => {
    const film = Film.finished();
    const { rights: _, ...plain } = film.project.assets.music!;
    film.project = { ...film.project, assets: { ...film.project.assets, music: plain } };
    expect(film.found('music-rights')).toMatchObject([{ severity: 'tip' }]);
    film.asset('music', { ai: { provider: 'local', model: 'local/music', capability: 'music' } });
    expect(film.found('music-rights')).toEqual([]);
  });
});

describe('a line that every video of the brand needs', () => {
  const learned = [{ id: 'les', text: 'Has to be in every video: "Contains 180 mg caffeine per can" readable for two seconds at least.', at: 1 }];
  const film = () => {
    const made = Film.finished();
    made.run('set_learned', { learned });
    return made;
  };

  it('is missed, and stands there after one press', () => {
    const made = film();
    expect(made.found('required')).toMatchObject([{ severity: 'problem', title: 'A line that every video needs is missing', detail: expect.stringContaining('"Contains 180 mg caffeine per can"') }]);
    expect(made.fix('required')).toEqual([]);
    // Small print that covers something or cannot be read would only be the next fault.
    const [note] = made.seq.tracks.flatMap((t) => t.clips).filter((c) => c.text?.text.startsWith('Contains'));
    expect(made.check().filter((f) => f.clipIds?.includes(note!.id))).toEqual([]);
  });

  it('may be written differently or stand in two titles at once, but not for a moment only', () => {
    const made = film();
    made.run('add_text', { text: 'Contains 180MG', at: 4, duration: 3, y: 0.1 });
    expect(made.found('required')[0]!.title).toMatch(/missing/);
    const { clipId } = made.run('add_text', { text: 'caffeine per can.', at: 5.5, duration: 3, y: 0.2 });
    expect(made.found('required')).toMatchObject([{ at: 5.5, title: 'A line that every video needs is gone too soon', detail: expect.stringContaining('stays for 1.5 seconds') }]);
    made.run('trim_clip', { clipId: clipId as string, start: 5 });
    expect(made.found('required')).toEqual([]);
  });

  it('is also known when the rule is kept with the client', () => {
    const { project, transcripts } = Film.finished();
    const found = (lessons?: typeof learned) => reviewSequence(project, project.activeSequenceId, transcripts, NOW, lessons).filter((f) => f.id === 'required:les').length;
    expect([found(), found(learned)]).toEqual([0, 1]);
  });
});

describe('people and voices made with AI', () => {
  it('have to be labelled, with a sentence that is ready to use', () => {
    const film = Film.finished().asset('talk', { syntheticPerson: true });
    const [found] = film.found('undisclosed-ai');
    expect(found).toMatchObject({ severity: 'problem', fix: { label: 'Add the sentence' } });
    expect(found!.detail).toContain('"The person in this video was made with AI."');
    expect(film.fix('undisclosed-ai')).toEqual([]);
    expect(film.check().filter((f) => f.area === 'text')).toEqual([]);
  });

  it('have a sentence in the language of the video, and it counts there', () => {
    const film = Film.finished().asset('talk', { syntheticPerson: true });
    film.project = { ...film.project, sequences: { ...film.project.sequences, [film.seq.id]: { ...film.seq, language: 'de' } } };
    expect(film.found('undisclosed-ai')[0]!.detail).toContain('"Die Person in diesem Video wurde mit KI erstellt."');
    film.run('add_text', { text: 'Mit KI generiert', at: 0, duration: 3 });
    expect(film.found('undisclosed-ai')).toEqual([]);
  });

  it('say so themselves in every language, which an ad for something with AI does not', () => {
    for (const { value } of LANGUAGES) for (const who of [{ person: true, voice: false }, { person: false, voice: true }, { person: true, voice: true }]) expect([value, saysSo(openSentence(value, who), value)]).toEqual([value, true]);
    expect(saysSo('Unsere KI schreibt deine E-Mails', 'de')).toBe(false);
    expect(saysSo('Regala qualcosa ai tuoi amici, creato per loro', 'it')).toBe(false);
    expect(saysSo('Made with AI', 'fr')).toBe(true);
    expect(openSentence('xx', { person: false, voice: true })).toBe('The voice in this video was made with AI.');
  });

  it('are not asked about while other footage covers them, but their voice is', () => {
    const film = new Film().asset('talk', { ai: { provider: 'heygen', model: 'avatar', capability: 'avatar', prompt: 'Hi' } });
    film.run('add_clip', { assetId: 'talk', at: 0, from: 0, to: 4 });
    expect(film.found('undisclosed-ai')).toMatchObject([{ title: 'Say that the person was made with AI', detail: expect.stringContaining('and so was the voice') }]);
    const { clipId } = film.run('add_clip', { assetId: 'broll', at: 0, from: 0, to: 4, role: 'broll' });
    expect(film.found('undisclosed-ai')).toMatchObject([{ title: 'Say that the voice was made with AI' }]);
    film.run('trim_clip', { clipId: clipId as string, end: 3 });
    expect(film.found('undisclosed-ai')).toMatchObject([{ title: 'Say that the person was made with AI' }]);
  });

  it('only a tip when it is just the voice, or not an ad', () => {
    const voice = { ai: { provider: 'elevenlabs', model: 'eleven', capability: 'voiceover' } };
    expect(Film.finished().asset('talk', voice).found('undisclosed-ai')).toMatchObject([{ severity: 'tip', title: 'Say that the voice was made with AI' }]);
    expect(Film.finished('clip').asset('talk', { syntheticPerson: true }).found('undisclosed-ai')).toMatchObject([{ severity: 'tip' }]);
  });
});
