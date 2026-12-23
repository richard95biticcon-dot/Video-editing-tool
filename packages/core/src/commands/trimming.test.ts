import { describe, expect, it } from 'vitest';
import { soundLead } from '../alternates';
import { clipEnd } from '../timeline';
import { timelineWords } from '../transcripts';
import { runCommand } from './index';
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

describe('a cut of the picture alone', () => {
  const words = Array.from({ length: 120 }, (_, i) => ({ text: `w${i}`, start: i * 0.5, end: i * 0.5 + 0.4 }));
  const transcripts = { ast_wide: { assetId: 'ast_wide', language: 'en', provider: 'test', words } };

  /** Three parts of a talk whose sound is still in the picture, with captions. */
  function talk(closed: boolean) {
    const e = new Editor({ transcripts });
    const ids = [10, 20, 30].map((from) => e.run('add_clip', { assetId: 'ast_wide', from, to: from + 4 }).clipId) as [string, string, string];
    if (closed) e.run('keep_closed_up', { on: true });
    e.run('add_captions', { maxWords: 3 });
    const said = () => timelineWords(e.project, e.seq, transcripts).map((w) => [w.text, Math.round(w.start * 30)]);
    const captions = () => e.layout('captions');
    const lead = (id: string) => {
      const { clips } = e.track('main');
      const i = clips.findIndex((c) => c.id === id);
      return soundLead(e.seq, e.project.assets, clips[i - 1] ?? null, clips[i]!);
    };
    return { e, ids, said, captions, lead };
  }

  for (const closed of [false, true]) {
    it(`moves no word and no caption${closed ? ' on a track kept closed' : ''}`, () => {
      const { e, ids, said, captions, lead } = talk(closed);
      const [heard, written] = [said(), captions()];
      e.run('roll_edit', { clipId: ids[1], by: 0.5, alone: true });
      expect(e.layout('main')).toEqual([[0, 135], [135, 240], [240, 360]]);
      expect(e.lastNotes).toEqual(['The sound of both shots is on "Voice" now, where it stays as it is.']);
      expect([said(), captions(), lead(ids[1])]).toEqual([heard, written, 15]);
      // The other way round, past the place where both were cut.
      e.run('roll_edit', { clipId: ids[1], by: -0.9, alone: true });
      expect(e.layout('main')).toEqual([[0, 108], [108, 240], [240, 360]]);
      expect([said(), captions(), lead(ids[1]), e.lastNotes]).toEqual([heard, written, -12, []]);
      // The third shot still holds its own sound.
      e.run('roll_edit', { clipId: ids[2], by: 0.2, alone: true });
      expect(e.lastNotes).toEqual([`The sound of "wide.mp4" is on "Voice" now, where it stays as it is.`]);
      expect([said(), captions(), e.layout('voice')]).toEqual([heard, written, [[0, 120], [120, 240], [240, 360]]]);
      expect([ids[1], ids[2]].map(lead)).toEqual([-12, 6]);
    });
  }

  it('is a cut of the sound alone on the track of the sound', () => {
    const { e, pictures, sounds, spans } = shots();
    e.run('roll_edit', { clipId: sounds[1], by: -0.4, alone: true });
    expect(spans(pictures)).toEqual([[0, 120], [120, 240], [240, 360]]);
    expect(spans(sounds)).toEqual([[0, 108], [108, 240], [240, 360]]);
  });

  it('trims one of the two at an open end', () => {
    const { e, pictures, sounds, spans } = shots();
    e.run('trim_clip', { clipId: sounds[2], endBy: 1.5, alone: true });
    e.run('trim_clip', { clipId: pictures[0], endBy: -1, ripple: 'all', alone: true });
    expect(spans(pictures)).toEqual([[0, 90], [120, 240], [240, 360]]);
    expect(spans(sounds)).toEqual([[0, 120], [120, 240], [240, 405]]);
  });

  it('moves no single end where the hole would close at once, except the last one', () => {
    const { e, pictures, sounds, spans } = shots();
    e.run('keep_closed_up', { on: true });
    expect(() => e.run('trim_clip', { clipId: pictures[0], endBy: -1, alone: true })).toThrow(/kept without gaps/);
    e.run('trim_clip', { clipId: pictures[2], endBy: -1, alone: true });
    expect([spans(pictures), spans(sounds)]).toEqual([[[0, 120], [120, 240], [240, 330]], [[0, 120], [120, 240], [240, 360]]]);
  });

  it('first takes the sound off a shot that is heard itself, and says so on the side', () => {
    const e = new Editor();
    const { clipId } = e.run('add_clip', { assetId: 'ast_wide', from: 10, to: 14 });
    const { project, aside } = runCommand(e.project, 'trim_clip', { clipId, startBy: 1, alone: true });
    const { tracks } = project.sequences[project.activeSequenceId]!;
    expect(['main', 'voice'].map((role) => tracks.find((t) => t.role === role)!.clips.map((c) => [c.start, clipEnd(c), c.audio.muted]))).toEqual([[[30, 120, true]], [[0, 120, false]]]);
    expect(aside).toEqual(['The sound of "wide.mp4" is on "Voice" now, where it stays as it is.']);
  });

  it('splits and removes one of the two', () => {
    const { e, pictures, sounds, spans } = shots();
    // A picture always takes its sound along, or nobody could tell afterwards which half belongs to which.
    e.run('split_clip', { at: 2, clipIds: [pictures[0]], alone: true });
    expect([e.layout('main'), e.layout('voice')].map((l) => l.slice(0, 2))).toEqual([[[0, 60], [60, 120]], [[0, 60], [60, 120]]]);
    e.run('delete_clips', { clipIds: [sounds[1]], alone: true });
    e.run('delete_clips', { clipIds: [pictures[2]], alone: true });
    expect([spans([pictures[1]]), spans([sounds[2]])]).toEqual([[[120, 240]], [[240, 360]]]);
    expect([e.clip(sounds[1]), e.clip(pictures[2])]).toEqual([undefined, undefined]);
  });
});
