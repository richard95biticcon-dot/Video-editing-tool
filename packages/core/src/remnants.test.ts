import { describe, expect, it } from 'vitest';
import { Editor } from './commands/testing';
import { say, shown, TALK, talk } from './commands/testingTalk';
import { undo } from './history';
import { outOfStep } from './inStep';
import { clipEnd } from './timeline';

type Shot = [assetId: string, start: number, end: number];
/** The talk in these shots, with every voice heard so many seconds before its picture. */
function shots(list: Shot[], seconds: number) {
  const made = talk();
  made.cut({ shots: list.map(([assetId, start, end]) => ({ assetId, start, end })) });
  if (seconds) made.e.run('voice_first', { seconds });
  return { ...made, out: (start: number, end: number) => made.e.run('delete_ranges', { ranges: [{ start, end }] }) };
}
const seen = (e: Editor): string[] => e.track('main').clips.map((c) => `${c.assetId} ${c.start}-${clipEnd(c)}`);
const TURNS: Shot[] = [['tom', 0, 4], ['ruth', 4, 9], ['all', 9, 13], ['tom', 13, 18]];

describe('what a cut leaves of a shot', () => {
  it('goes when the line it belonged to went, and the shot before stays until whoever speaks next is seen', () => {
    const { e, out, leads } = shots(TURNS, 0.2);
    const before = seen(e);
    expect(before).toEqual(['tom 0-138', 'ruth 138-270', 'all 270-405', 'tom 405-540']);
    // Of the shot with everybody, 0.3 seconds are left, in which Tom is heard already.
    out(9, 13.2);
    expect(seen(e)).toEqual(['tom 0-138', 'ruth 138-279', 'tom 279-414']);
    expect(leads()).toEqual([0, 18, 9]);
    expect(shown(e, 279)).toBe(13.517);
    const back = undo(e.project, e.history)!.project;
    expect(back.sequences[back.activeSequenceId]!.tracks.find((t) => t.role === 'main')!.clips.map((c) => c.start)).toEqual([0, 138, 270, 405]);
  });

  it('makes room for the next shot where the one before would be seen saying something else than what is heard', () => {
    const { e, out, leads } = shots(TURNS, 0.2);
    // Ruth goes on with "Very cold." in her recording.
    out(5.4, 13.2);
    expect(seen(e)).toEqual(['tom 0-138', 'ruth 138-162', 'tom 162-306']);
    expect([shown(e, 162), leads()]).toEqual([13.217, [0, 18, 0]]);
    const same = shots([['tom', 0, 4], ['ruth', 4, 13], ['tom', 13, 18]], 0.2);
    same.out(4, 13.2);
    expect(seen(same.e)).toEqual(['tom 0-120', 'tom 120-264']);
    expect(shown(same.e, 120)).toBe(13.217);
  });

  it('is no picture for a word that stays in front of the cut, before the same camera jumps on', () => {
    const { e } = shots(TURNS, 0.5);
    expect(seen(e).slice(0, 2)).toEqual(['tom 0-147', 'ruth 147-270']);
    e.run('cut_words', { words: [{ assetId: 'mic', from: 5, to: 6 }] });
    // "Cold." is heard while Tom listens. Ruth is there with the next thing she says.
    expect(seen(e).slice(0, 2)).toEqual(['tom 0-160', 'ruth 160-244']);
    expect(e.track('voice').clips.slice(0, 3).map((c) => c.start)).toEqual([0, 120, 160]);
    // She cannot come any sooner: her lips would say something else than "Cold."
    const at = shown(e, 160);
    e.run('voice_first', { seconds: 0.1 });
    expect([seen(e)[1], shown(e, 160)]).toEqual(['ruth 160-244', at]);
  });

  it('is not what a passage begins with that becomes its own video', () => {
    const { e } = shots(TURNS, 0.5);
    e.run('copy_passage', { ranges: [{ start: 13.2, end: 14.4 }] });
    expect([seen(e), shown(e, 0)]).toEqual([['tom 0-36'], 13.217]);
  });

  it('is no more of the same shot than both microphones have, where a pause is tightened while the next voice is heard already', () => {
    const { e, cut } = talk({ mic: TALK, other: TALK });
    e.project = { ...e.project, assets: { ...e.project.assets, other: { ...e.project.assets.mic!, id: 'other' } } };
    cut({ recordings: ['tom', 'ruth', 'all', 'mic', 'other'].map((assetId) => ({ assetId, at: 0 })), sounds: ['mic', 'other'], shots: [['tom', 0, 4], ['ruth', 4, 13], ['tom', 13, 18]].map(([assetId, start, end]) => ({ assetId, start, end })) });
    e.run('voice_first', { seconds: 0.2 });
    e.run('delete_ranges', { ranges: [{ start: 10.2, end: 12.9 }] });
    // Three frames of Ruth's voice were left behind that cut, and fifteen more in which only her picture went on.
    expect(seen(e)).toEqual(['tom 0-138', 'ruth 138-324', 'tom 324-459']);
    const sounds = e.seq.tracks.filter((t) => t.kind === 'audio' && t.clips.length).map((t) => t.clips.map((c) => [c.assetId, c.start, clipEnd(c), c.linkId]));
    const links = e.track('main').clips.map((c) => c.linkId);
    expect(sounds).toEqual(['mic', 'other'].map((id) => [[id, 0, 120, links[0]], [id, 120, 309, links[1]], [id, 309, 459, links[2]]]));
    expect(outOfStep(e.seq).size).toBe(0);
  });

  it('gives way to the next shot where the one before would show whoever is heard with a shut mouth', () => {
    const { e, cut } = talk({ mic: say([['Cold?', 0.5, 1, 'Ruth'], ['Yes.', 2, 2.5, 'Tom'], ['Why?', 5, 6, 'Ruth'], ['Winter.', 8.2, 9, 'Tom']]) });
    cut({ shots: [['all', 0, 4], ['ruth', 4, 8], ['tom', 8, 14]].map(([assetId, start, end]) => ({ assetId, start, end })) });
    e.run('voice_first', { seconds: 0.5 });
    e.run('delete_ranges', { ranges: [{ start: 4, end: 8 }] });
    // Both are quiet where the camera for both would go on, but Tom is heard already.
    expect([seen(e), shown(e, 120)]).toEqual([['all 0-120', 'tom 120-300'], 8.017]);
  });

  it('stays when somebody wanted it that short, and when no voice belongs to its picture', () => {
    const { e, out } = shots([['tom', 0, 4], ['ruth', 4, 9], ['all', 9, 9.4], ['tom', 9.4, 18]], 0);
    out(8, 9);
    expect(seen(e)).toEqual(['tom 0-120', 'ruth 120-240', 'all 240-252', 'tom 252-510']);

    const ad = new Editor();
    for (const from of [0, 5, 10, 15]) ad.run('add_clip', { assetId: 'ast_wide', from, to: from + 0.9, mode: 'append', part: 'picture' });
    ad.run('add_clip', { assetId: 'ast_voice', at: 0, from: 0, to: 3.6 });
    ad.run('delete_ranges', { ranges: [{ start: 1.2, end: 2.2 }] });
    expect(ad.layout('main')).toEqual([[0, 27], [27, 36], [36, 51], [51, 78]]);
  });
});
