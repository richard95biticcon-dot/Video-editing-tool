import { describe, expect, it } from 'vitest';
import { Film, speech } from '../testing';

const volume = (film: Film, role: string) => film.track(role).clips[0]!.audio.volume;

describe('sound', () => {
  it('asks for sound where people hear it', () => {
    const film = new Film('clip');
    film.run('add_clip', { assetId: 'still', at: 0, duration: 3, role: 'main' });
    expect(film.found('silent')).toMatchObject([{ severity: 'problem' }]);
    expect(film.found('silent')[0]!.detail).toContain('TikTok and YouTube');
    const long = new Film('edit');
    long.run('set_sequence', { aspect: '16:9' });
    long.run('add_clip', { assetId: 'still', at: 0, duration: 3, role: 'main' });
    expect(long.found('silent')).toMatchObject([{ severity: 'tip' }]);
  });

  it('notices holes', () => {
    const film = new Film('clip');
    film.run('add_clip', { assetId: 'still', at: 0, duration: 9, role: 'main' });
    film.run('add_clip', { assetId: 'music', at: 0, duration: 3 });
    film.run('add_clip', { assetId: 'music', at: 5, duration: 4 });
    expect(film.found('quiet')).toMatchObject([{ at: 3, severity: 'tip' }]);
  });

  it('takes a silent card at the end for the ending it is, unless it goes on for long', () => {
    const film = new Film('clip');
    film.run('add_clip', { assetId: 'still', at: 0, duration: 8, role: 'main' });
    film.run('add_clip', { assetId: 'music', at: 0, duration: 5 });
    // The picture alone goes on: somebody forgot it there.
    expect(film.found('quiet')).toMatchObject([{ at: 5, title: 'The sound drops out' }]);
    const clipId = film.run('add_text', { text: 'Hear the whole episode', at: 5, duration: 3 }).clipId as string;
    expect(film.found('quiet')).toEqual([]);
    // Words that were there before are no ending.
    film.run('trim_clip', { clipId, start: 2 });
    expect(film.found('quiet')).toMatchObject([{ title: 'The sound drops out' }]);
    film.run('trim_clip', { clipId, start: 5 });
    film.run('add_clip', { assetId: 'still', at: 8, duration: 5, role: 'main' });
    film.run('trim_clip', { clipId, end: 13 });
    expect(film.found('quiet')).toMatchObject([{ at: 5, title: 'The ending is silent for long', detail: 'There is no sound for the last 8 seconds. Make the ending shorter, or let music run under it.' }]);
  });

  it('lets the sound of a closing card ring out', () => {
    const film = new Film('clip');
    film.run('add_clip', { assetId: 'still', at: 0, duration: 8, role: 'main' });
    film.run('add_clip', { assetId: 'music', at: 0, duration: 4 });
    film.run('add_text', { text: 'Hear the whole episode', at: 4, duration: 4 });
    film.run('add_clip', { assetId: 'music', at: 4, from: 0, to: 1.4, role: 'sfx' });
    expect(film.found('quiet')).toEqual([]);
  });

  it('knows how loud feeds play', () => {
    const film = Film.finished();
    film.run('set_sequence', { loudness: -24 });
    expect(film.found('loudness')).toMatchObject([{ severity: 'problem' }]);
    expect(film.fix('loudness')).toEqual([]);
    film.run('set_sequence', { loudness: -8 });
    expect(film.found('loudness')).toMatchObject([{ severity: 'tip' }]);
  });

  it('turns down music that covers the voice, also when it already makes way', () => {
    const film = Film.finished();
    const { id: trackId } = film.track('music');
    film.run('set_audio', { clipIds: film.track('music').clips.map((c) => c.id), volume: 0 });
    // -16 against -14 minus 14 of ducking.
    expect(film.found('music-over-voice')).toEqual([]);
    film.run('set_track', { trackId, duck: { enabled: false } });
    expect(film.found('music-over-voice')).toMatchObject([{ severity: 'problem' }]);
    expect(film.found('music-over-voice')[0]!.detail).toContain('does not make way');
    expect(film.fix('music-over-voice')).toEqual([]);
    expect(film.track('music').duck.enabled).toBe(true);
    film.run('set_audio', { clipIds: film.track('music').clips.map((c) => c.id), volume: 6 });
    expect(film.found('music-over-voice')).toMatchObject([{ severity: 'tip' }]);
    expect(film.fix('music-over-voice')).toEqual([]);
    expect(volume(film, 'music')).toBeLessThan(0);
  });

  it('matches voices that were recorded at different levels', () => {
    const film = Film.finished();
    film.run('add_assets', { assets: [{ ...film.project.assets.talk!, id: 'guest', name: 'guest.mp4', loudness: -30 }] });
    film.transcripts = { ...film.transcripts, guest: { ...film.transcripts.talk!, assetId: 'guest' } };
    film.run('add_clip', { assetId: 'guest', from: 0.95, to: 4 });
    expect(film.found('uneven')).toMatchObject([{ severity: 'problem' }]);
    expect(film.found('uneven')[0]!.detail).toBe('"guest.mp4" is 14 dB quieter than "talk.mp4".');
    film.asset('guest', { loudness: -26 });
    expect(film.fix('uneven')).toEqual([]);
  });

  it('hears one person get louder, and evens that out', () => {
    const film = Film.finished();
    expect(film.found('uneven-passages')).toEqual([]);
    film.asset('talk', { levels: [{ from: 0, to: 4.9, by: 0 }, { from: 5, to: 7, by: -5.2 }, { from: 7.1, to: 60, by: 0 }] });
    const [found] = film.found('uneven-passages');
    expect(found).toMatchObject({ severity: 'problem', at: expect.closeTo(4.05, 1), detail: 'A passage in "talk.mp4" is 5.2 dB louder than the rest.' });
    expect(film.fix('uneven-passages')).toEqual([]);
    expect(film.track('main').clips.every((c) => c.audio.even)).toBe(true);
    // What is not heard does not count, and small differences are how people speak.
    film.asset('talk', { levels: [{ from: 0, to: 50, by: 0 }, { from: 51, to: 60, by: -8 }] });
    film.run('set_audio', { clipIds: film.track('main').clips.map((c) => c.id), even: false });
    expect(film.found('uneven-passages')).toEqual([]);
    film.asset('talk', { levels: [{ from: 0, to: 4.9, by: 2 }, { from: 5, to: 7, by: -2.9 }, { from: 7.1, to: 60, by: 4 }] });
    expect(film.found('uneven-passages')).toMatchObject([{ severity: 'tip', detail: '3 passages in "talk.mp4" are up to 4 dB louder or quieter than the rest.' }]);
  });

  it('goes by what a clip plays, and not by what its recording measures as a whole', () => {
    const film = Film.finished();
    film.run('add_assets', { assets: [{ ...film.project.assets.talk!, id: 'guest', name: 'guest.mp4', loudness: -16, levels: [{ from: 0, to: 30, by: 0 }, { from: 31, to: 60, by: -12 }] }] });
    film.transcripts = { ...film.transcripts, guest: { ...film.transcripts.talk!, assetId: 'guest' } };
    const { clipId } = film.run('add_clip', { assetId: 'guest', from: 0.95, to: 4 });
    expect(film.found('uneven')).toEqual([]);
    // Without its loud half the recording is 9 dB quieter than it measured.
    film.run('set_audio', { clipIds: [clipId as string], even: true });
    expect(film.found('uneven')).toMatchObject([{ detail: '"guest.mp4" is 9 dB quieter than "talk.mp4".' }]);
    expect(film.fix('uneven')).toEqual([]);
  });

  it('warns about clips that are turned up until they distort', () => {
    const film = Film.finished();
    film.run('set_audio', { clipIds: film.track('music').clips.map((c) => c.id), volume: 9 });
    expect(film.found('hot')).toMatchObject([{ severity: 'tip' }]);
    expect(film.fix('hot')).toEqual([]);
  });

  it('completes a word that is cut near its end, and drops a snippet of one', () => {
    const film = new Film('clip');
    film.transcripts = { talk: { assetId: 'talk', language: 'en', provider: 'test', words: speech('one two three four five six seven eight', 1, 1) } };
    // "four" lasts from 4 to 4.85.
    const { clipId } = film.run('add_clip', { assetId: 'talk', at: 0, from: 0.9, to: 4.6 });
    film.run('add_clip', { assetId: 'still', duration: 2, role: 'main', mode: 'append' });
    expect(film.found('cut-word')).toMatchObject([{ id: `cut-word:${String(clipId)}:out`, severity: 'problem', fix: { label: 'Let it finish' } }]);
    expect(film.fix('cut-word')).toEqual([]);
    expect(film.found('gap')).toEqual([]);

    film.run('trim_clip', { clipId: clipId as string, endBy: -0.72, ripple: 'all' });
    expect(film.found('cut-word')).toMatchObject([{ fix: { label: 'Cut it out' } }]);
    expect(film.fix('cut-word')).toEqual([]);

    film.run('trim_clip', { clipId: clipId as string, startBy: 0.4, ripple: 'all' });
    expect(film.found('cut-word')).toMatchObject([{ id: `cut-word:${String(clipId)}:in`, at: 0 }]);
    expect(film.fix('cut-word')).toEqual([]);
  });

  it('does not end a clip on the first word of the next sentence, or begin it with the last one of the sentence before', () => {
    const film = new Film('clip');
    film.transcripts = { talk: { assetId: 'talk', language: 'en', provider: 'test', words: speech('We left. That was it. No way back.', 1, 1) } };
    // "left." lasts from 2 to 2.85, and "No" from 6 to 6.85.
    film.run('add_clip', { assetId: 'talk', at: 0, from: 2.3, to: 6.6 });
    expect(film.found('cut-word').map((f) => f.fix?.label)).toEqual(['Cut it out', 'Cut it out']);
    film.fix('cut-word');
    expect(film.fix('cut-word')).toEqual([]);
    expect(film.check().filter((f) => f.area === 'sound' && f.severity === 'problem')).toEqual([]);
    // A sentence of one word is a whole one.
    film.transcripts = { talk: { assetId: 'talk', language: 'en', provider: 'test', words: speech('Did you leave? No. We stayed.', 1, 1) } };
    const [clip] = film.track('main').clips;
    film.run('trim_clip', { clipId: clip!.id, from: 0.9, to: 4.6 });
    expect(film.found('cut-word')).toMatchObject([{ fix: { label: 'Let it finish' } }]);
  });

  it('does not mistake a split for a cut', () => {
    const film = Film.finished();
    film.run('split_clip', { at: 5.17 });
    expect(film.found('cut-word')).toEqual([]);
  });

  it('listens to how the music ends', () => {
    const film = Film.finished();
    const ids = film.track('music').clips.map((c) => c.id);
    film.run('set_audio', { clipIds: ids, fadeOut: 0 });
    expect(film.found('music-stops')).toMatchObject([{ severity: 'tip' }]);
    expect(film.fix('music-stops')).toEqual([]);
    film.run('set_audio', { clipIds: ids, fadeOut: 0 });
    film.run('trim_clip', { clipId: ids[0]!, end: 9 });
    expect(film.found('music-short')).toMatchObject([{ fix: { label: 'Let it play to the end' } }]);
    expect(film.fix('music-short')).toEqual([]);
    film.run('trim_clip', { clipId: ids[0]!, end: 9 });
    film.asset('music', { duration: 9 });
    expect(film.found('music-short')).toMatchObject([{ fix: { label: 'Fade it out' } }]);
    expect(film.fix('music-short')).toEqual([]);
  });

  it('cuts music to fit when it was listened to, and leaves its own ending alone', () => {
    const film = Film.finished();
    const [music] = film.track('music').clips;
    const places = [2, 6, 10].flatMap((a) => [4, 8, 12, 16].map((by) => ({ a, b: a + by, likeness: 0.95, same: 1 })));
    film.asset('music', { duration: 60, beats: Array.from({ length: 112 }, (_, i) => i / 2), repeats: { end: 58, fades: 57, bar: 4, one: 0, places } });
    film.run('set_audio', { clipIds: [music!.id], fadeOut: 0 });
    expect(film.found('music-stops')).toMatchObject([{ fix: { label: 'Cut it to fit', edits: [{ name: 'fit_music' }] } }]);
    expect(film.fix('music-stops')).toEqual([]);
    expect(film.found('music-short')).toEqual([]);
  });

  it('does not fade out music that is over with its own ending', () => {
    const film = Film.finished();
    const [music] = film.track('music').clips;
    film.run('trim_clip', { clipId: music!.id, end: 9 });
    film.run('set_audio', { clipIds: [music!.id], fadeOut: 0 });
    film.asset('music', { duration: 9, beats: [], repeats: { end: 8.5, fades: 8, bar: 4, one: 0, places: [] } });
    const [short] = film.found('music-short');
    expect(short).not.toHaveProperty('fix');
    expect(short!.detail).toMatch(/Add another piece, or let this one begin later\.$/);
  });

  it('does not let the computer voice out', () => {
    const film = Film.finished();
    film.asset('talk', { ai: { provider: 'local', model: 'local/computer-voice', capability: 'voiceover' } });
    expect(film.found('stand-in-voice')).toMatchObject([{ severity: 'problem', at: 0 }]);
  });
});
