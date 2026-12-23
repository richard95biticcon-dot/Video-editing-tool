import { AIRY, LOOKS, makeAsset } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { Film } from '../testing';

describe('media', () => {
  it('stops on media that is gone, once per file, and can leave it out', () => {
    const film = Film.finished();
    film.run('add_clip', { assetId: 'broll', at: 4, duration: 2, role: 'broll' });
    film.run('add_clip', { assetId: 'broll', at: 9, duration: 2, role: 'broll' });
    film.asset('broll', { status: 'offline', error: 'The drive is not connected.' });
    const [found, ...rest] = film.found('missing');
    expect(rest).toEqual([]);
    expect(found).toMatchObject({ severity: 'blocker', at: 4 });
    expect(found!.detail).toContain('0:04 and 0:09');
    expect(found!.detail).toContain('The drive is not connected.');
    expect(film.fix('missing')).toEqual([]);
  });

  it('names the look and not the shot when the file of a look is gone, and can take it off', () => {
    const film = Film.finished();
    film.run('add_assets', { assets: [makeAsset({ id: 'warm', kind: 'lut', name: 'warm.cube', files: { original: 'x' } })] });
    const shot = film.track('main').clips[0]!.id;
    film.run('set_color', { clipIds: [shot], lut: 'warm' });
    expect(film.check()).toEqual([]);
    film.asset('warm', { status: 'offline' });
    expect(film.found('missing')).toMatchObject([{ severity: 'blocker', title: 'The file of a look is missing', detail: '"warm.cube" colours "talk.mp4". Its file cannot be read.', clipIds: [shot] }]);
    expect(film.fix('missing')).toEqual([]);
    expect(film.track('main').clips[0]).toMatchObject({ enabled: true, color: { lut: null } });
  });

  it('never stops on what the app draws by itself', () => {
    const film = Film.finished();
    const shot = film.track('main').clips[0]!.id;
    const { clipId: layer } = film.run('add_adjustment', { at: 0, toEnd: true });
    expect(film.check(), 'an empty layer over everything').toEqual([]);
    for (const lut of LOOKS.map((l) => l.id)) film.run('set_color', { clipIds: [shot, layer as string], lut });
    for (const type of AIRY) film.run('add_effect', { clipIds: [layer as string], type });
    film.run('add_route', { places: [{ x: -0.3, y: 0.05 }, { x: 0.3, y: -0.1 }], at: 5 });
    expect(film.check().filter((f) => f.severity === 'blocker' || f.area === 'media')).toEqual([]);
  });

  it('does not care about missing media nobody sees or hears', () => {
    const film = Film.finished();
    const { clipId } = film.run('add_clip', { assetId: 'broll', at: 4, duration: 2, role: 'broll' });
    film.run('set_clip', { clipIds: [clipId as string], enabled: false });
    expect(film.asset('broll', { status: 'error' }).check()).toEqual([]);
  });

  it('waits for imports only while the files the export reads are not there', () => {
    const film = Film.finished();
    film.run('add_clip', { assetId: 'broll', at: 4, duration: 2, role: 'broll' });
    film.run('set_audio', { clipIds: film.track('broll').clips.map((c) => c.id), muted: true });
    expect(film.asset('broll', { status: 'processing', files: {} }).found('importing')).toMatchObject([{ severity: 'blocker', at: 4 }]);
    expect(film.asset('broll', { status: 'processing', files: { original: 'x' } }).found('importing')).toEqual([]);
  });

  it('looks inside nested sequences', () => {
    const film = Film.finished();
    film.run('add_clip', { assetId: 'broll', at: 4, duration: 2, role: 'broll' });
    film.run('nest_clips', { clipIds: film.track('broll').clips.map((c) => c.id) });
    film.asset('broll', { status: 'error' });
    const [found] = film.found('missing');
    expect(found).toMatchObject({ severity: 'blocker', at: 4 });
    expect(found!.fix).toBeUndefined();
    expect(film.seq.tracks.some((t) => t.clips.some((c) => c.id === found!.clipIds![0]))).toBe(true);
  });

  it('tells unfinished media from media that failed', () => {
    const film = Film.finished();
    film.run('add_placeholder', { kind: 'video', at: 4, duration: 2, jobId: 'job_a', name: 'Pour shot' });
    expect(film.found('making')).toMatchObject([{ severity: 'problem', at: 4 }]);
    film.run('resolve_job', { jobId: 'job_a', assetId: null });
    expect(film.found('making')).toEqual([]);
    expect(film.found('unmade')[0]!.detail).toContain('"Pour shot" has nothing to show');
    expect(film.fix('unmade')).toEqual([]);
  });

  it('notices a solo button that was left on', () => {
    const film = Film.finished();
    film.run('set_track', { trackId: film.track('main').id, muted: true });
    film.run('set_track', { trackId: film.track('music').id, solo: true });
    expect(film.found('solo')).toEqual([]);
    film.run('add_clip', { assetId: 'talk', at: 0, duration: 3, role: 'voice', part: 'sound' });
    expect(film.found('solo')[0]!.detail).toBe('Only "Music" will be in the file, without "Voice".');
    expect(film.fix('solo')).toEqual([]);
  });

  it('notices one on a sound group, and that it takes the sound of a picture away', () => {
    const film = Film.finished();
    film.run('set_sound_group', { groupId: 'music', solo: true });
    expect(film.found('solo')[0]!.detail).toBe(`Only "Music" will be in the file, without the sound of "${film.track('main').name}".`);
    expect(film.fix('solo')).toEqual([]);
    expect(film.project.sequences[film.project.activeSequenceId]).not.toHaveProperty('buses');
  });

  it('says that a cover stays behind when its moment was cut out', () => {
    const film = Film.finished();
    film.run('set_cover', { at: 5, title: 'Look' });
    expect(film.check()).toEqual([]);
    film.run('delete_ranges', { ranges: [{ start: 1, end: 2 }] });
    expect(film.found('lost-cover')).toEqual([]);
    film.run('delete_ranges', { ranges: [{ start: 3, end: 5 }] });
    expect(film.found('lost-cover')).toMatchObject([{ severity: 'problem', at: 3 }]);
    film.run('set_cover', { at: 6 });
    expect(film.found('lost-cover')).toEqual([]);
  });

  it('mentions open notes, but not the ones that repeat a missing shot', () => {
    const film = Film.finished();
    film.run('add_marker', { at: 2, name: 'Check the price', kind: 'todo' });
    film.run('add_marker', { at: 3, name: 'Shot needed: a pan', kind: 'todo' });
    expect(film.found('todo')).toMatchObject([{ severity: 'tip', title: 'A note is still open', at: 2 }]);
  });
});
