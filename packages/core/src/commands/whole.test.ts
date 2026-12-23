import { describe, expect, it } from 'vitest';
import { defaultTransform, makeAsset } from '../defaults';
import { shareInSight } from '../reframe';
import { cutOffShots } from './whole';
import { Editor } from './testing';

/** An upright film, a wide one, another stretch of the first and a square picture, in an upright video. */
function reel(): { e: Editor; ids: string[] } {
  const e = new Editor();
  const ids = [['ast_tall', 0, 2], ['ast_wide', 0, 2], ['ast_tall', 4, 6]].map(([assetId, from, to]) => e.run('add_clip', { assetId, from, to, mode: 'append' }).clipId);
  ids.push(e.run('add_clip', { assetId: 'ast_still', duration: 2, mode: 'append' }).clipId);
  return { e, ids };
}
const shown = (e: Editor) => e.track('main').clips.map((c) => (c.fit === 'contain' && c.backdrop.type === 'blur' ? 'whole' : c.fit === 'cover' && c.backdrop.type === 'none' ? 'cut' : 'neither'));

describe('films in a frame of another shape', () => {
  it('knows how much of them is in sight', () => {
    expect(shareInSight({ width: 1080, height: 1920 }, { width: 1920, height: 1080 })).toBeCloseTo(0.316, 3);
    expect(shareInSight({ width: 1920, height: 1080 }, { width: 1080, height: 1350 })).toBeCloseTo(0.45, 2);
    expect(shareInSight({ width: 1080, height: 1920 }, { width: 720, height: 1280 })).toBeCloseTo(1, 6);
  });

  it('finds the ones that are cut off hard, in every shape', () => {
    const { e, ids } = reel();
    expect(cutOffShots(e.project, e.seq).map((c) => c.id)).toEqual([ids[1], ids[3]]);
    e.run('duplicate_sequence', { aspect: '16:9' });
    expect(cutOffShots(e.project, e.seq).map((c) => c.assetId)).toEqual(['ast_tall', 'ast_tall', 'ast_still']);
  });

  it('shows those whole on a blurred copy of themselves, and leaves the others as they are', () => {
    const { e, ids } = reel();
    e.run('set_clip', { clipIds: [ids[2]], x: 0.1, y: -0.1, scale: 1.3 });
    e.run('duplicate_sequence', { aspect: '16:9' });
    const wide = e.track('main').clips[1]!;
    expect(e.run('show_whole', {})).toEqual({ clipIds: [0, 2, 3].map((i) => e.track('main').clips[i]!.id) });
    expect(shown(e)).toEqual(['whole', 'cut', 'whole', 'whole']);
    expect(e.track('main').clips[2]!.transform).toEqual(defaultTransform());
    expect(e.track('main').clips[1]).toEqual(wide);
    expect(() => e.run('show_whole', {})).toThrow('Every shot here shows most of its picture already.');
    e.run('show_whole', { whole: false });
    expect(shown(e)).toEqual(Array(4).fill('cut'));
  });

  it('keeps a slow zoom, and stops a move across the picture', () => {
    const { e, ids } = reel();
    const keys = (path: string, from: number, to: number) => e.run('set_keyframes', { clipId: ids[1], path, keys: [{ t: 0, v: from }, { t: 1.9, v: to }] });
    keys('transform.scale', 1.1, 1.3);
    keys('transform.x', -0.5, 0.5);
    e.run('show_whole', { clipIds: [ids[1]] });
    const { keyframes, transform } = e.clip(ids[1]!);
    expect(Object.keys(keyframes)).toEqual(['transform.scale']);
    expect(transform).toMatchObject({ x: 0, y: 0, scale: 1.1 });
  });

  it('puts no blurred copy behind somebody who was cut out: it would cover the picture below', () => {
    const { e, ids } = reel();
    const asset = makeAsset({ id: 'ast_cut', kind: 'image', name: 'cut out.png', width: 1080, height: 1920, hasAlpha: true });
    e.project = { ...e.project, assets: { ...e.project.assets, ast_cut: asset } };
    const { clipId } = e.run('add_clip', { assetId: 'ast_cut', at: 0, duration: 2, role: 'overlay' });
    e.run('set_sequence', { aspect: '16:9' });
    e.run('set_clip', { clipIds: [clipId], fit: 'cover', scale: 1, x: 0, y: 0 });
    e.run('show_whole', {});
    expect([e.clip(clipId), e.clip(ids[0]!)].map((c) => [c.fit, c.backdrop.type])).toEqual([['contain', 'none'], ['contain', 'blur']]);
    // Both go back together, so that they still lie on top of each other.
    e.run('show_whole', { whole: false });
    expect([e.clip(clipId), e.clip(ids[0]!)].map((c) => c.fit)).toEqual(['cover', 'cover']);
  });

  it('leaves alone what somebody laid out or locked, and says so when there is nothing to show', () => {
    const { e, ids } = reel();
    e.run('set_clip', { clipIds: [ids[1]], crop: { left: 0.3 } });
    expect(cutOffShots(e.project, e.seq).map((c) => c.id)).toEqual([ids[3]]);
    e.run('set_track', { trackId: e.track('main').id, locked: true });
    expect(() => e.run('show_whole', {})).toThrow('Every shot here');
    e.run('set_track', { trackId: e.track('main').id, locked: false });
    const title = e.run('add_text', { text: 'Lisbon', at: 0, duration: 2 }).clipId;
    expect(() => e.run('show_whole', { clipIds: [title] })).toThrow('Only a film or a picture');
  });

  it('goes on in a version that is made again from its original', () => {
    const { e, ids } = reel();
    const { id: first } = e.seq;
    e.run('duplicate_sequence', { aspect: '16:9' });
    const { id: wide } = e.seq;
    e.run('show_whole', { clipIds: [e.track('main').clips[0]!.id] });
    e.run('activate_sequence', { sequenceId: first });
    e.run('delete_clips', { clipIds: [ids[3]] });
    e.run('update_versions', { from: first, to: [wide], part: 'all', anyway: true });
    e.run('activate_sequence', { sequenceId: wide });
    // Both stretches of the film, and only that film.
    expect(shown(e)).toEqual(['whole', 'cut', 'whole']);
  });
});
