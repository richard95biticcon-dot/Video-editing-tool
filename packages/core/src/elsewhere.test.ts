import { beforeEach, describe, expect, it } from 'vitest';
import { Editor } from './commands/testing';
import { makeAsset } from './defaults';
import { saidOn } from './elsewhere';
import { undo } from './history';
import { findClip } from './timeline';
import type { Transcript } from './types';

/** A line every five seconds, and half a second for each word. */
const transcript = (assetId: string, lines: string[]): Transcript => ({ assetId, language: 'en', provider: 'x', words: lines.flatMap((line, n) => line.split(' ').map((text, i) => ({ text, start: n * 5 + i * 0.5, end: n * 5 + i * 0.5 + 0.45 }))) });
const transcripts = {
  recorder: transcript('recorder', ['We open at midnight.', 'My mother never liked the bakery at all.', 'Then people come in.', 'They say hello.']),
  // The same moment through the microphone of a camera, heard a little differently.
  camera: transcript('camera', ['We are open at midnight.', 'But my mother never liked a bakery at all.', 'Then people come in.', 'They say hello.']),
};
const MOTHER = { assetId: 'recorder', from: 4, to: 11 };

let e: Editor;
/** What is heard on a timeline, line by line. */
const lines = (id: string) => e.project.sequences[id]!.tracks.flatMap((t) => t.clips.map((c) => [c.assetId, c.sourceIn, Math.round(c.duration / 3) / 10]));
const timeline = (name: string, assetId: string, from: number, to: number): string => {
  const { sequenceId } = e.run<{ sequenceId: string }>('create_sequence', { name });
  e.run('add_clip', { assetId, at: 0, from, to });
  return sequenceId;
};

beforeEach(() => {
  e = new Editor({ transcripts });
  for (const id of ['recorder', 'camera']) e.project = { ...e.project, assets: { ...e.project.assets, [id]: makeAsset({ id, kind: 'video', name: `${id}.mov`, duration: 20, width: 1920, height: 1080, fps: 30, status: 'ready', hasAudio: true, hasTranscript: true }) } };
});

