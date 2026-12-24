import { clipEnd } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { Film } from '../testing';

/** Pictures only, so nothing but the edit itself is judged. */
const silent = (): Film => new Film('clip');

describe('gaps', () => {
  it('closes a gap where nobody speaks', () => {
    const film = silent();
    film.run('add_clip', { assetId: 'broll', at: 0, duration: 3 });
    film.run('add_clip', { assetId: 'still', at: 4, duration: 3, role: 'main' });
    expect(film.found('gap')).toMatchObject([{ severity: 'problem', at: 3, fix: { label: 'Close the gap' } }]);
    expect(film.fix('gap')).toEqual([]);
    expect(film.track('main').clips.map((c) => c.start)).toEqual([0, 90]);
  });

  it('stretches a neighbour when someone speaks, so no word is lost', () => {
    const film = silent();
    film.run('add_clip', { assetId: 'talk', at: 0, from: 1, to: 9, role: 'voice', part: 'sound' });
    film.run('add_clip', { assetId: 'broll', at: 0, duration: 3, role: 'main' });
    film.run('add_clip', { assetId: 'still', at: 4, duration: 4, role: 'main' });
    expect(film.found('gap')).toMatchObject([{ fix: { label: 'Stretch a clip over it' } }]);
    expect(film.found('gap')[0]!.detail).toContain('while someone speaks');
    expect(film.fix('gap')).toEqual([]);
    expect(film.track('voice').clips).toHaveLength(1);
  });

  it('offers nothing when the footage is not long enough', () => {
    const film = silent();
    film.run('add_clip', { assetId: 'talk', at: 0, from: 1, to: 14, role: 'voice', part: 'sound' });
    film.run('add_clip', { assetId: 'broll', at: 0, duration: 12, role: 'main' });
    const [found] = film.found('gap');
    expect(found).toMatchObject({ id: 'gap:end', at: 12 });
    expect(found!.fix).toBeUndefined();
    expect(found!.detail).toContain('Put footage over it');
  });

  it('ends the video with its picture when only music goes on', () => {
    const film = silent();
    film.run('add_clip', { assetId: 'broll', at: 0, duration: 5 });
    film.run('add_clip', { assetId: 'music', at: 0, duration: 8 });
    expect(film.found('gap')).toMatchObject([{ id: 'gap:end', fix: { label: 'End with the picture' } }]);
    expect(film.fix('gap')).toEqual([]);
    expect(clipEnd(film.track('music').clips[0]!)).toBe(150);
  });

  it('leaves locked tracks alone', () => {
    const film = silent();
    film.run('add_clip', { assetId: 'still', at: 0, duration: 3, role: 'main' });
    film.run('add_clip', { assetId: 'still', at: 4, duration: 3, role: 'main' });
    film.run('set_track', { trackId: film.track('main').id, locked: true });
    expect(film.found('gap')).toHaveLength(1);
    expect(film.found('gap')[0]!.fix).toBeUndefined();
  });

  it('says so when there is no picture at all', () => {
    const film = silent();
    film.run('add_clip', { assetId: 'music', at: 0, duration: 8 });
    expect(film.found('no-picture')).toHaveLength(1);
    expect(film.found('gap')).toEqual([]);
  });
});

