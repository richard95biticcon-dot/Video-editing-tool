import { describe, expect, it } from 'vitest';
import { undo } from '../history';
import { clipEnd, sourceTimeAt } from '../timeline';
import { entrances } from '../voiceFirst';
import { Editor } from './testing';
import { say, shown, talk } from './testingTalk';

describe('voice_first', () => {
  it('shows whoever begins to speak a moment after their first word, and leaves the sound alone', () => {
    const { e, cut, shots, sounds, leads } = talk();
    cut();
    expect(shots()).toEqual([['tom', 0], ['ruth', 120], ['all', 270], ['tom', 390]]);
    const pictures = [100, 150, 300, 420].map((frame) => shown(e, frame));
    expect(e.run('voice_first', { seconds: 0.2 })).toEqual({ cuts: 2 });
    // Ruth begins at 4.4, Tom at 13.3. At 9 seconds Ruth goes on, whom the camera with everybody shows as well.
    expect(shots()).toEqual([['tom', 0], ['ruth', 138], ['all', 270], ['tom', 405]]);
    expect(sounds()).toEqual([0, 120, 270, 390]);
    expect(leads()).toEqual([0, 18, 0, 15]);
    // Every picture still shows what was filmed at its moment.
    expect([100, 150, 300, 420].map((frame) => shown(e, frame))).toEqual(pictures);
    expect(clipEnd(e.track('main').clips.at(-1)!)).toBe(540);
    const back = undo(e.project, e.history)!.project;
    expect(back.sequences[back.activeSequenceId]!.tracks.find((t) => t.role === 'main')!.clips.map((c) => c.start)).toEqual([0, 120, 270, 390]);
  });

  it('comes to the same with every number, however often it is said, and back again', () => {
    const { e, cut, shots } = talk();
    cut();
    const before = shots();
    e.run('voice_first', { seconds: 0.5 });
    e.run('voice_first', { seconds: 0.1 });
    e.run('voice_first', { seconds: 0.1 });
    expect(shots().map(([, start]) => start)).toEqual([0, 135, 270, 402]);
    e.run('voice_first', { seconds: 0 });
    expect(shots()).toEqual(before);
    expect(() => e.run('voice_first', { seconds: 0 })).toThrow('Every picture comes with its sound already.');
  });

  it('shows whoever says only a word while they say it, and comes back from there too', () => {
    const { e, cut, shots, sounds } = talk({ mic: say([['Did', 3, 3.3, 'Tom'], ['it?', 3.3, 3.8, 'Tom'], ['Yes.', 4, 4.4, 'Ruth'], ['How', 4.7, 5, 'Tom'], ['much?', 5, 5.6, 'Tom'], ['Two.', 9, 9.6, 'Ruth']]) });
    cut({ shots: [['tom', 0, 4], ['ruth', 4, 4.6], ['tom', 4.6, 9], ['ruth', 9, 13]].map(([assetId, start, end]) => ({ assetId, start, end })) });
    const before = shots();
    expect(before).toEqual([['tom', 0], ['ruth', 120], ['tom', 138], ['ruth', 270]]);
    for (const seconds of [0.3, 0.5, 1]) {
      e.run('voice_first', { seconds });
      const [, yes] = e.track('main').clips;
      const answer = e.track('voice').clips[1]!;
      expect(yes!.start, `${seconds} s`).toBeLessThanOrEqual((answer.start + clipEnd(answer)) / 2);
      expect(clipEnd(yes!)).toBeGreaterThan(clipEnd(answer));
      e.run('voice_first', { seconds: 0 });
      expect([shots(), sounds()], `${seconds} s`).toEqual([before, [0, 120, 138, 270]]);
    }
  });

  it('is part of a new cut when it is asked for', () => {
    const { cut, shots, leads } = talk();
    cut({ voiceFirst: 0.2 });
    expect(shots()).toEqual([['tom', 0], ['ruth', 138], ['all', 270], ['tom', 405]]);
    expect(leads()).toEqual([0, 18, 0, 15]);
  });

  it('goes by the pauses of the sound while nobody has written down the words', () => {
    const { e, cut, shots } = talk({}, { silences: [[0, 0.4], [1.6, 4.4], [6.2, 9.4], [10, 13.3], [14.2, 60]] });
    cut();
    e.run('voice_first', { seconds: 0.2 });
    expect(shots()).toEqual([['tom', 0], ['ruth', 138], ['all', 288], ['tom', 405]]);
  });

  it('changes only the cuts it is told, and none on a locked track', () => {
    const { e, cut, shots } = talk();
    cut();
    e.run('voice_first', { seconds: 0.2, clipIds: [e.track('main').clips[3]!.id] });
    expect(shots().map(([, start]) => start)).toEqual([0, 120, 270, 405]);
    e.run('set_track', { trackId: e.track('main').id, locked: true });
    expect(() => e.run('voice_first', { seconds: 0.4 })).toThrow('Nobody else begins to speak at a cut here.');
  });

  it('leaves enough of every shot, and shows nothing that was not filmed', () => {
    const { e, cut, shots } = talk();
    // Ruth is shown for two seconds, and the end of that shot stays. The camera of Tom stops at 13.2.
    cut({ shots: [['all', 0, 4], ['ruth', 4, 6], ['tom', 6, 13], ['ruth', 13, 18]].map(([assetId, start, end]) => ({ assetId, start, end })) });
    e.project = { ...e.project, assets: { ...e.project.assets, tom: { ...e.project.assets.tom!, duration: 13.2 } } };
    e.run('voice_first', { seconds: 0.4 });
    expect(shots()).toEqual([['all', 0], ['ruth', 132], ['tom', 180], ['ruth', 396]]);
    expect(e.lastNotes).toEqual(['At 2 of 2 cuts the picture comes sooner than that: there is no more of the shot before, its lips would say what was cut out, or the new one would be over too fast.']);
    const once = shots();
    e.run('voice_first', { seconds: 0.4 });
    expect(shots()).toEqual(once);
  });

  it.each([
    ['by their words', {}, {}],
    ['by the pauses of the sound', { silences: [[0, 0.4], [1.6, 4.4], [6.2, 9.4], [10, 13.3], [14.2, 60]] }, { transcripts: {} }],
  ])('shows nobody who says what was cut out, known %s', (_, extra, { transcripts }: { transcripts?: Record<string, never> }) => {
    const { e, cut, shots, sounds } = talk(transcripts, extra);
    cut();
    // Ruth would go on with "And wet." while Tom is heard already.
    e.run('delete_ranges', { ranges: [{ start: 9, end: 13.2 }] });
    e.run('voice_first', { seconds: 0.5 });
    expect([shots(), sounds()]).toEqual([[['tom', 0], ['ruth', 147], ['tom', 282]], [0, 120, 270]]);
    expect(shown(e, 281)).toBeLessThan(9.4);
    expect(e.lastNotes[0]).toMatch(/^At 1 of 2 cuts the picture comes sooner than that: .*its lips would say what was cut out/);
  });

  it('takes the sound off shots that are heard themselves', () => {
    const e = new Editor({ transcripts: { a: say([['Hello', 10.2, 10.6], ['there.', 10.6, 11]]), b: say([['Hi.', 20.1, 20.5], ['You', 21, 21.2]]) } });
    e.project = { ...e.project, assets: { ...e.project.assets, a: { ...e.project.assets.ast_wide!, id: 'a' }, b: { ...e.project.assets.ast_wide!, id: 'b' } } };
    const [first, second] = [e.run('add_clip', { assetId: 'a', from: 10, to: 13 }).clipId, e.run('add_clip', { assetId: 'b', from: 20, to: 24 }).clipId];
    e.run('voice_first', { seconds: 0.2 });
    expect([clipEnd(e.clip(first)), e.clip(second).start]).toEqual([99, 99]);
    expect(e.track('voice').clips.map((c) => [c.start, clipEnd(c)])).toEqual([[0, 90], [90, 210]]);
    expect([first, second].map((id) => e.clip(id).audio.muted)).toEqual([true, true]);
    expect(e.lastNotes).toEqual(['The sound of both shots is on "Voice" now, where it stays as it is.']);
  });

  it.each(['track', 'all'] as const)('keeps every picture in step with its sound when a shot is taken out and closes up on %s', (ripple) => {
    const { e, cut, sounds, leads } = talk();
    cut();
    const title = e.run('add_text', { text: 'Why go', at: 14, duration: 2 }).clipId;
    e.run('voice_first', { seconds: 0.3 });
    const gone = e.track('main').clips[1]!;
    e.run('delete_clips', { clipIds: [gone.id], ripple });
    // Five seconds of sound are gone, and at the new cut both change together.
    expect(sounds()).toEqual([0, 120, 240]);
    expect(leads()).toEqual([0, 0, 18]);
    const parts = e.track('main').clips.map((shot) => [shot, e.track('voice').clips.find((c) => c.linkId === shot.linkId)!] as const);
    for (const [shot, sound] of parts) expect(sourceTimeAt(sound, shot.start - sound.start, e.seq.fps)).toBeCloseTo(sourceTimeAt(shot, 0, e.seq.fps), 6);
    // "track" is only about the shot and its sound.
    expect(e.clip(title).start).toBe(ripple === 'all' ? 270 : 420);
  });

  it('counts what a recorder took down as the sound of the shot', () => {
    const { e, cut } = talk();
    cut();
    const [first, second] = [e.track('main').clips, e.track('voice').clips].map((clips) => clips.slice(0, 2));
    e.run('set_audio', { clipIds: [second![0]!.id], volume: -6 });
    e.run('paste_attributes', { fromClipId: first![0]!.id, clipIds: [first![1]!.id], what: ['audio'] });
    expect([e.clip(second![1]!.id).audio, e.clip(first![1]!.id).audio]).toMatchObject([{ volume: -6, muted: false }, { volume: 0, muted: true }]);
  });

  it('leaves cuts alone where the same camera goes on, where nobody speaks soon, and where nobody is heard', () => {
    const e = new Editor({ transcripts: { a: say([['One', 1, 1.4], ['two', 20.1, 20.5]]), b: say([['Later', 13, 13.5]]) } });
    e.project = { ...e.project, assets: { ...e.project.assets, a: { ...e.project.assets.ast_wide!, id: 'a' }, b: { ...e.project.assets.ast_wide!, id: 'b' } } };
    e.run('add_clip', { assetId: 'a', from: 0, to: 3 });
    e.run('add_clip', { assetId: 'a', from: 20, to: 23 });
    e.run('add_clip', { assetId: 'b', from: 10, to: 15 });
    e.run('add_clip', { assetId: 'ast_still' });
    expect(entrances(e.project, e.seq, { a: say([['One', 1, 1.4], ['two', 20.1, 20.5]]), b: say([['Later', 13, 13.5]]) })).toEqual([]);
    expect(() => e.run('voice_first', {})).toThrow('Nobody else begins to speak at a cut here.');
  });
});
