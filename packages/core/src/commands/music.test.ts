import { describe, expect, it } from 'vitest';
import { sampleKeyframes } from '../ease';
import { undo } from '../history';
import { fitMusic, GIVE, musicEnding, musicJoins, pictureEnd, type MusicFit } from '../musicFit';
import { checkSequence, clipEnd } from '../timeline';
import type { Clip, Repeats } from '../types';
import { Editor } from './testing';

/**
 * A song of 60 seconds at 120 beats a minute: sections of 8 seconds in the order A A B A C, then a chord at 40 that rings until
 * 43, and silence. What sounds alike follows from that: every beat of an A has its likes in the other two.
 */
const BEATS = Array.from({ length: 88 }, (_, i) => i * 0.5);
const A = [0, 8, 24];
const SONG: Repeats = {
  end: 43, fades: 42, bar: 4, one: 0,
  places: A.flatMap((a, i) => A.slice(i + 1).flatMap((b) => [2, 4, 6].map((into) => ({ a: a + into, b: b + into, likeness: 1, same: 1 })))),
};
const heard = (fit: MusicFit, seconds: number) => ({ length: fit.jumps.reduce((sum, j) => sum - (j.to - j.from), SONG.end - fit.from), over: fit.over, seconds });

describe('music that has to last', () => {
  const best = (seconds: number, more = {}) => fitMusic(BEATS, SONG, { from: 0, seconds, ...more })[0]!;

  it('its own length is left alone', () => {
    expect(best(43)).toMatchObject({ jumps: [], from: 0, pace: 1, over: 0, cost: 0 });
    // Not much is missed when the last chord cannot ring out to the end.
    expect(best(42.2)).toMatchObject({ jumps: [], pace: 1, over: 0, cost: expect.closeTo(0.12, 5) });
  });

  it('less leaves out what lies between two places that sound alike', () => {
    expect(best(35).jumps).toEqual([expect.objectContaining({ from: 4, to: 12, likeness: 1, even: true })]);
    expect(best(27).jumps).toEqual([expect.objectContaining({ from: 10, to: 26 })]);
    expect(best(19).jumps).toEqual([expect.objectContaining({ from: 4, to: 28 })]);
  });

  it('more plays a part again, as often as it takes', () => {
    expect(best(51).jumps).toEqual([expect.objectContaining({ from: 10, to: 2 })]);
    const long = best(43 + 5 * 24);
    expect(long.jumps.every((j) => j.to < j.from)).toBe(true);
    expect(heard(long, 163).length).toBeCloseTo(163, 1);
  });

  it('a length between two of those runs a little faster or slower, and never much', () => {
    const slow = best(35.4);
    expect(slow.jumps).toHaveLength(1);
    expect(slow.pace).toBeCloseTo(35 / 35.4, 5);
    expect(slow.over).toBe(0);
    expect(best(33.8).pace).toBeCloseTo(34 / 33.8, 5);
    for (let seconds = 12; seconds < 130; seconds += 0.7) expect(Math.abs(best(seconds).pace - 1)).toBeLessThanOrEqual(GIVE + 1e-9);
  });

  it('a length nothing adds up to is told apart from one that fits', () => {
    const off = best(39);
    expect(off.over).not.toBe(0);
    expect(off.cost).toBeGreaterThan(1.5);
  });

  it('may begin later in the song when that is the better way, at the start of a bar', () => {
    const later = best(39, { later: 0.8 });
    expect(later.jumps).toEqual([]);
    expect(later.from).toBeCloseTo(4 - 0.02, 5);
    // A clean cut is worth more than the first notes.
    expect(best(35, { later: 0.8 }).from).toBe(0);
    expect(best(35, { later: 0 }).from).toBeCloseTo(8 - 0.02, 5);
  });

  it('is never chopped up: at least two bars are played in one go', () => {
    for (let seconds = 14; seconds < 90; seconds += 1.3) {
      const { jumps } = best(seconds);
      let at = 0;
      for (const jump of jumps) {
        expect(jump.from - at).toBeGreaterThanOrEqual(4 - 1e-6);
        at = jump.to;
      }
      expect(SONG.end - at).toBeGreaterThanOrEqual(4);
    }
  }, 20_000);

  it('would rather leave out half a bar than a single beat, and whole bars rather than that', () => {
    const odd: Repeats = { ...SONG, places: [{ a: 4, b: 12, likeness: 0.9, same: 0 }, { a: 6, b: 13, likeness: 0.9, same: 0 }, { a: 5, b: 12.5, likeness: 0.9, same: 0 }] };
    const [first, second] = fitMusic(BEATS, odd, { from: 0, seconds: 35.4, ways: 2 });
    expect(first!.jumps[0]).toMatchObject({ from: 4, to: 12, even: true });
    expect(second!.jumps[0]).toMatchObject({ from: 6, to: 13, even: false });
  });

  it('never jumps to a beat at the very start, where no sound comes before it to blend with', () => {
    const start: Repeats = { ...SONG, places: [{ a: 0, b: 8, likeness: 1, same: 1 }] };
    expect(best(51).jumps).toHaveLength(1);
    expect(fitMusic(BEATS, start, { from: 0, seconds: 51 })[0]!.jumps).toEqual([]);
  });

  it('has other ways, each somewhere else', () => {
    const ways = fitMusic(BEATS, SONG, { from: 0, seconds: 27, ways: 3 });
    expect(ways).toHaveLength(3);
    expect(new Set(ways.map((w) => w.jumps.map((j) => `${j.from}>${j.to}`).join()))).toHaveProperty('size', 3);
    expect(ways.map((w) => w.cost)).toEqual(ways.map((w) => w.cost).sort((a, b) => a - b));
    // The whole song is one way, not two.
    expect(fitMusic(BEATS, SONG, { from: 0, seconds: 43, ways: 3 }).filter((w) => !w.jumps.length)).toHaveLength(1);
  });

  it('without a beat can only begin later', () => {
    const calm = { ...SONG, places: [] };
    expect(fitMusic([], calm, { from: 0, seconds: 20, later: 0.8 })[0]).toMatchObject({ from: 23, jumps: [], over: 0 });
    expect(fitMusic([], calm, { from: 0, seconds: 20 })[0]!.over).toBeLessThan(-20);
    expect(fitMusic([], calm, { from: 0, seconds: 60, later: 0.8 })[0]!.over).toBeGreaterThan(15);
  });
});

