import { describe, expect, it } from 'vitest';
import { makeAsset } from '../defaults';
import { clipAtFrame } from '../evaluate';
import { withPatches } from '../patch';
import type { FaceBox, TranscriptWord } from '../types';
import { runCommand } from './index';
import { Editor } from './testing';

const EVERY = 0.2;
const WIDE: FaceBox[] = [{ x: 0.29, y: 0.45, w: 0.09, h: 0.16 }, { x: 0.69, y: 0.45, w: 0.09, h: 0.16 }];
const [HIM, HER]: FaceBox[] = [{ x: 0.59, y: 0.45, w: 0.16, h: 0.29 }, { x: 0.43, y: 0.45, w: 0.16, h: 0.29 }];
/** Two people at a table, filmed from afar and each from near. No mouth is seen to move, so only the voices say who is who. */
const SHOTS: { to: number; faces: FaceBox[]; voices: [name: string, until: number][] }[] = [
  { to: 20, faces: WIDE, voices: [['Speaker 1', 10], ['Speaker 2', 20]] },
  { to: 30, faces: [HIM!], voices: [['Speaker 2', 30]] },
  { to: 40, faces: [HER!], voices: [['Speaker 1', 40]] },
  { to: 60, faces: WIDE, voices: [['Speaker 2', 50], ['Speaker 1', 60]] },
];
const at = <T>(second: number, of: (shot: (typeof SHOTS)[number]) => T): T => of(SHOTS.find((s) => second < s.to)!);
const WORDS: TranscriptWord[] = Array.from({ length: 120 }, (_, i) => ({ text: `word${i}`, start: i / 2, end: i / 2 + 0.4, speaker: at(i / 2, (s) => s.voices.find(([, until]) => i / 2 < until)![0]) }));

function session(words = WORDS): Editor {
  const e = new Editor({ transcripts: { ast_talk: { assetId: 'ast_talk', language: 'en', provider: 'test', words } } });
  const faces = { interval: EVERY, samples: Array.from({ length: 300 }, (_, i) => at(i * EVERY, (s) => s.faces)) };
  e.project = { ...e.project, assets: { ...e.project.assets, ast_talk: makeAsset({ id: 'ast_talk', kind: 'video', name: 'Talk', duration: 60, fps: 30, hasAudio: true, width: 1920, height: 1080, faces, scenes: SHOTS.slice(0, -1).map((s) => s.to) }) } };
  return e;
}

const add = (e: Editor, from: number, to: number): string => e.run('add_clip', { assetId: 'ast_talk', from, to, at: 0, fit: 'cover' }).clipId;
/** Which side of the recording fills the frame at a second of the timeline. */
const side = (e: Editor, second: number, id = e.project.activeSequenceId): string => {
  const clip = e.project.sequences[id]!.tracks.find((t) => t.role === 'main')!.clips.find((c) => second * 30 >= c.start && second * 30 < c.start + c.duration)!;
  const { x } = clipAtFrame(clip, second * 30 - clip.start).transform;
  return x > 0.05 ? 'left' : x < -0.05 ? 'right' : 'middle';
};
interface Said { framedAgain: { name: string }[]; leftAsTheyAre?: { name: string }[]; angles: { faces: { name: string; by?: string }[] }[] }
const say = (e: Editor, speaker: string | null, place: { at: number; x: number; y: number; all?: boolean } = { at: 5, x: 0.3, y: 0.45 }): Said => e.run<Said>('set_face', { assetId: 'ast_talk', speaker, ...place });

describe('following whoever speaks', () => {
  it('goes by where people sit when no mouth is seen to move', () => {
    const e = session();
    add(e, 0, 20);
    e.run('auto_reframe', {});
    expect([side(e, 3), side(e, 15)]).toEqual(['left', 'right']);
  });

  it('works when only one of them is heard', () => {
    const e = session();
    add(e, 11, 19);
    e.run('auto_reframe', {});
    expect(side(e, 3)).toBe('right');
  });
});

