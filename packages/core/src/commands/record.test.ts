import { describe, expect, it } from 'vitest';
import { makeAsset } from '../defaults';
import { undo } from '../history';
import { clipSize, croppedBox, layerBox } from '../layout';
import { STILL } from '../motion';
import type { Clip } from '../types';
import { Editor } from './testing';

/** A session with a screen of 20.4 seconds and a camera of 20 that began 0.4 seconds later. */
function session(aspect = '16:9', screen = { width: 1920, height: 1080 }) {
  const e = new Editor();
  e.run('set_sequence', { aspect });
  const add = (id: string, fields: Parameters<typeof makeAsset>[0]) => (e.project = { ...e.project, assets: { ...e.project.assets, [id]: makeAsset(fields) } });
  add('ast_screen', { id: 'ast_screen', kind: 'video', name: 'Screen', duration: 20.4, fps: 30, hasAudio: false, ...screen } as never);
  add('ast_camera', { id: 'ast_camera', kind: 'video', name: 'Camera', duration: 20, width: 1920, height: 1080, fps: 30, hasAudio: true } as never);
  const put = (input: object = {}) => e.run<{ screenClipId: string; cameraClipId: string; start: number; end: number }>('add_recording', { screenAssetId: 'ast_screen', cameraAssetId: 'ast_camera', delay: 0.4, ...input });
  /** Where a clip is seen: left, top, right, bottom as fractions of the frame. */
  const seen = (clip: Clip) => {
    const { width, height } = e.project.assets[clip.assetId!]!;
    const box = croppedBox(layerBox({ clip, motion: STILL }, clipSize(clip, { width, height }, e.seq), e.seq), clip.crop);
    return [(box.cx - box.width / 2) / e.seq.width, (box.cy - box.height / 2) / e.seq.height, (box.cx + box.width / 2) / e.seq.width, (box.cy + box.height / 2) / e.seq.height] as const;
  };
  return { e, put, seen };
}

describe('add_recording', () => {
  it('puts both in step: what began earlier skips what the other does not have', () => {
    const { e, put } = session();
    const { screenClipId, cameraClipId, end } = put();
    const [screen, camera] = [e.clip(screenClipId), e.clip(cameraClipId)];
    expect([screen.start, camera.start]).toEqual([0, 0]);
    expect([screen.sourceIn, camera.sourceIn]).toEqual([0.4, 0]);
    expect(screen.duration).toBe(camera.duration);
    expect(end).toBe(20);
    expect(e.track('main').clips).toEqual([screen]);
    expect(e.seq.tracks.findIndex((t) => t.clips.includes(camera))).toBeGreaterThan(e.seq.tracks.findIndex((t) => t.role === 'main'));
  });

  it('keeps them together afterwards, and undo takes both away', () => {
    const { e, put } = session();
    const { screenClipId, cameraClipId } = put();
    expect(undo(e.project, e.history)!.project.sequences[e.seq.id]!.tracks.flatMap((t) => t.clips)).toEqual([]);
    expect(e.clip(screenClipId).linkId).toBe(e.clip(cameraClipId).linkId);
    e.run('split_clip', { clipIds: [screenClipId], at: 5 });
    expect(e.seq.tracks.flatMap((t) => t.clips).map((c) => c.start).sort((a, b) => a - b)).toEqual([0, 0, 150, 150]);
  });

  it('goes after what is there, or in between', () => {
    const { e, put } = session();
    e.run('add_clip', { assetId: 'ast_wide', at: 0, duration: 6 });
    expect(put().start).toBe(6);
    expect(put({ at: 2 }).start).toBe(2);
    expect(e.layout('main').map(([a]) => a)).toEqual([0, 60, 660, 780]);
  });

  it('keeps the whole length of a file that went on for much longer', () => {
    const { e, put } = session();
    e.project = { ...e.project, assets: { ...e.project.assets, ast_screen: { ...e.project.assets.ast_screen!, duration: 8 } } };
    const { screenClipId, cameraClipId } = put({ delay: 0 });
    expect([e.clip(screenClipId).duration, e.clip(cameraClipId).duration]).toEqual([240, 600]);
  });

  it('puts the camera into the corner that was asked for, clear of the edges', () => {
    const { e, put, seen } = session();
    const [left, top, right, bottom] = seen(e.clip(put({ corner: 'top-left' }).cameraClipId));
    expect([left, top].every((v) => v > 0.01 && v < 0.05)).toBe(true);
    expect(right - left).toBeCloseTo(0.28, 2);
    expect(bottom).toBeLessThan(0.35);
  });

  it('fills an upright frame: a wide screen above, the camera below without a gap', () => {
    const { e, put, seen } = session('9:16');
    const { screenClipId, cameraClipId } = put();
    const [screen, camera] = [seen(e.clip(screenClipId)), seen(e.clip(cameraClipId))];
    [0, 0, 1, 0.3164].forEach((v, i) => expect(screen[i]).toBeCloseTo(v, 3));
    [0, 0.3164, 1, 1].forEach((v, i) => expect(camera[i]).toBeCloseTo(v, 3));
  });

  it('uses a corner when the screen itself is upright', () => {
    const { e, put, seen } = session('9:16', { width: 1080, height: 1920 });
    const [left, top, right, bottom] = seen(e.clip(put().cameraClipId));
    expect(right).toBeLessThan(1);
    expect(bottom).toBeLessThan(1);
    expect(left).toBeGreaterThan(0.5);
    expect(top).toBeGreaterThan(0.7);
  });

  it('says what is wrong with files that do not belong together', () => {
    const { put } = session();
    expect(() => put({ delay: 30 })).toThrow(/ended before the other recording began/);
    expect(() => put({ cameraAssetId: 'ast_still' })).toThrow(/not a video/);
  });
});

it('remembers which line a file is a take of, until it is told otherwise', () => {
  const { e } = session();
  const set = (input: object) => {
    e.run('set_asset', { assetIds: ['ast_camera'], ...input });
    return e.project.assets.ast_camera!;
  };
  expect(set({ filmedFor: 'hok_1' }).filmedFor).toBe('hok_1');
  expect(set({ name: 'Take one' }).filmedFor).toBe('hok_1');
  expect(set({ filmedFor: null })).not.toHaveProperty('filmedFor');
});