describe('a shot that flashes up beside a cut', () => {
  /** Two shots, and a picture over the end of the first one and maybe the beginning of the second. */
  const film = (from: number, to: number, assetId = 'still') => {
    const it = silent();
    it.run('add_clip', { assetId: 'broll', at: 0, from: 0, to: 4, role: 'main' });
    it.run('add_clip', { assetId: 'talk', at: 4, from: 1, to: 5, role: 'main' });
    it.run('add_clip', { assetId, at: from / 30, ...(assetId === 'still' ? { duration: (to - from) / 30 } : { from: 1, to: 1 + (to - from) / 30 }), role: 'broll' });
    return it;
  };

  it('is covered by the picture that ends or begins a moment beside it', () => {
    for (const [from, to, at, text, span] of [
      [60, 117, 3.9, 'ends 3 frames before the cut, so "broll.mp4" is seen again for a moment.', [60, 120]],
      [121, 180, 4, 'begins a frame after the cut, so "talk.mp4" is seen for a moment first.', [120, 180]],
      [150, 236, 7.867, 'ends 4 frames before the end of the video, so "talk.mp4" is seen again for a moment.', [150, 240]],
      [2, 60, 0, 'begins 2 frames after the beginning of the video, so "broll.mp4" is seen for a moment first.', [0, 60]],
    ] as [number, number, number, string, number[]][]) {
      const it = film(from, to);
      const found = it.found('flash');
      expect(found, text).toMatchObject([{ severity: 'problem', at, fix: { label: 'Stretch a clip over it' } }]);
      expect(found[0]!.detail).toContain(text);
      expect(it.fix('flash')).toEqual([]);
      expect(it.track('broll').clips.map((c) => [c.start, clipEnd(c)])).toEqual([span]);
    }
  });

  it('gets the cut moved there when the picture has nothing more to show', () => {
    const it = silent();
    it.run('add_clip', { assetId: 'talk', at: 0, from: 1, to: 5, role: 'main' });
    it.run('add_clip', { assetId: 'talk', at: 4, from: 8, to: 12, role: 'main' });
    it.run('add_clip', { assetId: 'broll', at: 122 / 30, from: 0, to: 1, role: 'broll' });
    // Moved a little it still hides everything.
    it.run('set_clip', { clipIds: [it.track('broll').clips[0]!.id], y: 0.004 });
    expect(it.found('flash')).toMatchObject([{ fix: { label: 'Move the cut there' } }]);
    expect(it.fix('flash')).toEqual([]);
    expect(it.track('main').clips.map((c) => [c.start, clipEnd(c)])).toEqual([[0, 122], [122, 240]]);
  });

  it('is found between two pictures as well', () => {
    const it = film(30, 60);
    it.run('add_clip', { assetId: 'still', at: 63 / 30, duration: 1, role: 'broll' });
    expect(it.found('flash')[0]!.detail).toContain('ends 3 frames before "still.png" begins, so "broll.mp4" is seen between them.');
  });

  it('is not one that is seen for long enough, that is as short as it is, or that a small picture lies over', () => {
    expect(film(60, 113).found('flash')).toEqual([]);
    expect(film(60, 120).found('flash')).toEqual([]);
    const quick = silent();
    for (let i = 0; i < 6; i++) quick.run('add_clip', { assetId: 'broll', at: i / 6, from: i, to: i + 1 / 6, role: 'main' });
    expect(quick.found('flash')).toEqual([]);
    const small = film(60, 117);
    small.run('set_clip', { clipIds: [small.track('broll').clips[0]!.id], scale: 0.4 });
    expect(small.found('flash')).toEqual([]);
  });
});

describe('leftover pieces', () => {
  it('removes a single frame and lets the shot before it take over', () => {
    const film = Film.finished();
    const before = film.track('main').clips.length;
    const first = film.track('main').clips[0]!;
    film.run('split_clip', { at: (clipEnd(first) - 1) / 30, clipIds: [first.id] });
    expect(film.found('scrap')).toMatchObject([{ severity: 'problem' }]);
    expect(film.fix('scrap')).toEqual([]);
    expect(film.track('main').clips).toHaveLength(before);
    expect(film.found('gap')).toEqual([]);
  });

  it('ignores one that is hidden under other footage', () => {
    const film = Film.finished();
    const first = film.track('main').clips[0]!;
    const at = clipEnd(first) / 30;
    film.run('split_clip', { at: at - 1 / 30, clipIds: [first.id] });
    film.run('add_clip', { assetId: 'broll', at: at - 1, duration: 2, role: 'broll' });
    expect(film.found('scrap')).toEqual([]);
  });
});