describe('a sentence that must not be said any more', () => {
  it('is found on every timeline, also where it comes from another recording', () => {
    const episode = timeline('Episode', 'recorder', 0, 20);
    const clip = timeline('Clip', 'recorder', 5, 10);
    const teaser = timeline('Teaser', 'camera', 0, 10);
    timeline('Other clip', 'recorder', 10, 20);
    expect(saidOn(e.project, [MOTHER], transcripts).map(({ seq, words }) => [seq.id, words])).toEqual([
      [episode, [MOTHER]], [clip, [MOTHER]], [teaser, [{ assetId: 'camera', from: 6, to: 13 }]],
    ]);
    // "They say hello." is too short to be known by its words alone.
    expect(saidOn(e.project, [{ assetId: 'recorder', from: 16, to: 18 }], transcripts).map(({ seq }) => seq.name)).toEqual(['Episode', 'Other clip']);
  });

  it('goes from all of them at once, and comes back with one step', () => {
    const episode = timeline('Episode', 'recorder', 0, 20);
    const teaser = timeline('Teaser', 'camera', 0, 10);
    const before = [lines(episode), lines(teaser)];
    const { words, timelines } = e.run<{ words: number; timelines: { name: string }[] }>('cut_words', { words: [MOTHER], everywhere: true });
    expect([e.project.activeSequenceId, words, timelines.map((t) => t.name)]).toEqual([teaser, 16, ['Teaser', 'Episode']]);
    expect(saidOn(e.project, [MOTHER], transcripts)).toEqual([]);
    const { project } = undo(e.project, e.history)!;
    e.project = project;
    expect([lines(episode), lines(teaser)]).toEqual(before);
  });

  it('stays in a video whose film or voice may not be changed, which is told, and nothing there moves away from it', () => {
    const teaser = timeline('Teaser', 'recorder', 0, 20);
    e.run('add_captions', {});
    e.run('add_text', { text: 'People', at: 11, duration: 2 });
    e.run('set_track', { trackId: e.track('main').id, locked: true });
    const episode = timeline('Episode', 'recorder', 0, 20);
    const before = e.project.sequences[teaser]!;
    expect(saidOn(e.project, [MOTHER], transcripts).map(({ seq, held }) => [seq.name, held])).toEqual([['Teaser', 'Main'], ['Episode', undefined]]);
    const { timelines } = e.run<{ timelines: { name: string }[] }>('cut_words', { words: [MOTHER], everywhere: true });
    expect([timelines.map((t) => t.name), e.lastNotes]).toEqual([['Episode'], ['Still said in "Teaser", on a track that is locked.']]);
    expect(e.project.sequences[teaser]).toEqual(before);
    expect(lines(episode)).toHaveLength(2);

    // The open one is refused as well, also when somebody only tidies up or marks a time.
    e.run('activate_sequence', { sequenceId: teaser });
    for (const [name, input] of [['cut_words', { words: [MOTHER] }], ['tighten_speech', {}], ['delete_ranges', { ranges: [{ start: 5, end: 9 }] }], ['keep_ranges', { ranges: [{ start: 5, end: 9 }] }]] as const) {
      expect(() => e.run(name, input), name).toThrow('Track "Main" is locked.');
    }
    expect(() => e.run('cut_words', { words: [MOTHER], everywhere: true })).toThrow('They are said on tracks that are locked.');
    expect(e.project.sequences[teaser]).toEqual(before);
  });

  it('says which video had nothing else in it', () => {
    timeline('Episode', 'recorder', 0, 20);
    const only = timeline('Only that', 'recorder', 5.6, 7);
    e.run('cut_words', { words: [MOTHER], everywhere: true });
    expect([lines(only), e.lastNotes]).toEqual([[], ['There is no film left in "Only that".']]);
  });

  it('is refused for a voice that is locked, and only told for a title that stays where it was', () => {
    timeline('Ad', 'recorder', 0, 20);
    const voice = e.run<{ clipId: string }>('detach_audio', { clipId: e.track('main').clips[0]!.id }).clipId;
    e.run('link_clips', { clipIds: [voice], action: 'unlink' });
    const { track } = findClip(e.seq, voice)!;
    e.run('set_track', { trackId: track.id, locked: true });
    expect(() => e.run('delete_ranges', { ranges: [{ start: 5, end: 9 }] })).toThrow(`Track "${track.name}" is locked.`);
    // Behind everything that is said nothing has to stay together.
    e.run('add_clip', { assetId: 'ast_tall', at: 20 });
    e.run('delete_ranges', { ranges: [{ start: 22, end: 23 }] });
    e.run('set_track', { trackId: track.id, locked: false });
    const title = e.run<{ clipId: string }>('add_text', { text: 'People', at: 11, duration: 2 }).clipId;
    e.run('set_track', { trackId: findClip(e.seq, title)!.track.id, locked: true });
    e.run('cut_words', { words: [MOTHER] });
    expect(e.lastNotes).toEqual([`"${findClip(e.seq, title)!.track.name}" is locked, so everything there stays as it was.`]);
    expect(e.clip(title).start).toBe(330);
  });

  it('goes only from the open one unless all are meant', () => {
    timeline('Episode', 'recorder', 0, 20);
    timeline('Clip', 'recorder', 5, 15);
    e.run('cut_words', { words: [MOTHER] });
    expect(saidOn(e.project, [MOTHER], transcripts).map(({ seq }) => seq.name)).toEqual(['Episode']);
    expect(() => e.run('cut_words', { words: [MOTHER] })).toThrow('not on the timeline');
    e.run('cut_words', { words: [MOTHER], everywhere: true });
    expect(() => e.run('cut_words', { words: [MOTHER], everywhere: true })).toThrow('not on any timeline');
  });
});
