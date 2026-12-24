import { beforeEach, describe, expect, it } from 'vitest';
import { jumpsToHide, withoutCameras } from '../besides';
import { makeAsset } from '../defaults';
import { clipEnd, sequenceDuration, sourceTimeAt } from '../timeline';
import type { Clip, FaceTrack, Transcript, TranscriptWord } from '../types';
import { paperShape } from './paper';
import { Editor } from './testing';

/** A recorder and three cameras of one talk, and when each of them began on the clock of the recorder. The wide one stopped early. */
const BEGAN = { rec: 0, wide: 2.36, tom: 3.72, ruth: 5.08 };
type Name = keyof typeof BEGAN;

/** Who speaks from when to when: a word every half second. */
const TURNS = [['Tom', 10, 16], ['Ruth', 17, 29], ['Tom', 30, 34], ['Ruth', 35, 50], ['Tom', 80, 88]] as const;
const spoken = (named: boolean): TranscriptWord[] => TURNS.flatMap(([speaker, start, end]) =>
  Array.from({ length: (end - start) * 2 }, (_, i, last = i === (end - start) * 2 - 1) => ({ text: `${speaker.toLowerCase()}${start}x${i}${last ? '.' : ''}`, start: start + i / 2, end: start + i / 2 + 0.4, ...(named ? { speaker } : {}) })));
const heard = (assetId: string, words = spoken(true)): Transcript => ({ assetId, language: 'en', provider: 'test', words });

let e: Editor;
function begin(transcripts: Record<string, Transcript>): void {
  e = new Editor({ transcripts });
  const camera = { kind: 'video' as const, width: 1920, height: 1080, fps: 25, hasAudio: true, duration: 110 };
  const assets = [
    makeAsset({ id: 'rec', kind: 'audio', name: 'ZOOM0012.WAV', duration: 120, hasAudio: true } as never),
    makeAsset({ ...camera, id: 'wide', name: 'A-cam wide.mp4', duration: 60 } as never), makeAsset({ ...camera, id: 'tom', name: 'B-cam Tom.mp4' } as never), makeAsset({ ...camera, id: 'ruth', name: 'C-cam Ruth.mp4' } as never),
  ];
  e.project = {
    ...e.project, assets: { ...e.project.assets, ...Object.fromEntries(assets.map((a) => [a.id, a])) },
    together: [{ id: 'evt', recordings: (Object.keys(BEGAN) as Name[]).map((assetId) => ({ assetId, at: BEGAN[assetId], pace: 1, ...(assetId === 'rec' ? {} : { shows: assetId === 'wide' ? [] : [assetId === 'tom' ? 'Tom' : 'Ruth'] }) })) }],
  };
}
/** The turns with these numbers, as lines of a recording. */
const lines = (...turns: number[]) => turns.map((turn) => {
  const from = TURNS.slice(0, turn).reduce((n, [, start, end]) => n + (end - start) * 2, 0);
  return { assetId: 'rec', from, to: from + (TURNS[turn]![2] - TURNS[turn]![1]) * 2 - 1 };
});
const build = (paper: object[], how: object = {}) => {
  e.run('set_paper_cut', { lines: paper });
  return e.run<{ clips: number; cutaways: number }>('build_paper_cut', how);
};
/** The second of the talk that a clip lets see or hear at a frame of the timeline. */
const moment = (clip: Clip, frame: number): number => BEGAN[clip.assetId as Name] + sourceTimeAt(clip, frame - clip.start, e.seq.fps);
const shots = (): Clip[] => e.track('main').clips;
const shown = (): string[] => shots().map((c) => c.assetId!);
const isAt = (clip: Clip) => (frame: number): boolean => clip.start <= frame && clipEnd(clip) > frame;

/** Every frame shows the moment that is heard, to less than one picture of the camera. */
function expectInStep(): void {
  for (let frame = 0; frame < Math.round(sequenceDuration(e.seq)); frame++) {
    const [picture, sound] = [shots().find((c) => isAt(c)(frame)), e.track('voice').clips.find((c) => isAt(c)(frame))];
    expect(picture, `a picture at frame ${frame}`).toBeDefined();
    expect(Math.abs(moment(picture!, frame) - moment(sound!, frame))).toBeLessThan(1 / 25);
  }
}