describe('jumps on one camera', () => {
  /** A talk without the seconds 3 to 6, and another camera that ran beside it. */
  const cut = (together = true): Film => {
    const film = silent();
    if (together) film.project = { ...film.project, together: [{ id: 'evt', recordings: [{ assetId: 'talk', at: 0, pace: 1 }, { assetId: 'broll', at: 0, pace: 1, shows: [] }] }] };
    film.run('add_clip', { assetId: 'talk', at: 0, from: 1, to: 3, role: 'main' });
    film.run('add_clip', { assetId: 'talk', at: 2, from: 6, to: 9, role: 'main' });
    return film;
  };

  it('are hidden by another one that was there', () => {
    const film = cut();
    expect(film.found('camera-jumps')).toMatchObject([{ severity: 'tip', at: 2, detail: 'A part of the talk is missing here (3 seconds) and the same camera goes on, so people see the cut. Another camera hides it.' }]);
    expect(film.fix('camera-jumps')).toEqual([]);
    expect(film.track('main').clips.map((c) => c.assetId)).toEqual(['talk', 'broll']);
  });

  it('are only mentioned where they are seen, and where another camera ran', () => {
    expect(cut(false).found('camera-jumps')).toEqual([]);
    const film = cut();
    film.run('add_clip', { assetId: 'still', at: 1.5, duration: 1, role: 'broll' });
    expect(film.found('camera-jumps')).toEqual([]);
  });
});

describe('movement', () => {
  it('gets a still moving, and calls a long one a problem', () => {
    const film = silent();
    film.run('add_clip', { assetId: 'broll', at: 0, duration: 3 });
    const { clipId } = film.run('add_clip', { assetId: 'still', at: 3, duration: 4, role: 'main' });
    expect(film.found('static')).toMatchObject([{ severity: 'tip', at: 3 }]);
    film.run('trim_clip', { clipId: clipId as string, end: 9 });
    expect(film.found('static')).toMatchObject([{ severity: 'problem' }]);
    expect(film.fix('static')).toEqual([]);
  });

  it('counts text that appears as a change', () => {
    const film = silent();
    film.run('add_clip', { assetId: 'still', at: 0, duration: 6, role: 'main' });
    film.run('add_text', { text: 'And this?', at: 3, duration: 3 });
    expect(film.found('static')).toEqual([]);
  });

  it('may rest for a moment longer on the card at the end, which is there to be read', () => {
    const film = silent();
    film.run('add_clip', { assetId: 'broll', at: 0, duration: 3 });
    const { clipId: card } = film.run('add_solid', { color: '#1f3a34', at: 3, duration: 4.5 });
    expect(film.found('static')).toMatchObject([{ severity: 'tip', at: 3 }]);
    const { clipId: words } = film.run('add_text', { text: 'Free shipping until 31 January', at: 3, duration: 4.5 });
    expect(film.found('static')).toEqual([]);
    for (const clipId of [card, words]) film.run('trim_clip', { clipId: clipId as string, end: 9 });
    expect(film.found('static')).toMatchObject([{ severity: 'problem' }]);
  });

  it('breaks up a long talking shot between sentences', () => {
    const film = silent();
    film.run('add_clip', { assetId: 'talk', at: 0, from: 0.95, to: 18 });
    expect(film.found('static')).toMatchObject([{ severity: 'tip', fix: { label: 'Zoom in between sentences' } }]);
    expect(film.fix('static')).toEqual([]);
  });

  it('knows that somebody talks in front of a camera whose sound comes from a recorder', () => {
    const film = silent().asset('broll', { duration: 60 });
    const camera = film.run('add_clip', { assetId: 'broll', at: 0, duration: 17, role: 'main', part: 'picture' });
    const sound = film.run('add_clip', { assetId: 'talk', at: 0, from: 0.95, to: 17.95, role: 'voice', part: 'sound' });
    expect(film.found('static')).toEqual([]);
    film.run('link_clips', { action: 'link', clipIds: [camera.clipId as string, sound.clipId as string] });
    expect(film.found('static')).toMatchObject([{ severity: 'tip', fix: { label: 'Zoom in between sentences' } }]);
    expect(film.fix('static')).toEqual([]);
  });

  it('knows about cuts inside the footage, and says nothing when it does not know the footage', () => {
    const film = silent();
    film.asset('broll', { duration: 60 }).run('add_clip', { assetId: 'broll', at: 0, duration: 20 });
    expect(film.found('static')).toEqual([]);
    expect(film.asset('broll', { scenes: [] }).found('static')).toHaveLength(1);
    expect(film.asset('broll', { scenes: [5, 11, 16] }).found('static')).toEqual([]);
  });

  it('lets long landscape videos take their time', () => {
    const film = new Film('edit');
    film.run('set_sequence', { aspect: '16:9' });
    film.run('add_clip', { assetId: 'still', at: 0, duration: 12, role: 'main' });
    expect(film.found('static')).toEqual([]);
  });
});

