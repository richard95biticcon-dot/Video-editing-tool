import { describe, expect, it } from 'vitest';
import { makeAsset } from '../defaults';
import { describeLibrary } from '../describe';
import { makeLayer } from '../evaluate';
import { undo } from '../history';
import { clipSize, layerBox } from '../layout';
import { findClip } from '../timeline';
import type { Asset, LayerPlace } from '../types';
import { Editor } from './testing';

/** Pictures of a poster of 2000 x 1000 points, as they come out of taking it apart. */
function withLayers(layers: Record<string, Partial<LayerPlace> & { at?: [left: number, top: number, width: number, height: number] }>, design = { width: 2000, height: 1000 }): Editor {
  const editor = new Editor();
  const assets = { ...editor.project.assets };
  Object.entries(layers).forEach(([name, { at: [left, top, width, height] = [0, 0, design.width, design.height], ...layer }], i) => {
    assets[`ast_${name}`] = makeAsset({
      id: `ast_${name}`, kind: 'image', name: `${name}.png`, width, height, hasAlpha: true,
      layer: { fileId: 'ast_psd', order: i + 1, area: { x: left / design.width, y: top / design.height, width: width / design.width, height: height / design.height }, aspect: design.width / design.height, opacity: 1, blend: 'normal', ...layer },
    }) as Asset;
  });
  editor.project = { ...editor.project, assets };
  return editor;
}
const place = (editor: Editor, names: string[], input: object = {}) =>
  editor.run<{ clipIds: string[]; start: number; end: number; designs: { start: number }[] }>('place_layers', { assetIds: names.map((n) => `ast_${n}`), at: 0, ...input });
const videoTracks = (editor: Editor) => editor.seq.tracks.filter((t) => t.kind === 'video').map((t) => [t.name, t.clips.map((c) => c.name)]);

/** Where a clip is drawn, in points of the design. */
function drawn(editor: Editor, id: string, design = { width: 2000, height: 1000 }) {
  const { seq } = editor;
  const { clip, track } = findClip(seq, id)!;
  const layer = makeLayer(clip, track, clip.start, seq.fps);
  const asset = editor.project.assets[layer.clip.assetId!]!;
  const box = layerBox(layer, clipSize(layer.clip, asset, seq), seq);
  const k = Math.min(seq.width / design.width, seq.height / design.height);
  const [left, top] = [(seq.width - design.width * k) / 2, (seq.height - design.height * k) / 2];
  return [(box.cx - box.width / 2 - left) / k, (box.cy - box.height / 2 - top) / k, box.width / k, box.height / k].map((v) => Math.round(v * 100) / 100);
}

const POSTER = { Paper: {}, Shadow: { at: [400, 700, 500, 100], blend: 'multiply', opacity: 0.5 }, Bottle: { at: [450, 100, 300, 700] }, Old: { at: [0, 0, 50, 50], off: true }, Claim: { at: [1200, 200, 600, 150] } } as const satisfies Parameters<typeof withLayers>[0] | object;
const poster = () => withLayers(POSTER as unknown as Parameters<typeof withLayers>[0]);