describe('fit_music', () => {
  /** So many seconds of picture, with the whole song under it. */
  const scene = (seconds = 27, repeats: Repeats | null = SONG) => {
    const e = new Editor();
    e.project = { ...e.project, assets: { ...e.project.assets, ast_song: { ...e.project.assets.ast_music!, id: 'ast_song', name: 'Song', duration: 44, beats: BEATS, ...(repeats && { repeats }) } } };
    e.run('add_clip', { assetId: 'ast_wide', at: 0, from: 0, to: seconds });
    const music = e.run('add_clip', { assetId: 'ast_song', at: 0, from: 0, to: 44, role: 'music' }).clipId;
    return { e, music, pieces: () => e.track('music').clips as Clip[] };
  };
  /** The moment of the file that is heard at a frame. */
  const heardAt = (c: Clip, frame: number, fps = 30) => c.sourceIn + ((frame - c.start) / fps) * c.speed;

  it('ends with the picture, as ordinary clips with short blends on the beat', () => {
    const { e, music, pieces } = scene(27);
    const out = e.run('fit_music', { clipId: music });
    const [one, two] = pieces();
    expect(pieces()).toHaveLength(2);
    expect(out).toMatchObject({ clipIds: [one!.id, two!.id], endsAt: 27, beginsAt: 0, pace: 1, joins: [{ likeness: 1, wholeBars: true }] });
    expect(clipEnd(two!)).toBe(27 * 30);
    expect(one).toMatchObject({ id: music, start: 0, sourceIn: 0, speed: 1 });
    // Its ending falls on the last frame.
    expect(heardAt(two!, 27 * 30)).toBeCloseTo(43, 2);
    // The beat at 10 seconds is the one at 26, just after the cut, and exactly as late as it would have been.
    expect(two!.start).toBe(Math.floor((10 - 0.02) * 30));
    expect(two!.sourceIn - heardAt(one!, two!.start)).toBeCloseTo(16, 6);
    expect(two!.transitionIn).toMatchObject({ type: 'dissolve', align: 'end', duration: 3, same: 1 });
    expect(two!.audio.fadeOut).toBe(0);
    expect(checkSequence(e.seq, e.project)).toEqual([]);
    expect(e.lastNotes[0]).toBe('The music is cut at 0:10.0. That should not be heard. Its ending falls on 0:27.0.');
  });

  it('is one step, and does it anew when the video has another length', () => {
    const { e, music, pieces } = scene(27);
    e.run('fit_music', { clipId: music });
    const before = e.history.past.length;
    e.run('trim_clip', { clipId: e.track('main').clips[0]!.id, end: 19 });
    e.run('fit_music', { clipId: pieces()[1]!.id });
    expect(e.history.past.length).toBe(before + 2);
    expect(clipEnd(pieces().at(-1)!)).toBe(19 * 30);
    expect(heardAt(pieces().at(-1)!, 19 * 30)).toBeCloseTo(43, 2);
    expect(pieces()[0]).toMatchObject({ id: music, sourceIn: 0 });
    e.run('trim_clip', { clipId: e.track('main').clips[0]!.id, end: 43 });
    e.run('fit_music', {});
    expect(pieces()).toHaveLength(1);
    expect(pieces()[0]).toMatchObject({ sourceIn: 0, speed: 1, preservePitch: true, duration: 43 * 30 });
  });

  it('keeps the beat steady at another tempo and other frame rates', () => {
    for (const fps of [24, 25, 29.97, 30, 60]) {
      const { e, music, pieces } = scene(27.3);
      e.run('set_sequence', { fps });
      e.run('fit_music', { clipId: music });
      const rate = fps === 29.97 ? 30_000 / 1001 : fps;
      const all = pieces();
      expect(all.length).toBeGreaterThan(1);
      const step = 0.5 / all[0]!.speed;
      const beats = all.flatMap((c) => BEATS.map((b) => (c.start / rate + (b - c.sourceIn) / c.speed)).filter((t) => t >= c.start / rate - 1e-6 && t < clipEnd(c) / rate - 1e-6));
      beats.slice(1).forEach((t, i) => expect(t - beats[i]!, `${fps} fps, beat ${i}`).toBeCloseTo(step, 6));
      expect(all.every((c) => c.speed === all[0]!.speed && c.preservePitch === (c.speed === 1))).toBe(true);
    }
  });

  it('keeps loudness, sound settings, fade in and every change of level where they were', () => {
    const { e, music, pieces } = scene(27);
    e.run('set_audio', { clipIds: [music], volume: -9, eqLow: 3, fadeIn: 0.5 });
    e.run('set_keyframes', { clipId: music, path: 'audio.volume', keys: [{ t: 0, v: -9 }, { t: 9, v: -9 }, { t: 11, v: -20 }, { t: 20, v: -20 }, { t: 21, v: -9 }] });
    const level = (frame: number) => {
      const clip = pieces().find((c) => c.start <= frame && clipEnd(c) > frame)!;
      return sampleKeyframes(clip.keyframes['audio.volume'], frame - clip.start, clip.audio.volume);
    };
    const before = [0, 280, 300, 325, 500, 615, 800].map(level);
    e.run('fit_music', { clipId: music });
    expect([0, 280, 300, 325, 500, 615, 800].map(level)).toEqual(before.map((v) => expect.closeTo(v, 5)));
    e.run('fit_music', { clipId: music, way: 2 });
    expect([0, 280, 300, 325, 500, 615, 800].map(level)).toEqual(before.map((v) => expect.closeTo(v, 5)));
    expect(pieces().every((c) => c.audio.eqLow === 3)).toBe(true);
    expect(pieces()[0]!.audio.fadeIn).toBe(15);
    // One piece was made quieter by hand: that stretch of the video stays quieter.
    e.run('set_keyframes', { clipId: pieces()[1]!.id, path: 'audio.volume', keys: [{ t: 0, v: -30 }] });
    const cut = pieces()[1]!.start;
    e.run('fit_music', { clipId: music });
    expect([0, cut - 1, cut, 800].map(level)).toEqual([-9, expect.any(Number), -30, -30]);
  });

  it('ends on a marker, by name or by id, or at a time', () => {
    const { e, music, pieces } = scene(40);
    const { markerId } = e.run('add_marker', { at: 19, name: 'Logo' }) as { markerId: string };
    for (const input of [{ marker: 'logo' }, { marker: markerId }, { end: 19 }]) {
      e.run('fit_music', { clipId: music, ...input });
      expect(clipEnd(pieces().at(-1)!)).toBe(19 * 30);
      const back = undo(e.project, e.history)!;
      [e.project, e.history] = [back.project, back.history];
    }
    expect(() => e.run('fit_music', { clipId: music, marker: 'Outro' })).toThrow(/no marker "Outro"/);
  });

  it('stops before whatever comes next on its track, and never lies over it', () => {
    const { e, music, pieces } = scene(40);
    e.run('fit_music', { clipId: music, end: 19 });
    e.run('add_clip', { assetId: 'ast_music', at: 27, from: 0, to: 10, trackId: e.track('music').id });
    e.run('fit_music', { clipId: music });
    expect(clipEnd(pieces().at(-2)!)).toBe(27 * 30);
    expect(() => e.run('fit_music', { clipId: music, end: 35 })).toThrow(/begins on the same track at 0:27/);
  });

  it('fades what is left of the last chord when it had to be cut short', () => {
    const { e, music, pieces } = scene(26.3);
    e.run('fit_music', { clipId: music });
    expect(clipEnd(pieces().at(-1)!)).toBe(Math.round(26.3 * 30));
    expect(pieces().at(-1)!.audio.fadeOut).toBeGreaterThan(20);
  });

  it('lets music without a match begin later, and says so', () => {
    const { e, music, pieces } = scene(20, { ...SONG, places: [] });
    e.run('fit_music', { clipId: music });
    expect(pieces()).toHaveLength(1);
    expect(heardAt(pieces()[0]!, 600)).toBeGreaterThan(41.9);
    expect(e.lastNotes[0]).toMatch(/^The music now begins at 0:2\d of the song\./);
  });

  it('begins as it does now, from the top of the song, or wherever it fits', () => {
    const { e, music, pieces } = scene(27);
    e.run('fit_music', { clipId: music, begin: 'free' });
    expect(pieces()).toHaveLength(1);
    const later = pieces()[0]!.sourceIn;
    expect(later).toBeGreaterThan(14);
    // Whoever likes it that way keeps it, and there is a way back.
    e.run('fit_music', { clipId: music, end: 35 });
    expect(pieces()[0]!.sourceIn).toBe(later);
    expect(pieces().length).toBeGreaterThan(1);
    e.run('fit_music', { clipId: music, end: 35, begin: 'top' });
    expect(pieces()[0]!.sourceIn).toBe(0);
    expect(heardAt(pieces().at(-1)!, 35 * 30)).toBeCloseTo(43, 2);
  });

  it('explains what stands in the way', () => {
    const { e, music } = scene(27, null);
    expect(() => e.run('fit_music', { clipId: music })).toThrow(expect.objectContaining({ message: 'Nobody has listened to "Song" for places that sound alike.', hint: expect.stringContaining('analyze_media') }));
    const short = scene(60, { ...SONG, places: [] });
    expect(() => short.e.run('fit_music', {})).toThrow(/16 seconds too short, and no two places in it sound alike/);
    const { e: other, music: song } = scene(27);
    other.run('set_speed', { clipId: song, speed: 1, reversed: true });
    expect(() => other.run('fit_music', { clipId: song })).toThrow(/plays backwards/);
    expect(() => scene(27).e.run('fit_music', { end: 2 })).toThrow(/too few/);
    expect(() => new Editor().run('fit_music', {})).toThrow('There is no music on the timeline.');
  });

  it('its blends can be changed and taken away by hand, and remember how alike the two sounds are', () => {
    const { e, music, pieces } = scene(27);
    e.run('fit_music', { clipId: music });
    const second = pieces()[1]!.id;
    e.run('set_transition', { clipIds: [second], type: 'dissolve', seconds: 0.4 });
    expect(pieces()[1]!.transitionIn).toMatchObject({ duration: 12, align: 'end', same: 1 });
    expect(e.lastNotes).toEqual([]);
    e.run('set_transition', { clipIds: [second], type: null });
    expect(pieces()[1]!.transitionIn).toBeUndefined();
    for (const input of [{ type: 'slide' as const }, { type: 'dissolve' as const, where: 'end' as const }, { type: 'dissolve' as const, clipIds: [music] }]) {
      expect(() => e.run('set_transition', { clipIds: [second], ...input })).toThrow('A sound can only blend into the sound it touches.');
    }
  });

  it('can be told how it stands: when it is over, and where it was cut', () => {
    const { e, music, pieces } = scene(27);
    const song = e.project.assets.ast_song!;
    const standing = () => musicEnding(song, pieces().at(-1)!, 30);
    expect(standing()).toEqual({ own: true, at: 43 * 30 });
    e.run('trim_clip', { clipId: music, end: 27 });
    expect(standing()).toEqual({ own: false, at: 27 * 30 });
    expect(musicJoins(song, pieces(), 30)).toEqual([]);
    e.run('fit_music', { clipId: music });
    expect(standing()).toEqual({ own: true, at: 27 * 30 });
    expect(musicJoins(song, pieces(), 30)).toEqual([{ clip: pieces()[1], heard: 'no' }]);
    // A split is no cut, and what was trimmed by hand was never compared.
    e.run('split_clip', { clipIds: [music], at: 5 });
    expect(musicJoins(song, pieces(), 30).map((j) => j.heard)).toEqual(['no']);
    e.run('slip_clip', { clipId: pieces()[1]!.id, by: 0.3 });
    expect(musicJoins(song, pieces(), 30).map((j) => j.heard)).toEqual([null, null]);
    e.run('fit_music', { clipId: music });
    expect(musicJoins(song, pieces(), 30).map((j) => j.heard)).toEqual(['no']);
    // The file goes on in silence after the music: it is over when nothing is heard any more.
    e.run('trim_clip', { clipId: pieces().at(-1)!.id, end: 28 });
    expect(standing()).toEqual({ own: true, at: 27 * 30 });
    expect(pictureEnd(e.seq, e.track('music'))).toBe(27 * 30);
  });

  it('keeps a tempo somebody chose', () => {
    const { e, music, pieces } = scene(27);
    e.run('set_speed', { clipId: music, speed: 1.25 });
    e.run('fit_music', { clipId: music });
    expect(pieces()[0]!.speed / 1.25).toBeGreaterThan(1 - GIVE - 1e-6);
    expect(pieces()[0]!.speed / 1.25).toBeLessThan(1 + GIVE + 1e-6);
    expect(pieces()[0]!.preservePitch).toBe(true);
    expect(heardAt(pieces().at(-1)!, 27 * 30)).toBeGreaterThan(41.9);
  });
});
