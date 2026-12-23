import { describe, expect, it } from 'vitest';
import { makeAsset } from '../defaults';
import { makeLayer } from '../evaluate';
import { undo } from '../history';
import { clipEnd, findClip } from '../timeline';
import { Editor } from './testing';

/** Seconds 20 to 30 of a film on the main track. Seconds 19.5 to 30.5 of it are cut out, in a file of their own. */
function scene(from = 19.5, to = 30.5) {
  const e = new Editor();
  const base = e.run('add_clip', { assetId: 'ast_wide', from: 20, to: 30 }).clipId;
  const cut = makeAsset({ id: 'ast_person', kind: 'video', name: 'person.webm', duration: to - from, width: 960, height: 540, fps: 30, hasAlpha: true, ai: { provider: 'x', model: 'y', capability: 'remove-video-background', params: { from, to }, sourceAssetIds: ['ast_wide'] } });
  e.project = { ...e.project, assets: { ...e.project.assets, [cut.id]: cut } };
  const place = (id: string) => e.seq.tracks.findIndex((t) => t.clips.some((c) => c.id === id));
  /** Both show the same moment of the film in every frame. */
  const inStep = (over: string, under: string) => {
    const [a, b] = [over, under].map((id) => findClip(e.seq, id)!);
    expect([a!.clip.start, a!.clip.duration]).toEqual([b!.clip.start, b!.clip.duration]);
    for (let frame = b!.clip.start; frame < clipEnd(b!.clip); frame += 7) expect(makeLayer(a!.clip, a!.track, frame, 30).sourceTime + from).toBeCloseTo(makeLayer(b!.clip, b!.track, frame, 30).sourceTime);
  };
  return { e, base, place, inStep };
}

describe('a line around what was cut out', () => {
  it('lies right over the clip, which keeps its picture, and goes along with it', () => {
    const { e, base, place, inStep } = scene();
    const title = e.run('add_text', { text: 'Lisbon', at: 0, duration: 3 }).clipId;
    e.run('set_speed', { clipId: base, speed: 2 });
    const line = e.run('line_around', { clipId: base, assetId: 'ast_person', width: 20 }).clipId;
    expect(e.clip(base).assetId).toBe('ast_wide');
    expect(e.clip(line)).toMatchObject({ assetId: 'ast_person', stroke: { color: '#ffffff', width: 20 }, audio: { muted: true } });
    expect(place(base)).toBeLessThan(place(line));
    expect(place(line)).toBeLessThan(place(title));
    inStep(line, base);
    e.run('move_clips', { clipIds: [base], by: 1 });
    inStep(line, base);
  });

  it('gives a clip its picture back that shows only the cut-out, in one step', () => {
    const { e, base, inStep } = scene();
    e.run('keep_take', { assetId: 'ast_person', clipIds: [base] });
    expect(e.clip(base)).toMatchObject({ assetId: 'ast_person', sourceIn: 0.5 });
    const before = e.project;
    const line = e.run('line_around', { clipId: base }).clipId;
    expect(e.clip(base)).toMatchObject({ assetId: 'ast_wide', sourceIn: 20 });
    inStep(line, base);
    expect(undo(e.project, e.history)!.project.sequences).toEqual(before.sequences);
  });

  it('works on a frozen frame, and under a shot that lies over it already', () => {
    const { e, base, place, inStep } = scene();
    const still = e.run('freeze_frame', { clipId: base, at: 2, seconds: 1.5 }).clipId;
    const over = e.run('add_clip', { assetId: 'ast_tall', at: 2.5, to: 0.5, role: 'broll' }).clipId;
    const line = e.run('line_around', { clipId: still, assetId: 'ast_person' }).clipId;
    inStep(line, still);
    expect([place(still) < place(line), place(line) < place(over)]).toEqual([true, true]);
  });

  it('takes what a service gave back a picture or two short', () => {
    const { e, base, inStep } = scene(20, 29.94);
    inStep(e.run('line_around', { clipId: base, assetId: 'ast_person' }).clipId, base);
  });

  it('says what is missing', () => {
    const { e, base } = scene(22, 25);
    expect(() => e.run('line_around', { clipId: base })).toThrow('Nothing was cut out of "wide.mp4" yet.');
    expect(() => e.run('line_around', { clipId: base, assetId: 'ast_person' })).toThrow('"person.webm" was not cut out of what "wide.mp4" shows.');
  });
});