describe('saying whose face it is', () => {
  it('frames every timeline again that follows them, in one step', () => {
    const e = session();
    add(e, 0, 20);
    e.run('auto_reframe', {});
    const first = e.project.activeSequenceId;
    e.run('create_sequence', { name: 'Second', aspect: '9:16' });
    add(e, 42, 58);
    e.run('auto_reframe', { both: false });
    expect([side(e, 3), side(e, 12)]).toEqual(['right', 'left']);
    const before = e.project;
    const said = say(e, 'Speaker 2');
    expect(said.framedAgain).toHaveLength(2);
    expect(said.angles.map((a) => a.faces.map((f) => `${f.name} ${f.by}`))).toEqual([['Speaker 2 told', 'Speaker 1 told'], ['Speaker 2 heard'], ['Speaker 1 heard']]);
    expect([side(e, 3), side(e, 12), side(e, 3, first), side(e, 15, first)]).toEqual(['left', 'right', 'right', 'left']);
    // The voice has become a person, and one step takes all of it back.
    expect(e.project.knownFaces!.ast_talk).toEqual([{ person: Object.values(e.project.people!)[0]!.id, t: 5, x: 0.3, y: 0.45 }]);
    const { project, inverse } = runCommand(before, 'set_face', { assetId: 'ast_talk', speaker: 'Speaker 2', at: 5, x: 0.3, y: 0.45 }, { transcripts: e.options.transcripts! });
    expect(withPatches(project, inverse)).toEqual(before);
  });

  it('leaves what somebody framed by hand, also beside a clip that is followed', () => {
    const e = session();
    add(e, 0, 20);
    e.run('auto_reframe', {});
    const { newClipIds: [rest] } = e.run<{ newClipIds: string[] }>('split_clip', { at: 12 });
    e.run('set_clip', { clipIds: [rest!], x: 0.4 });
    const { framedAgain, leftAsTheyAre } = say(e, 'Speaker 2');
    const here = [{ sequenceId: e.seq.id, name: e.seq.name }];
    expect([framedAgain, leftAsTheyAre]).toEqual([here, here]);
    expect(side(e, 3)).toBe('right');
    expect(clipAtFrame(e.clip(rest!), 30).transform.x).toBe(0.4);
    // Unless somebody wants that one as well.
    expect(say(e, 'Speaker 2', { at: 5, x: 0.3, y: 0.45, all: true })).toMatchObject({ framedAgain: here });
    expect(side(e, 15)).toBe('left');
    // Nothing else is shown now, and nobody framed anything by hand.
    expect(say(e, 'Speaker 2')).toEqual({ angles: expect.anything(), framedAgain: [] });
    // All of the picture, without following anybody, is nothing to change.
    const other = session();
    other.run('add_clip', { assetId: 'ast_talk', from: 0, to: 20, at: 0, fit: 'contain' });
    const kept = other.seq;
    expect(say(other, 'Speaker 2')).toMatchObject({ framedAgain: [] });
    expect(other.seq).toEqual(kept);
  });

  it('counts the last word about a face, and can be taken back', () => {
    const e = session();
    const names = ({ angles }: Said) => angles[0]!.faces.map((f) => f.name);
    expect(names(say(e, 'Speaker 2'))).toEqual(['Speaker 2', 'Speaker 1']);
    // Of the other face in a later shot like this one: she cannot be in the picture twice.
    expect(names(say(e, 'Speaker 2', { at: 50, x: 0.7, y: 0.45 }))).toEqual(['Speaker 1', 'Speaker 2']);
    expect(e.project.knownFaces!.ast_talk).toHaveLength(1);
    expect(names(say(e, null))).toEqual(['somebody who never speaks', 'Speaker 2']);
    expect(e.project.knownFaces!.ast_talk).toHaveLength(2);
    say(e, '', { at: 50, x: 0.7, y: 0.45 });
    expect(names(say(e, ''))).toEqual(['Speaker 1', 'Speaker 2']);
    expect(() => say(e, '')).toThrow('Nobody has said whose face this is');
    // The other one is only known because of what was said about her.
    say(e, 'Speaker 1');
    expect(names(say(e, '', { at: 5, x: 0.7, y: 0.45 }))).toEqual(['Speaker 1', 'Speaker 2']);
    expect(e.project.knownFaces!.ast_talk).toEqual([]);
    expect(() => say(e, 'Speaker 2', { at: 25, x: 0.1, y: 0.1 })).toThrow('No face is known at that place of "Talk"');
    expect(() => say(e, 'Speaker 9')).toThrow('Nobody called "Speaker 9" is heard');
  });

  it('stays with a person who gets a name or turns out to be another one', () => {
    const e = session();
    const known = () => e.project.knownFaces?.ast_talk?.map((f) => f.person && e.project.people![f.person]!.name);
    say(e, 'Speaker 1', { at: 35, x: 0.43, y: 0.45 });
    say(e, 'Speaker 2', { at: 25, x: 0.59, y: 0.45 });
    e.run('name_speaker', { speaker: 'Speaker 1', name: 'Maya' });
    e.run('name_speaker', { speaker: 'Speaker 2', name: 'Tom' });
    expect(known()).toEqual(['Maya', 'Tom']);
    e.run('name_speaker', { speaker: 'Tom', name: 'Ana', assetId: 'ast_talk' });
    expect(known()).toEqual(['Maya', 'Ana']);
    e.run('name_speaker', { speaker: 'Ana', name: 'Maya' });
    expect(known()).toEqual(['Maya', 'Maya']);
    // Nobody is left who could have that face.
    e.run('set_speaker', { words: [{ assetId: 'ast_talk' }], name: 'Somebody' });
    expect(known()).toEqual([]);
  });
});