beforeEach(() => begin({ rec: heard('rec') }));

describe('lines of a sound recorder that ran beside cameras', () => {
  it('show whoever speaks, in step, in the shape of the cameras', () => {
    build(lines(3, 0, 2));
    expect(e.lastNotes).toEqual([]);
    expectInStep();
    expect([e.seq.width, e.seq.height, e.seq.fps]).toEqual([1920, 1080, 25]);
    // Everybody at the beginning, then Ruth who goes on speaking, then two lines of Tom's: from one to the other he would jump.
    expect(shown()).toEqual(['wide', 'ruth', 'tom', 'wide']);
    expect(shots().every((c) => c.audio.muted)).toBe(true);
    expect(shots().map((c) => c.linkId)).toEqual(e.track('voice').clips.filter((c) => shots().some((s) => s.start === c.start)).map((c) => c.linkId));
  });

  it('change the camera with the cut in the talk, not a moment beside it', () => {
    build(lines(0, 3, 2, 1));
    const cuts = e.track('voice').clips.map((c) => c.start);
    for (const { start } of shots()) expect(cuts.every((cut) => cut === start || Math.abs(cut - start) >= 12), `the shot at ${start}`).toBe(true);
    expect(shots().map((c) => c.duration).every((frames) => frames >= 25)).toBe(true);
    expectInStep();
  });

  it('hide that something is missing with another camera, but not every filler word', () => {
    const words = spoken(true);
    const from = words.findIndex((w) => w.start === TURNS[3][1]);
    // Three sentences of hers with something left out between them.
    build([0, 10, 20].map((n) => ({ assetId: 'rec', from: from + n, to: from + n + 6 })));
    const cuts = e.track('voice').clips.map((c) => c.start);
    expect(shots().map((c) => [c.assetId, c.start])).toEqual([['ruth', cuts[0]], ['wide', cuts[1]], ['ruth', cuts[2]]]);
    expectInStep();
    begin({ rec: heard('rec', words.map((w, i) => (i === from + 12 ? { ...w, text: 'um' } : w))) });
    build([{ assetId: 'rec', from, to: from + 28 }]);
    expect(e.track('voice').clips.length).toBeGreaterThan(1);
    expect(shown().filter((id, i, all) => id !== all[i - 1])).toEqual(['wide', 'ruth']);
  });

  it('use only a camera that was running then, and say how long it is black when none was', () => {
    // The wide one stopped at 62 seconds, so there is nobody but Tom's.
    build(lines(4));
    expect(shown()).toEqual(['tom']);
    e.project = { ...e.project, assets: { ...e.project.assets, tom: { ...e.project.assets.tom!, duration: 40 }, ruth: { ...e.project.assets.ruth!, duration: 40 } } };
    build(lines(4));
    expect(shots()).toEqual([]);
    expect(e.lastNotes.join()).toMatch(/^The video is black for \d\.\d seconds, because "ZOOM0012\.WAV" has no picture/);
  });

  it('show the camera that was chosen for one of them, in step in every piece of it', () => {
    const [words, tooLong] = [spoken(true), TURNS[1][1] + 6];
    begin({ rec: heard('rec', words.filter((w) => w.start < tooLong || w.start >= tooLong + 2)) });
    const from = words.findIndex((w) => w.start === TURNS[1][1]);
    const line = { assetId: 'rec', from, to: from + 19, over: 'tom' };
    const { clips, cutaways } = build([line]);
    expect([clips, cutaways, e.track('broll').clips]).toEqual([2, 0, []]);
    expect(new Set(shown())).toEqual(new Set(['tom']));
    expectInStep();
    expect(e.lastNotes).toEqual([]);
  });

  it('do not lay the cameras over themselves as other footage', () => {
    expect(build(lines(1, 3), { footage: ['wide', 'tom', 'ast_still'] }).cutaways).toBe(1);
    expect(e.track('broll').clips.map((c) => c.assetId)).toEqual(['ast_still']);
    expect(e.lastNotes).toEqual([]);
  });

  it('show one camera, and why, as long as nobody has said who speaks', () => {
    begin({ rec: heard('rec', spoken(false)) });
    build(lines(1, 2));
    expect(new Set(shown())).toEqual(new Set(['wide']));
    expect(e.lastNotes).toEqual(['Nobody has said yet who speaks in "ZOOM0012.WAV", so one camera is shown all the time. Say it under "Speakers" in the script, then make this again.']);
    e.run('build_paper_cut', {}, { actor: 'ai' });
    expect(e.lastNotes.join()).toContain('tell_voices_apart');
  });

  it('put whoever speaks into an upright frame, or say that nobody has looked for faces', () => {
    build(lines(1), { aspect: '9:16' });
    expect(e.lastNotes.join()).toMatch(/^Nobody has looked yet for faces in .+ "Follow people" in the inspector/);
    const at = (...places: number[]): FaceTrack => ({ interval: 0.5, samples: Array.from({ length: 230 }, () => places.map((x) => ({ x, y: 0.4, w: 0.1, h: 0.2, talk: 0.1 }))) });
    e.project = { ...e.project, assets: { ...e.project.assets, ruth: { ...e.project.assets.ruth!, faces: at(0.7) }, wide: { ...e.project.assets.wide!, faces: at(0.3, 0.7) } } };
    build(lines(1), { aspect: '9:16' });
    expect(e.lastNotes.join()).not.toContain('Follow people');
    // She sits on the right, so the picture goes to the left.
    expect(shots().filter((c) => c.assetId === 'ruth').every((c) => c.transform.x < -0.2)).toBe(true);
  });
});

