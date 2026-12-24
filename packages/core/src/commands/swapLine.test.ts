import { beforeEach, describe, expect, it } from 'vitest';
import { makeAsset } from '../defaults';
import { undo } from '../history';
import { clipEnd } from '../timeline';
import type { Transcript, TranscriptWord } from '../types';
import { Editor } from './testing';

/** A word every 0.4 seconds from a second of the file on. */
const spoken = (assetId: string, from: number, text: string): Transcript => ({
  assetId, language: 'en', provider: 'x',
  words: text.split(' ').map((word, i): TranscriptWord => ({ text: word, start: from + i * 0.4, end: from + i * 0.4 + 0.35 })),
});
const film = (id: string, loudness: number) => makeAsset({ id, kind: 'video', name: `${id}.mov`, duration: 20, width: 1080, height: 1920, fps: 30, status: 'ready', hasAudio: true, hasTranscript: true, loudness });

let e: Editor;
const captions = () => e.track('captions').clips.map((c) => c.caption!.words.map((w) => w.text).join(' ')).join(' | ');
const main = () => e.track('main').clips;

beforeEach(() => {
  const transcripts = {
    hook: spoken('hook', 1, 'I drink four coffees a day.'),
    other: spoken('other', 6, 'Stop. My barista really hates this little can of mine.'),
    body: spoken('body', 0.5, 'This is cold brew.'),
  };
  e = new Editor({ transcripts });
  e.project = { ...e.project, assets: { ...e.project.assets, hook: film('hook', -20), other: film('other', -26), body: film('body', -20) } };
  e.run('add_clip', { assetId: 'hook', at: 0, from: 0.92, to: 3.5 });
  e.run('add_clip', { assetId: 'body', at: main()[0]!.duration / 30, from: 0.42, to: 2.2 });
  e.run('add_captions', { preset: 'clean', maxWords: 4 });
});

const swap = (clipIds = [main()[0]!.id]) => e.run<{ longerBy: number }>('swap_line', { clipIds, line: { assetId: 'other', from: 1, to: 9 } });

describe('another line in the place of one', () => {
  it('takes the time it needs, with its own captions, and what follows moves along', () => {
    const [, body] = main();
    const [length, start] = [body!.duration, body!.start];
    const { longerBy } = swap();
    const [hook, next] = main();
    // From a breath before its first word to one after its last, without the word before it.
    expect(hook).toMatchObject({ assetId: 'other', name: 'other.mov', start: 0 });
    expect(hook!.sourceIn).toBeCloseTo(6.35, 1);
    expect(hook!.duration).toBe(Math.round((9.95 + 0.14 - hook!.sourceIn) * 30));
    expect([next!.start, next!.duration]).toEqual([hook!.duration, length]);
    expect(longerBy).toBeCloseTo((next!.start - start) / 30, 2);
    expect(captions()).toBe('My barista really | hates this little | can of mine. | This is cold brew.');
    const last = e.track('captions').clips.at(-1)!;
    expect(last.start - next!.start).toBeLessThan(4);

    const before = undo(e.project, e.history)!.project.sequences[e.project.activeSequenceId]!.tracks.find((t) => t.role === 'main')!.clips;
    expect(before.map((c) => c.assetId)).toEqual(['hook', 'body']);
    expect(before[1]!.start).toBe(start);
  });

  it('is as loud as the one before and keeps its framing', () => {
    const { id } = main()[0]!;
    e.run('set_clip', { clipIds: [id], scale: 1.3 });
    e.run('set_audio', { clipIds: [id], volume: -2 });
    swap();
    expect(main()[0]).toMatchObject({ id, transform: { scale: 1.3 }, audio: { volume: 4 } });
  });

  it('comes in the place of all the pieces of a line, and of the sound that was taken off its picture', () => {
    e.run('detach_audio', { clipId: main()[0]!.id });
    e.run('split_clip', { clipIds: [main()[0]!.id], at: 1.2 });
    const [one, two] = main();
    swap([one!.id, two!.id]);
    const [hook, next] = main();
    const [sound] = e.seq.tracks.filter((t) => t.kind === 'audio').flatMap((t) => t.clips).filter((c) => c.assetId === 'other');
    expect(main().map((c) => c.assetId)).toEqual(['other', 'body']);
    expect([sound!.start, sound!.duration, sound!.sourceIn]).toEqual([hook!.start, hook!.duration, hook!.sourceIn]);
    expect(e.seq.tracks.filter((t) => t.kind === 'audio').flatMap((t) => t.clips).filter((c) => c.assetId === 'hook')).toEqual([]);
    expect(next!.start).toBe(clipEnd(hook!));
    expect(captions()).toBe('My barista really | hates this little | can of mine. | This is cold brew.');
  });

  it('says why it cannot be done', () => {
    e.run('add_clip', { assetId: 'ast_still', at: 1, to: 2, trackId: e.track('broll')?.id });
    const picture = e.seq.tracks.flatMap((t) => t.clips).find((c) => c.assetId === 'ast_still')!;
    expect(() => swap([picture.id])).toThrow('Nobody is heard');
    expect(() => e.run('swap_line', { clipIds: [main()[0]!.id], line: { assetId: 'other', from: 4, to: 40 } })).toThrow('There are no such words');
    e.project = { ...e.project, assets: { ...e.project.assets, other: { ...e.project.assets.other!, kind: 'audio' } } };
    expect(() => swap()).toThrow('only a sound');
  });
});