describe('two people above each other', () => {
  it('are known to be framed by the app, not by hand', () => {
    const e = session();
    add(e, 0, 40);
    e.run('auto_reframe', { both: 'always' });
    const before = e.track('main').clips;
    expect(before.map((c) => [c.start, c.fit])).toEqual([[0, 'contain'], [600, 'cover']]);
    const said = say(e, 'Speaker 1', { at: 25, x: 0.59, y: 0.45 });
    expect(said.leftAsTheyAre).toBeUndefined();
    expect(e.track('main').clips.map((c) => [c.fit, c.crop])).toEqual(before.map((c) => [c.fit, c.crop]));
  });
});

describe('name labels', () => {
  it('come while the person they name is in the picture, and go with them', () => {
    const e = session();
    e.run('name_speaker', { speaker: 'Speaker 1', name: 'Maya' });
    e.run('name_speaker', { speaker: 'Speaker 2', name: 'Tom' });
    // The frame shows his side of the table while she talks, and hers from second 12 on. Then come her own pictures.
    e.run('set_clip', { clipIds: [add(e, 0, 20)], x: -0.6 });
    e.run('set_clip', { clipIds: e.run<{ newClipIds: string[] }>('split_clip', { at: 12 }).newClipIds, x: 0.6 });
    const { clipId } = e.run('add_clip', { assetId: 'ast_talk', from: 30, to: 40, mode: 'append', fit: 'cover' });
    e.run('auto_reframe', { clipIds: [clipId] });
    const { labels } = e.run<{ labels: { clipId: string; speaker: string }[] }>('add_name_labels', {});
    const times = Object.fromEntries(labels.map((l) => [l.speaker, [e.clip(l.clipId).start / 30, e.clip(l.clipId).duration / 30].map((s) => Math.round(s * 10) / 10)]));
    expect(times).toEqual({ Maya: [20.4, 4], Tom: [10.4, 1.5] });
  });

  /** She asks him something for four seconds while only he is filmed, from second 6 of the timeline on. */
  function asked(): Editor {
    const e = session();
    e.run('set_speaker', { words: [{ assetId: 'ast_talk', from: 52, to: 59 }], name: 'Maya' });
    e.run('name_speaker', { speaker: 'Speaker 1', name: 'Maya' });
    e.run('name_speaker', { speaker: 'Speaker 2', name: 'Tom' });
    add(e, 20, 30);
    return e;
  }
  const labelled = (e: Editor) => e.run<{ labels: { speaker: string; start: number }[] }>('add_name_labels', {}).labels.map((l) => [l.speaker, Math.round(l.start * 10) / 10]);

  it('never stand on the picture of somebody else', () => {
    const e = asked();
    expect(labelled(e)).toEqual([['Tom', 0.4]]);
    expect(e.lastNotes).toEqual(['Maya got no label: they are never in the picture for long enough. If that is wrong, say whose face is whose in "Who is who".']);
    // Nor on that of a person who only listens.
    const other = asked();
    say(other, null, { at: 25, x: 0.59, y: 0.45 });
    expect(labelled(other)).toEqual([]);
  });

  it('come with the first picture of somebody who is only seen while others speak', () => {
    const e = asked();
    e.run('set_speaker', { words: [{ assetId: 'ast_talk', from: 60, to: 79 }], name: 'Tom' });
    e.run('add_clip', { assetId: 'ast_talk', from: 30, to: 40, mode: 'append', fit: 'cover' });
    say(e, 'Tom', { at: 25, x: 0.59, y: 0.45 });
    say(e, 'Maya', { at: 35, x: 0.43, y: 0.45 });
    expect(labelled(e)).toEqual([['Tom', 0.4], ['Maya', 10.2]]);
    expect(e.lastNotes).toEqual([]);
  });

  it('come where nobody knows who is seen rather than where others are', () => {
    const e = asked();
    const { faces } = e.project.assets.ast_talk!;
    // The last ten seconds were not looked at.
    e.project = { ...e.project, assets: { ...e.project.assets, ast_talk: { ...e.project.assets.ast_talk!, faces: { ...faces!, samples: faces!.samples.map((boxes, i) => (i * EVERY >= 50 ? [] : boxes)) } } } };
    e.run('add_clip', { assetId: 'ast_talk', from: 50, to: 60, mode: 'append', fit: 'cover' });
    // She goes on talking, and the label comes as soon as his picture is gone.
    expect(labelled(e)).toEqual([['Tom', 0.4], ['Maya', 10.2]]);
    expect(e.lastNotes).toEqual([]);
  });

  it('do not make the video longer', () => {
    const e = session();
    e.run('set_speaker', { words: [{ assetId: 'ast_talk', from: 58, to: 59 }], name: 'Maya' });
    e.run('name_speaker', { speaker: 'Speaker 2', name: 'Tom' });
    e.project = { ...e.project, assets: { ...e.project.assets, ast_talk: { ...e.project.assets.ast_talk!, faces: undefined } } };
    add(e, 20, 30);
    expect(labelled(e)).toEqual([['Tom', 0.4]]);
    expect(e.lastNotes).toEqual(['Maya got no label: they are never in the picture for long enough.']);
  });
});