describe('jumps where the same camera goes on', () => {
  /** What Ruth says from 35 to 50, on her own camera, without these stretches of it. */
  const talk = (...out: [from: number, to: number][]) => {
    e.run('cut_cameras', { recordings: e.project.together![0]!.recordings, shots: [{ assetId: 'ruth', start: 35, end: 50 }], sounds: ['rec'] });
    e.run('delete_ranges', { ranges: out.map(([from, to]) => ({ start: from - 35, end: to - 35 })) });
  };
  const cover = (how: object = {}) => e.run<{ hidden: number; left: number; clipIds: string[] }>('cover_jumps', how);

  it('get another camera for a while, which makes way again between two words', () => {
    talk([38, 41]);
    expect(shown()).toEqual(['ruth', 'ruth']);
    const sound = e.track('voice').clips.map((c) => [c.start, c.sourceIn]);
    expect(cover()).toMatchObject({ hidden: 1, left: 0 });
    expect(shown()).toEqual(['ruth', 'wide', 'ruth']);
    expectInStep();
    expect(e.track('voice').clips.map((c) => [c.start, c.sourceIn])).toEqual(expect.arrayContaining(sound));
    const back = shots()[2]!;
    expect(back.start / 25).toBeCloseTo(6.5, 0);
    // A word every half second, of 0.4 s each: the camera changes in the 0.1 s after one, to less than a frame.
    expect((moment(back, back.start) + 0.04) % 0.5).toBeLessThan(0.18);
  });

  it('are hidden one after the other, and never by what jumps there itself', () => {
    talk([37, 39], [41, 43], [45, 47]);
    expect(shown()).toEqual(['ruth', 'ruth', 'ruth', 'ruth']);
    expect(cover()).toMatchObject({ hidden: 3, left: 0, clipIds: [expect.any(String), expect.any(String)] });
    expect(shown()).toEqual(['ruth', 'wide', 'ruth', 'wide']);
    expectInStep();
  });

  it('stay in a shot so short that another camera would only flash up', () => {
    talk([37, 39], [39.8, 42]);
    expect(cover()).toMatchObject({ hidden: 1, left: 1 });
    expect(shown()).toEqual(['ruth', 'ruth', 'wide', 'ruth']);
  });

  it('stay where only a breath or a filler word is missing, unless somebody asks', () => {
    talk([38, 38.5]);
    expect(() => cover()).toThrow('No jumps were found');
    expect(cover({ missing: 0.3 })).toMatchObject({ hidden: 1 });
  });

  it('stay where the talk goes back, unless these clips are meant', () => {
    talk([38, 41]);
    e.run('move_clips', { clipIds: [shots()[1]!.id], to: 0, mode: 'insert' });
    expect(shots().map((c) => Math.round(moment(c, c.start)))).toEqual([41, 35]);
    expect(() => cover()).toThrow('No jumps were found');
    expect(jumpsToHide(e.project, e.seq, e.options.transcripts!)).toEqual([]);
    const [jump] = jumpsToHide(e.project, e.seq, e.options.transcripts!, true);
    expect(jump!.missing).toBeCloseTo(-15, 1);
    expect(cover({ clipIds: shots().map((c) => c.id) })).toMatchObject({ hidden: 1, left: 0 });
    expect(shown()).toEqual(['ruth', 'wide']);
    expectInStep();
  });

  it('lose the glide that hid them before, and only those between the clips that were meant', () => {
    talk([37, 39], [43, 45]);
    e.run('smooth_jumps', {});
    const [, second, third] = shots().map((c) => c.id);
    cover({ clipIds: [second, third] });
    expect(shots().map((c) => [c.assetId, c.transitionIn?.type ?? null])).toEqual([['ruth', null], ['ruth', 'smooth'], ['wide', null]]);
  });

  it('say what to do where no other camera shows whoever speaks', () => {
    talk([38, 41]);
    const { recordings } = e.project.together![0]!;
    e.project = { ...e.project, together: [{ id: 'evt', recordings: recordings.filter((r) => r.assetId !== 'wide') }] };
    expect(() => cover()).toThrow('No other camera shows whoever speaks');
    expect(shown()).toEqual(['ruth', 'ruth']);
  });
});

