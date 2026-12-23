import { describe, expect, it } from 'vitest';
import { EDITABLE_ASSET_FIELDS } from './api';
import { runCommand } from './commands';
import { Editor } from './commands/testing';
import { makeAsset, makeProject } from './defaults';
import { describeAsset } from './describe';
import { overFootage, stillsOf, takenAt } from './stills';

const picture = (id: string, createdAt: number, fields: Partial<ReturnType<typeof makeAsset>> = {}) => makeAsset({ id, kind: 'image', name: `${id}.png`, createdAt, ...fields });

describe('the list of stills', () => {
  it('holds only what was kept, the newest first', () => {
    const assets = { a: picture('a', 1, { still: {} }), b: picture('b', 3), c: picture('c', 2, { still: { sequenceId: 'seq', frame: 4 } }), d: picture('d', 9, { still: {}, kind: 'video' }) };
    expect(stillsOf({ assets }).map((a) => a.id)).toEqual(['c', 'a']);
  });
});

describe('where a still was taken', () => {
  const editor = new Editor();
  editor.run('add_clip', { assetId: 'ast_wide', at: 0, duration: 2 });
  const seq = editor.seq;

  it('is the frame of its sequence', () => {
    expect(takenAt(editor.project, { sequenceId: seq.id, frame: 40 })).toEqual({ seq, frame: 40 });
    expect(takenAt(editor.project, { sequenceId: seq.id, frame: 0 })).toEqual({ seq, frame: 0 });
  });
  it('is nowhere when the sequence is gone or ends before it, or for a picture from elsewhere', () => {
    expect(takenAt(editor.project, { sequenceId: 'seq_gone', frame: 4 })).toBeNull();
    expect(takenAt(editor.project, { sequenceId: seq.id, frame: 60 })).toBeNull();
    expect(takenAt(editor.project, {})).toBeNull();
  });
});

describe('what lies over the footage', () => {
  it('is everything that is written or drawn, and no shot or picture', () => {
    const editor = new Editor();
    editor.run('add_clip', { assetId: 'ast_wide', at: 0, duration: 4 });
    editor.run('add_clip', { assetId: 'ast_still', at: 1, duration: 1 });
    editor.run('add_text', { text: 'Half the price', at: 0, duration: 2 });
    editor.run('add_shape', { shape: 'rect', at: 0, duration: 2 });
    const over = overFootage(editor.project);
    const kinds = editor.seq.tracks.flatMap((t) => t.clips).map((c) => [c.kind, over.has(c.id)] as const);
    expect(Object.fromEntries(kinds)).toMatchObject({ video: false, image: false, text: true, shape: true });
  });
});

describe('keeping a picture as a still', () => {
  const project = makeProject('Test', 'edit', { assets: { ast_a: picture('ast_a', 1), ast_v: makeAsset({ id: 'ast_v', kind: 'video', name: 'take.mp4', duration: 5 }) } });
  const set = (from: typeof project, assetId: string, still: boolean) => runCommand(from, 'set_asset', { assetIds: [assetId], still }).project;

  it('works both ways and leaves the picture in the library', () => {
    const kept = set(project, 'ast_a', true);
    expect(kept.assets.ast_a!.still).toEqual({});
    expect(describeAsset(kept.assets.ast_a!)).toContain('reference still');
    const gone = set(kept, 'ast_a', false);
    expect(gone.assets.ast_a).toEqual(project.assets.ast_a);
  });
  it('does not forget where a frame was taken when it is kept a second time', () => {
    const still = { sequenceId: 'seq', frame: 12 };
    const from = { ...project, assets: { ...project.assets, ast_a: { ...project.assets.ast_a!, still } } };
    expect(set(from, 'ast_a', true).assets.ast_a!.still).toEqual(still);
  });
  it('says what to do with a video', () => {
    expect(() => set(project, 'ast_v', true)).toThrow('"take.mp4" is not a picture');
  });
  it('is said by the project, so news from the server about the file does not end it', () => {
    expect(EDITABLE_ASSET_FIELDS).toContain('still');
  });
});