describe('sharpness', () => {
  it('speaks of the small camera picture of a recording in its own words, and offers no fix that would break the layout', () => {
    const film = silent().asset('broll', { width: 1280, height: 720, inset: { x: 0.75, y: 0.7, width: 0.25, height: 0.3 } });
    film.run('add_clip', { assetId: 'broll', at: 0, duration: 2 });
    film.run('camera_and_screen', {});
    expect(film.found('soft')).toMatchObject([{ severity: 'tip', title: 'The camera picture is small' }]);
    expect(film.found('soft')[0]!.detail).toContain('only 320 pixels wide');
    expect(film.found('soft')[0]!.fix).toBeUndefined();
  });

  it('reports each soft file once, with the clip that is worst', () => {
    const film = silent().asset('broll', { width: 1280, height: 720 });
    film.run('add_clip', { assetId: 'broll', at: 0, duration: 2 });
    film.run('add_clip', { assetId: 'broll', at: 2, duration: 2 });
    expect(film.found('soft')).toMatchObject([{ severity: 'tip' }]);
    expect(film.found('soft')[0]!.detail).toContain('2.7 times');
    expect(film.found('soft')[0]!.fix).toBeUndefined();
    film.run('set_clip', { clipIds: [film.track('main').clips[1]!.id], scale: 1.3 });
    expect(film.found('soft')).toMatchObject([{ severity: 'problem' }]);
  });

  it('takes back a zoom that is the only reason', () => {
    const film = silent();
    const { clipId } = film.run('add_clip', { assetId: 'broll', at: 0, duration: 2 });
    film.run('set_clip', { clipIds: [clipId as string], scale: 2.4 });
    expect(film.found('soft')).toHaveLength(1);
    expect(film.fix('soft')).toEqual([]);
  });

  it('knows that drawings have no pixels', () => {
    const film = silent().asset('logo', { width: 40, height: 40, mime: 'image/svg+xml' });
    film.run('add_clip', { assetId: 'logo', at: 0, duration: 2, fit: 'cover' });
    expect(film.found('soft')).toEqual([]);
  });
});

describe('what is hidden', () => {
  it('may show again where a clip was made longer afterwards', () => {
    const film = silent();
    const { clipId } = film.run('add_clip', { assetId: 'broll', at: 1, duration: 3 }) as { clipId: string };
    const run = Array.from({ length: 360 }, (_, i) => ({ t: i / 30, x: i / 400, y: 0.5, width: 0.1, height: 0.1, turn: 0 }));
    film.run('hide_spot', { clipId, runs: [run] });
    expect(film.found('uncovered')).toEqual([]);
    film.run('trim_clip', { clipId, end: 6 });
    expect(film.found('uncovered')).toMatchObject([{ severity: 'problem', at: 4, clipIds: [clipId] }]);
    film.run('trim_clip', { clipId, end: 3.5 });
    expect(film.found('uncovered')).toEqual([]);
    // Light that no longer goes along looks odd, and gives nobody away.
    film.run('remove_effects', { clipIds: [clipId] });
    film.run('correct_spot', { clipId, runs: [run], exposure: 1 });
    film.run('trim_clip', { clipId, end: 6 });
    expect(film.found('uncovered')).toMatchObject([{ severity: 'tip', title: 'A correction stays behind' }]);
  });
});