describe('putting layers on the timeline', () => {
  it.each([['wide', 1920, 1080], ['tall', 1080, 1920], ['square', 1080, 1080]])('puts each picture where it lies in the design, in a %s video', (_, width, height) => {
    const editor = poster();
    editor.run('set_sequence', { width, height });
    const { clipIds } = place(editor, ['Paper', 'Shadow', 'Bottle', 'Claim']);
    expect(clipIds.map((id) => drawn(editor, id))).toEqual([[0, 0, 2000, 1000], [400, 700, 500, 100], [450, 100, 300, 700], [1200, 200, 600, 150]]);
  });

  it('keeps their order whatever order they are given in, each on a track with its name', () => {
    const editor = poster();
    const { clipIds, end } = place(editor, ['Claim', 'Bottle', 'Paper', 'Shadow'], { duration: 4 });
    expect(end).toBe(4);
    expect(videoTracks(editor).slice(0, 4)).toEqual([['Main', ['Paper']], ['Shadow', ['Shadow']], ['Bottle', ['Bottle']], ['Claim', ['Claim']]]);
    expect(clipIds.map((id) => editor.clip(id).name)).toEqual(['Paper', 'Shadow', 'Bottle', 'Claim']);
    expect(editor.clip(clipIds[1]!)).toMatchObject({ opacity: 0.5, blend: 'multiply', enabled: true });
    expect(new Set(clipIds.map((id) => editor.clip(id).linkId)).size).toBe(1);
    expect(editor.clip(clipIds[0]!).linkId).toBeTruthy();
    // Titles and captions stay in front.
    const rows = editor.seq.tracks.map((t) => t.role ?? t.name);
    expect(rows.indexOf('overlay')).toBeGreaterThan(rows.indexOf('Claim'));
  });

  it('goes back in one step', () => {
    const editor = poster();
    const before = editor.project;
    place(editor, ['Paper', 'Bottle', 'Claim']);
    const { project } = undo(editor.project, editor.history)!;
    expect(project.sequences).toEqual(before.sequences);
  });

  it('leaves out of sight what was switched off, unless only that was asked for', () => {
    const editor = poster();
    const both = place(editor, ['Bottle', 'Old']);
    expect(both.clipIds.map((id) => editor.clip(id).enabled)).toEqual([true, false]);
    const { clipIds } = place(editor, ['Old'], { at: 20 });
    expect(editor.clip(clipIds[0]!).enabled).toBe(true);
    expect(editor.clip(clipIds[0]!).linkId).toBeUndefined();
  });

  it('lies over footage and under titles that are there already', () => {
    const editor = poster();
    editor.run('add_clip', { assetId: 'ast_wide', at: 0, to: 10 });
    editor.run('add_text', { text: 'Hello', at: 1, duration: 3 });
    place(editor, ['Bottle', 'Claim'], { at: 2 });
    const rows = editor.seq.tracks.map((t) => t.name);
    expect(editor.track('main').clips).toHaveLength(1);
    expect(rows.indexOf('Bottle')).toBeGreaterThan(rows.indexOf('Main'));
    expect(rows.indexOf('Claim')).toBe(rows.indexOf('Bottle') + 1);
    expect(rows.indexOf('Overlay')).toBeGreaterThan(rows.indexOf('Claim'));
  });

  it('uses the same tracks again for the same layers later on', () => {
    const editor = poster();
    place(editor, ['Paper', 'Bottle', 'Claim']);
    const count = editor.seq.tracks.length;
    place(editor, ['Paper', 'Bottle', 'Claim'], { at: 5 });
    expect(editor.seq.tracks).toHaveLength(count);
    // At a time that is taken, the second design lies over the whole first one.
    place(editor, ['Paper', 'Bottle'], { at: 2 });
    expect(videoTracks(editor).filter(([, clips]) => clips!.length).map(([name]) => name)).toEqual(['Main', 'Bottle', 'Claim', 'Paper', 'Bottle 2']);
  });

  it('fills the frame when asked to', () => {
    const editor = poster();
    editor.run('set_sequence', { width: 1080, height: 1080 });
    const { clipIds } = place(editor, ['Paper'], { fit: 'cover' });
    expect(editor.clip(clipIds[0]!).transform.scale).toBeCloseTo(2);
    expect(editor.lastNotes).toEqual([]);
    editor.run('place_layers', { assetIds: ['ast_Paper'], at: 10 }, { actor: 'ai' });
    expect(editor.lastNotes).toEqual([expect.stringMatching(/another shape than the video/)]);
    editor.run('place_layers', { assetIds: ['ast_Bottle'], at: 20 }, { actor: 'ai' });
    expect(editor.lastNotes).toEqual([]);
  });

  it('shows artboards one after the other', () => {
    const editor = withLayers({ Logo: { board: 5 }, Story: { board: 9 }, Badge: { board: 5 } });
    const { designs, end } = place(editor, ['Logo', 'Story', 'Badge'], { at: 1, duration: 2 });
    expect(designs.map((d) => d.start)).toEqual([1, 3]);
    expect(end).toBe(5);
    expect(videoTracks(editor).slice(0, 2)).toEqual([['Main', ['Logo', 'Story']], ['Badge', ['Badge']]]);
    expect(editor.lastNotes).toContain('They come from 2 designs, which follow each other.');
  });

  it('shows nothing twice when a group and its layers are both there', () => {
    const editor = withLayers({ Paper: {}, Bottle: { groups: [3] }, Product: {} });
    const { clipIds } = place(editor, ['Paper', 'Bottle', 'Product']);
    expect(clipIds.map((id) => editor.clip(id).name)).toEqual(['Paper', 'Bottle']);
    expect(editor.lastNotes).toEqual([expect.stringMatching(/^Groups were left out/)]);
    expect(place(editor, ['Product'], { at: 10 }).clipIds).toHaveLength(1);
  });

  it('stays together on a main track without gaps, and off one that is locked', () => {
    const editor = poster();
    editor.run('add_clip', { assetId: 'ast_wide', at: 0, to: 3 });
    editor.run('keep_closed_up', { on: true });
    const { clipIds, start } = place(editor, ['Paper', 'Claim'], { at: 8 });
    expect(start).toBe(3);
    expect(clipIds.map((id) => editor.clip(id).start)).toEqual([90, 90]);

    const locked = poster();
    locked.run('set_track', { trackId: locked.track('main').id, locked: true });
    place(locked, ['Paper', 'Claim']);
    expect(videoTracks(locked).slice(0, 3)).toEqual([['Paper', ['Paper']], ['Claim', ['Claim']], ['Main', []]]);
  });

  it('says what to do with a picture that has no place in a design', () => {
    const editor = poster();
    expect(() => place(editor, ['still'])).toThrow('"still.png" was not taken out of a layered file');
    place(editor, ['still', 'Bottle']);
    expect(editor.lastNotes[0]).toMatch(/1 of them did not come out/);
  });

  it('is told to the AI, which would centre each picture otherwise', () => {
    const editor = withLayers({ Bottle: {} });
    expect(describeLibrary(editor.project, { query: 'bottle' })).toContain('transparent, layer of ast_psd');
  });
});
