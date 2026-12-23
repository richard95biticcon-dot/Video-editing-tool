import { describe, expect, it } from 'vitest';
import { startProject } from '../defaults';
import { undo } from '../history';
import type { Asset } from '../types';
import { Editor } from './testing';

/** What somebody has right after "Edit a video": the files of the test editor, and a timeline nobody has shaped yet. */
function fresh(shot: Partial<Asset> = {}): Editor {
  const e = new Editor();
  e.project = { ...startProject('edit'), assets: { ...e.project.assets, ast_wide: { ...e.project.assets.ast_wide!, ...shot } } };
  return e;
}
const frame = ({ seq: { width, height, fps } }: Editor) => [width, height, fps];

describe('the first shot of a new timeline', () => {
  it('gives it its shape and rate, in the same step as the shot', () => {
    const e = fresh({ width: 3840, height: 2160, fps: 25 });
    e.run('add_clip', { assetId: 'ast_wide', at: 0, from: 10, to: 14 });
    expect(frame(e)).toEqual([1920, 1080, 25]);
    expect(e.layout('main')).toEqual([[0, 100]]);
    expect(e.seq.asShot).toBeUndefined();
    const back = undo(e.project, e.history)!.project;
    expect(back.sequences[back.activeSequenceId]).toMatchObject({ width: 1080, height: 1920, fps: 30, asShot: true });
  });

  it('knows shapes without a name, and takes every other picture of fast footage', () => {
    const wide = fresh({ width: 1998, height: 836, fps: 59.94 });
    wide.run('add_clip', { assetId: 'ast_wide', at: 0, to: 4 });
    expect(frame(wide)).toEqual([2582, 1080, 29.97]);
    const old = fresh({ width: 640, height: 480, fps: 15 });
    old.run('add_clip', { assetId: 'ast_wide', at: 0, to: 4 });
    expect(frame(old)).toEqual([1440, 1080, 30]);
  });

  it('is only the first thing that is seen, and never a second one', () => {
    const e = fresh();
    e.run('add_clip', { assetId: 'ast_music', at: 0 });
    e.run('add_clip', { assetId: 'ast_wide', at: 0, to: 4 });
    expect(frame(e)).toEqual([1920, 1080, 30]);
    e.run('add_clip', { assetId: 'ast_tall', at: 4, to: 4 });
    expect(frame(e)).toEqual([1920, 1080, 30]);
    const titled = fresh();
    titled.run('add_text', { text: 'Hello', at: 0, duration: 2 });
    titled.run('add_clip', { assetId: 'ast_wide', at: 0, to: 4 });
    expect(frame(titled)).toEqual([1080, 1920, 30]);
  });

  it('is not the measure when most of the footage is like the timeline already', () => {
    // One wide shot of a drone at 23.976, and a minute of upright film from a phone.
    const e = fresh({ width: 3840, height: 2160, fps: 23.976, duration: 9 });
    e.project = { ...e.project, assets: { ...e.project.assets, ast_tall: { ...e.project.assets.ast_tall!, duration: 60, fps: 59.94 } } };
    e.run('add_clip', { assetId: 'ast_wide', at: 0, to: 4 });
    expect(frame(e)).toEqual([1080, 1920, 29.97]);
    expect(e.seq.asShot).toBeUndefined();
  });

  it('does not take a finished video or one to learn from for footage', () => {
    for (const role of ['export', 'reference'] as const) {
      const e = fresh({ duration: 9, fps: 25 });
      e.project = { ...e.project, assets: { ...e.project.assets, ast_tall: { ...e.project.assets.ast_tall!, duration: 60, role } } };
      e.run('add_clip', { assetId: 'ast_wide', at: 0, to: 4 });
      expect(frame(e)).toEqual([1920, 1080, 25]);
    }
  });

  it('counts for no more than the others when several come at once', () => {
    const e = fresh({ fps: 25 });
    const song = { ...e.project.assets.ast_music!, beats: Array.from({ length: 60 }, (_, i) => i / 2), bpm: 120 };
    const lay = (...ids: string[]) => {
      e.project = { ...startProject('edit'), assets: { ...e.project.assets, ast_music: song } };
      e.run('cut_to_music', { shots: ids.map((assetId) => ({ assetId })), songId: 'ast_music' });
      return frame(e);
    };
    expect(lay('ast_tall', 'ast_wide', 'ast_wide')).toEqual([1920, 1080, 25]);
    expect(lay('ast_wide', 'ast_tall', 'ast_tall')).toEqual([1080, 1920, 30]);
  });

  it('leaves a shape alone that somebody chose, and the one an assistant sees', () => {
    const chosen = fresh();
    chosen.run('set_sequence', { aspect: '9:16' });
    chosen.run('add_clip', { assetId: 'ast_wide', at: 0, to: 4 });
    expect(frame(chosen)).toEqual([1080, 1920, 30]);
    const asked = fresh();
    asked.run('add_clip', { assetId: 'ast_wide', at: 0, to: 4 }, { actor: 'ai' });
    expect(frame(asked)).toEqual([1080, 1920, 30]);
    expect(asked.lastNotes).toContainEqual(expect.stringContaining('The frame is 9:16 and this shot is 16:9'));
  });

  it('does not touch ads and clips, which are upright on purpose', () => {
    for (const kind of ['ad', 'clip'] as const) expect(Object.values(startProject(kind).sequences)[0]).not.toHaveProperty('asShot');
  });
});
