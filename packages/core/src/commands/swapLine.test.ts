import { beforeEach, describe, expect, it } from 'vitest';
import { makeAsset } from '../defaults';
import { undo } from '../history';
import { clipEnd, sourceTimeAt } from '../timeline';
import type { Clip, Transcript, TranscriptWord } from '../types';
import { Editor } from './testing';
import { cut as cutTalk, film as filmed, moment, say, shown, talk } from './testingTalk';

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

  it('is seen as long after its first word as the one before, and no frame stays empty', () => {
    for (const { id } of main()) e.run('detach_audio', { clipId: id });
    e.run('roll_edit', { clipId: main()[1]!.id, by: 0.2, alone: true });
    const lead = () => main()[1]!.start - e.track('voice').clips[1]!.start;
    expect(lead()).toBe(6);
    const [hook] = main();
    swap([main()[1]!.id]);
    const [shot, next] = main();
    expect(lead()).toBe(6);
    expect(shot).toMatchObject({ start: 0, duration: hook!.duration, sourceIn: hook!.sourceIn });
    expect(next).toMatchObject({ assetId: 'other', start: clipEnd(shot!) });
    // What is seen was filmed when it is heard.
    const voice = e.track('voice').clips[1]!;
    expect(next!.sourceIn - voice.sourceIn).toBeCloseTo(0.2, 5);
    expect(clipEnd(next!)).toBe(clipEnd(voice));

    // The line before the cut: the picture of it still goes on for a moment when the next one is heard already.
    e.run('swap_line', { clipIds: [shot!.id], line: { assetId: 'hook', from: 0, to: 2 } });
    const [first, second] = main();
    expect([first!.assetId, lead(), second!.start]).toEqual(['hook', 6, clipEnd(first!)]);
    expect(clipEnd(first!) - clipEnd(e.track('voice').clips[0]!)).toBe(6);
    // Of one recording it does not, because nobody can say two things at once.
    swap([first!.id]);
    expect([main()[0]!.assetId, lead(), main()[1]!.start]).toEqual(['other', 0, clipEnd(main()[0]!)]);
  });

  it('leaves another picture that was put over a part of the line there', () => {
    const [{ id, duration }] = main() as [Clip];
    e.run('detach_audio', { clipId: id });
    e.run('add_clip', { assetId: 'ast_still', at: (duration - 24) / 30, duration: 0.8, role: 'main', mode: 'overwrite', part: 'picture' });
    expect(main().map((c) => [c.assetId, c.start])).toEqual([['hook', 0], ['ast_still', duration - 24], ['body', duration]]);
    swap([id]);
    const [shot, still, body] = main();
    const voice = e.track('voice').clips.find((c) => c.assetId === 'other')!;
    expect(main().map((c) => c.assetId)).toEqual(['other', 'ast_still', 'body']);
    expect([clipEnd(shot!), clipEnd(still!), body!.start]).toEqual([still!.start, clipEnd(voice), clipEnd(voice)]);
    expect(still!.duration / 24).toBeCloseTo(voice.duration / duration, 1);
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

describe('a line that a recorder took down beside the cameras', () => {
  let e: Editor;
  let shots: () => [string, number][];
  const sound = (): Clip[] => e.track('voice').clips;
  const swap = (clip: Clip, from: number, to: number) => e.run<{ clipId: string; longerBy: number; inTheMiddle?: string[] }>('swap_line', { clipIds: [clip.id], line: { assetId: 'mic', from, to } });
  /** Whether the picture shows the moment that is heard, all along a piece of the sound. */
  const inStep = (clip: Clip): boolean => [clip.start, clipEnd(clip) - 1].every((frame) => Math.abs(shown(e, frame) - sourceTimeAt(clip, frame - clip.start, e.seq.fps)) < 0.02);

  beforeEach(() => {
    const made = talk();
    [e, shots] = [made.e, made.shots];
    made.cut();
  });

  it('is seen on the camera that shows who says it', () => {
    const [first, second] = sound();
    // "Very cold." in the place of a question of Tom.
    swap(first!, 5, 6);
    expect(shots().slice(0, 2)).toEqual([['ruth', 0], ['ruth', clipEnd(sound()[0]!)]]);
    expect(sound()[0]).toMatchObject({ id: first!.id, assetId: 'mic', start: 0 });
    expect(sound()[0]!.sourceIn).toBeCloseTo(5.32, 1);
    expect(sound().slice(0, 2).map(inStep)).toEqual([true, true]);
    // And the question in the place of what Ruth says.
    swap(second!, 9, 11);
    expect(shots()[1]![0]).toBe('tom');
    expect(sound().map(inStep)).toEqual([true, true, true, true]);
    expect(e.track('main').clips.every((c, i, all) => c.start === (i ? clipEnd(all[i - 1]!) : 0))).toBe(true);
  });

  it('is not heard before its picture where the same camera was seen already', () => {
    e.run('voice_first', { seconds: 0.4 });
    const early = () => sound().map((c, i) => e.track('main').clips[i]!.start - c.start);
    expect(early()[1]).toBeGreaterThan(5);
    swap(sound()[0]!, 5, 6);
    expect(shots().slice(0, 2).map(([camera]) => camera)).toEqual(['ruth', 'ruth']);
    expect(early().slice(0, 2)).toEqual([0, 0]);
    expect(sound().map(inStep)).toEqual([true, true, true, true]);
    // Back with Tom in front of her she can be heard first again.
    swap(sound()[0]!, 0, 3);
    e.run('voice_first', { seconds: 0.4 });
    expect(early()[1]).toBeGreaterThan(5);
  });

  it('changes the camera where somebody else goes on', () => {
    const last = sound().at(-1)!;
    const { longerBy } = swap(last, 0, 8);
    expect(shots().slice(3).map(([camera]) => camera)).toEqual(['tom', 'ruth']);
    expect(sound().slice(3).map(inStep)).toEqual([true, true]);
    expect(longerBy).toBeCloseTo((clipEnd(sound().at(-1)!) - last.start - last.duration) / e.seq.fps, 2);
  });

  it('keeps everybody in a frame that is shared', () => {
    e.run('show_camera', { assetId: 'ruth', clipIds: [e.track('main').clips[0]!.id], beside: true });
    const seen = () => e.seq.tracks.filter((t) => t.kind === 'video').flatMap((t) => t.clips.filter((c) => c.start === 0));
    const before = seen().map((c) => [c.assetId, c.transform.x, c.transform.scale]);
    swap(sound()[0]!, 5, 6);
    expect(seen().map((c) => [c.assetId, c.transform.x, c.transform.scale])).toEqual(before);
    expect(new Set(seen().map((c) => `${c.sourceIn} ${c.duration}`)).size).toBe(1);
    expect(inStep(sound()[0]!)).toBe(true);
  });

  it('can come in the place of a line that was heard from the picture itself', () => {
    const { clipId } = e.run('add_clip', { assetId: 'tom', at: 18, from: 20, to: 24, role: 'main', mode: 'insert' });
    expect(e.clip(clipId!).audio.muted).toBe(false);
    swap(e.clip(clipId!), 5, 6);
    const line = sound().at(-1)!;
    expect(line).toMatchObject({ assetId: 'mic', start: 18 * 30, linkId: e.track('main').clips.at(-1)!.linkId });
    expect(shots().at(-1)).toEqual(['ruth', 18 * 30]);
    expect([inStep(line), e.track('main').clips.at(-1)!.audio.muted]).toEqual([true, true]);
  });

  it('leaves a title that is linked to the old line as it is', () => {
    const { clipId } = e.run('add_text', { text: 'Tom', at: 0.5, duration: 1 });
    e.run('link_clips', { clipIds: [clipId!, sound()[0]!.id], action: 'link' });
    swap(sound()[0]!, 5, 6);
    expect(e.clip(clipId!)).toMatchObject({ kind: 'text', text: { text: 'Tom' } });
    expect(e.clip(clipId!).assetId).toBeUndefined();
  });

  it('says so when no camera ran', () => {
    for (const id of ['tom', 'ruth', 'all']) e.project = { ...e.project, assets: { ...e.project.assets, [id]: { ...e.project.assets[id]!, duration: 8 } } };
    expect(() => swap(sound()[0]!, 9, 11)).toThrow('No camera ran while this was said');
  });

  it('is heard by the other microphone as well, as far as that ran', () => {
    const words = say([['Later.', 41, 42], ['Earlier.', 20, 21]]);
    const two = filmed({ anna: words });
    cutTalk(two);
    const sounds = (assetId: string) => two.seq.tracks.filter((t) => t.kind === 'audio').flatMap((t) => t.clips).filter((c) => c.assetId === assetId).sort((a, b) => a.start - b.start);
    const last = sounds('anna').at(-1)!;
    two.run('swap_line', { clipIds: [last.id], line: { assetId: 'anna', from: 0, to: 0 } });
    const [anna, ben] = [sounds('anna').at(-1)!, sounds('ben').at(-1)!];
    expect([ben.start, clipEnd(ben)]).toEqual([anna.start, clipEnd(anna)]);
    expect(moment(two, ben, ben.start)).toBeCloseTo(moment(two, anna, anna.start), 1);
    // Ben's microphone was switched on later than this.
    two.run('swap_line', { clipIds: [anna.id], line: { assetId: 'anna', from: 1, to: 1 } });
    expect(sounds('ben').some((c) => clipEnd(c) > anna.start)).toBe(false);
  });
});