describe('a moment that opens on somebody who only listens', () => {
  it('is told to the AI, which chooses by the words, when it suggests it and when it moves the start there', () => {
    const e = session(WORDS.map((w) => (w.start >= 38 && w.start < 40 ? { ...w, speaker: 'Speaker 2' } : w)));
    const suggest = (start: number, actor: 'ai' | 'human') => e.run<{ candidates: { id: string }[] }>('add_candidates', { assetId: 'ast_talk', candidates: [{ start, end: start + 15, title: 'Late' }] }, { actor }).candidates[0]!;
    const opensOn = 'Speaker 1, who only listens. Until second 40.0 Speaker 2 is heard and not seen. Choose another start if the line allows it, or mention it.';
    expect(suggest(38, 'ai')).toMatchObject({ opensOn });
    // A person finds it beside the moment, also when the AI looked for moments on their behalf, and nothing pops up.
    expect(e.lastNotes).toEqual([]);
    expect(suggest(38, 'human')).not.toHaveProperty('opensOn');
    const other = suggest(20, 'ai');
    expect(other).not.toHaveProperty('opensOn');
    const move = (to: object) => e.run('set_candidate', { candidateId: other.id, ...to }, { actor: 'ai' });
    expect(move({ start: 38, end: 50 })).toEqual({ candidateId: other.id, opensOn });
    expect(move({ title: 'Later' })).toEqual({ candidateId: other.id });
  });
});