describe('files of one talk', () => {
  const read = (...ids: string[]) => (id: string): boolean => ids.includes(id);
  const files = () => ['rec', 'wide', 'tom', 'ast_wide'].map((id) => e.project.assets[id]!);

  it('are said once: by the recorder when it has been read, or when nothing has', () => {
    const left = (...ids: string[]) => withoutCameras(e.project, files(), read(...ids)).map((a) => a.id);
    expect(left('rec', 'wide')).toEqual(['rec', 'ast_wide']);
    expect(left()).toEqual(['rec', 'ast_wide']);
    expect(left('wide')).toEqual(['rec', 'wide', 'tom', 'ast_wide']);
    // Without the recorder a camera speaks for itself.
    expect(withoutCameras(e.project, files().slice(1), read()).map((a) => a.id)).toEqual(['wide', 'tom', 'ast_wide']);
  });

  it('come into a first cut without saying anything twice', () => {
    begin({ rec: heard('rec'), wide: heard('wide', spoken(true).map((w) => ({ ...w, start: w.start - BEGAN.wide, end: w.end - BEGAN.wide }))) });
    const { leftOut, cutaways } = e.run<{ leftOut: number; cutaways: number }>('first_cut', { assetIds: ['wide', 'tom', 'rec', 'ruth'] });
    expect([leftOut, cutaways, e.lastNotes]).toEqual([0, 0, []]);
    expect(new Set(e.project.paper!.map((l) => l.assetId))).toEqual(new Set(['rec']));
    expectInStep();
  });

  it('give a cut its shape before it is made', () => {
    const open = { width: 1080, height: 1920, fps: 30 };
    const line = { id: 'a', assetId: 'rec', start: 0, end: 10 };
    expect(paperShape(e.project, [line], open)).toEqual({ width: 1920, height: 1080, fps: 25, recorded: true });
    expect(paperShape({ ...e.project, together: [] }, [line], open)).toEqual({ ...open, recorded: false });
    expect(paperShape({ ...e.project, kind: 'ad' }, [line], open)).toEqual({ ...open, recorded: false });
  });
});
