import { describe, expect, it } from 'vitest';
import { clipEnd } from '../timeline';
import { Editor } from './testing';

/** Three shots of four seconds from the middle of a long file, side by side, each with its sound on a track of its own. */
function shots() {
  const e = new Editor();
  const pictures = [10, 20, 30].map((from) => e.run('add_clip', { assetId: 'ast_wide', from, to: from + 4 }).clipId) as [string, string, string];
  const sounds = pictures.map((clipId) => e.run('detach_audio', { clipId, linked: true }).clipId) as [string, string, string];
  const spans = (ids: string[]): number[][] => ids.map((id) => [e.clip(id).start, clipEnd(e.clip(id))]);
  const inStep = (): boolean => pictures.every((id, i) => Math.abs(e.clip(id).sourceIn - e.clip(id).start / 30 - (e.clip(sounds[i]!).sourceIn - e.clip(sounds[i]!).start / 30)) < 1e-6);
  return { e, pictures, sounds, spans, inStep };
}

describe('trimming clips whose sound lies on a track of its own', () => {
  it('rolls the cut of the sound along with the cut of the picture', () => {
    const { e, pictures, sounds, spans, inStep } = shots();
    e.run('roll_edit', { clipId: pictures[1], by: 0.5 });
    expect(spans(pictures)).toEqual([[0, 135], [135, 240], [240, 360]]);
    expect(spans(sounds)).toEqual(spans(pictures));
    expect(inStep()).toBe(true);
  });

  it('leaves a sound that was cut somewhere else on purpose where it is', () => {
    const { e, pictures, sounds, spans } = shots();
    e.run('link_clips', { clipIds: [pictures[1], sounds[1]], action: 'unlink' });
    e.run('roll_edit', { clipId: sounds[1], by: 0.4 });
    e.run('link_clips', { clipIds: [pictures[1], sounds[1]], action: 'link' });
    e.run('roll_edit', { clipId: pictures[1], by: -0.5 });
    expect(spans(pictures)[1]).toEqual([105, 240]);
    expect(spans(sounds)[1]).toEqual([132, 240]);
  });

  it('stops where the shorter of the two runs out', () => {
    const { e, pictures, sounds, spans } = shots();
    e.run('roll_edit', { clipId: pictures[1], by: 60 });
    expect(spans(pictures)[1]).toEqual([239, 240]);
    expect(spans(sounds)[1]).toEqual([239, 240]);
    expect(e.lastNotes[0]).toMatch(/Stopped/);
  });

  it('slides picture and sound together between their neighbours', () => {
    const { e, pictures, sounds, spans, inStep } = shots();
    e.run('slide_clip', { clipId: pictures[1], by: -1 });
    expect(spans(pictures)).toEqual([[0, 90], [90, 210], [210, 360]]);
    expect(spans(sounds)).toEqual(spans(pictures));
    expect(inStep()).toBe(true);
  });

  it('slides no further than the sound has room', () => {
    const { e, pictures, sounds, spans } = shots();
    e.run('delete_clips', { clipIds: [pictures[2]] });
    e.run('add_clip', { assetId: 'ast_still', at: 8, duration: 4, mode: 'overwrite', trackId: e.track('main').id });
    // Half a second behind the sound there is another one, which must not be covered.
    const voice = e.run('add_clip', { assetId: 'ast_voice', at: 8.5, duration: 2, trackId: e.seq.tracks.find((t) => t.clips.some((c) => c.id === sounds[1]))!.id }).clipId;
    e.run('slide_clip', { clipId: pictures[1], by: 2 });
    expect(spans([pictures[1], sounds[1], voice])).toEqual([[135, 255], [135, 255], [255, 315]]);
  });
});
