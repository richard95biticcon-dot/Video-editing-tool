import { beforeEach, describe, expect, it } from 'vitest';
import { Editor } from './commands/testing';
import { makeAsset } from './defaults';
import { saidOn } from './elsewhere';
import { undo } from './history';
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
