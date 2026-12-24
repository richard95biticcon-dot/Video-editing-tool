import { describe, expect, it } from 'vitest';
import { clipEnd } from '../timeline';
import { timelineWords } from '../transcripts';
import { soundLead } from '../voiceFirst';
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

  it('takes the sound of later shots along when a silent picture before them goes or gets shorter, even if only that track is to close', () => {
    const { e, pictures, sounds, spans, inStep } = shots();
    const title = e.run('add_text', { text: 'Later', at: 9, duration: 1 }).clipId;
    const still = e.run('add_clip', { assetId: 'ast_still', at: 4, duration: 2, role: 'main', mode: 'insert' }).clipId;
    expect([spans(pictures)[1], spans([title])[0]]).toEqual([[180, 300], [330, 360]]);
    e.run('trim_clip', { clipId: still, endBy: -1, ripple: 'track' });
    expect(spans(pictures)).toEqual([[0, 120], [150, 270], [270, 390]]);
    expect(spans(sounds)).toEqual(spans(pictures));
    e.run('delete_clips', { clipIds: [still], ripple: 'track' });
    expect(spans(pictures)).toEqual([[0, 120], [120, 240], [240, 360]]);
    expect(spans(sounds)).toEqual(spans(pictures));
    expect(inStep()).toBe(true);
    // Nothing else was to follow.
    expect(spans([title])[0]).toEqual([330, 360]);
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
      return soundLead(e.project, e.seq, clips[i - 1] ?? null, clips[i]!);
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

/** Two shots, and over the end of the second a card with words on it, as an ad ends. One line comes later than the card, one goes earlier. */
function card() {
  const e = new Editor();
  for (const [from, to] of [[0, 5], [10, 13]]) e.run('add_clip', { assetId: 'ast_wide', from, to });
  const ground = e.run('add_solid', { color: '#123456', at: 5, duration: 3, role: 'overlay', mode: 'place' }).clipId as string;
  const [whole, late, early] = ([[5, 3], [6, 2], [5, 1]] as const).map(([at, duration], i) => e.run('add_text', { text: `Line ${i}`, at, duration }).clipId as string);
  const music = e.run('add_clip', { assetId: 'ast_music', from: 0, to: 8, role: 'music', at: 0 }).clipId as string;
  const spans = (): Record<string, number[]> => Object.fromEntries(Object.entries({ ground, whole, late, early, music }).map(([name, id]) => [name, [e.clip(id!).start / 30, clipEnd(e.clip(id!)) / 30]]));
  return { e, ground, whole: whole!, late: late!, early: early!, spans };
}

describe('a card with words on it', () => {
  it('gets longer and shorter as one thing, and the music ends with it', () => {
    const { e, ground, spans } = card();
    e.run('trim_clip', { clipId: ground, endBy: 1 });
    expect(spans()).toEqual({ ground: [5, 9], whole: [5, 9], late: [6, 9], early: [5, 6], music: [0, 9] });
    e.run('trim_clip', { clipId: ground, lasts: 3.5 });
    expect(spans()).toEqual({ ground: [5, 8.5], whole: [5, 8.5], late: [6, 8.5], early: [5, 6], music: [0, 8.5] });
    expect(e.lastNotes).toEqual([]);
  });

  it('takes along at each end what begins or ends there', () => {
    const { e, ground, spans } = card();
    e.run('trim_clip', { clipId: ground, start: 4.5, end: 8.5 });
    expect(spans()).toEqual({ ground: [4.5, 8.5], whole: [4.5, 8.5], late: [6, 8.5], early: [4.5, 6], music: [0, 8.5] });
  });

  it('leaves the words alone when only the card is meant', () => {
    for (const only of [{ alone: true }, { with: [] }]) {
      const { e, ground, spans } = card();
      e.run('trim_clip', { clipId: ground, endBy: 1, ...only });
      expect(spans()).toMatchObject({ ground: [5, 9], whole: [5, 8], late: [6, 8] });
    }
  });

  it('is taken along by a line of it that is trimmed together with it', () => {
    const { e, ground, whole, late, early, spans } = card();
    e.run('trim_clip', { clipId: whole, endBy: 0.5, with: [ground, late, early] });
    expect(spans()).toEqual({ ground: [5, 8.5], whole: [5, 8.5], late: [6, 8.5], early: [5, 6], music: [0, 8.5] });
    e.run('trim_clip', { clipId: whole, endBy: -0.5 });
    expect(spans()).toMatchObject({ ground: [5, 8.5], whole: [5, 8], late: [6, 8.5] });
  });

  it('says which words cannot go that far, and refuses to swallow one', () => {
    const { e, ground, late, spans } = card();
    e.run('add_text', { text: 'Next', at: 8.2, duration: 1, trackId: e.seq.tracks.find((t) => t.clips.some((c) => c.id === late))!.id });
    e.run('trim_clip', { clipId: ground, endBy: 1 });
    expect(spans()).toMatchObject({ ground: [5, 9], whole: [5, 9], late: [6, 8.2] });
    expect(e.lastNotes.join()).toContain('"Line 1" could not go along that far');
    const other = card();
    expect(() => other.e.run('trim_clip', { clipId: other.ground, endBy: -2.5 })).toThrow(/nothing of "Line 1", which goes along/);
  });

  it('on the main track moves what comes behind it', () => {
    const e = new Editor();
    const ground = e.run('add_solid', { color: '#123456', at: 0, duration: 2 }).clipId as string;
    const line = e.run('add_text', { text: 'Before we begin', at: 0, duration: 2 }).clipId as string;
    const shot = e.run('add_clip', { assetId: 'ast_wide', from: 0, to: 4 }).clipId as string;
    const title = e.run('add_text', { text: 'On the shot', at: 3, duration: 1 }).clipId as string;
    e.run('trim_clip', { clipId: ground, endBy: 1, ripple: 'all' });
    expect([ground, line, shot, title].map((id) => [e.clip(id).start / 30, clipEnd(e.clip(id)) / 30])).toEqual([[0, 3], [0, 3], [3, 7], [4, 5]]);
  });
});

it('lets the music end with a title that is pulled to a time beyond the picture', () => {
  const { e, whole, spans } = card();
  e.run('extend_edit', { to: 9, clipIds: [whole] });
  expect(spans()).toMatchObject({ whole: [5, 9], music: [0, 9] });
});
