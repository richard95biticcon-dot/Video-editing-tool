import { beforeEach, describe, expect, it } from 'vitest';
import { makeAsset } from '../defaults';
import { undo } from '../history';
import { sequenceDuration } from '../timeline';
import type { Transcript } from '../types';
import { Editor } from './testing';

const LINES = ['We open at midnight.', 'The oven gets hot.', 'My mother never liked it.', 'Then people come in.', 'They all say hello.', 'And I go home.'];
/** A line every five seconds, and half a second for each word. */
const talk: Transcript = { assetId: 'talk', language: 'en', provider: 'x', words: LINES.flatMap((line, n) => line.split(' ').map((text, i) => ({ text, start: n * 5 + i * 0.5, end: n * 5 + i * 0.5 + 0.45 }))) };

let e: Editor;
const captions = () => e.track('captions').clips.map((c) => `${c.caption!.words.map((w) => w.text).join(' ')} ${(c.start / 30).toFixed(1)}`);
const marks = () => e.seq.markers.map((m) => `${m.name} ${m.at / 30}`);
const own = (input: object) => e.run<{ sequenceId: string; name: string; seconds: number }>('copy_passage', input);

beforeEach(() => {
  e = new Editor({ transcripts: { talk } });
  e.project = { ...e.project, assets: { ...e.project.assets, talk: makeAsset({ id: 'talk', kind: 'video', name: 'Talk.mov', duration: 30, width: 1920, height: 1080, fps: 30, status: 'ready', hasAudio: true, hasTranscript: true }) } };
  e.run('add_clip', { assetId: 'talk', at: 0 });
  e.run('add_captions', { preset: 'clean', maxWords: 6 });
  e.run('add_clip', { assetId: 'ast_still', at: 11, duration: 2, role: 'broll' });
  e.run('add_clip', { assetId: 'ast_music', at: 4, role: 'music' });
  for (const [name, at] of [['Opening', 0], ['Mother', 10], ['Guests', 15], ['Home', 25]] as const) e.run('add_marker', { at, name, kind: 'chapter' });
});

describe('a passage as a video of its own', () => {
  it('has all that lies on it, and leaves the one it came from as it is', () => {
    const [before, open] = [e.seq, e.project.activeSequenceId];
    const { sequenceId, name, seconds } = own({ ranges: [{ start: 9.9, end: 24.9 }] });
    expect([e.seq.id, name, seconds]).toEqual([sequenceId, 'Mother', 15]);
    expect(e.project.sequences[open]).toBe(before);
    expect(e.track('main').clips.map((c) => [c.start, c.duration, c.sourceIn])).toEqual([[0, 450, 9.9]]);
    expect(captions()).toEqual(['My mother never liked it. 0.1', 'Then people come in. 5.1', 'They all say hello. 10.1']);
    expect(e.track('broll').clips.map((c) => c.start)).toEqual([33]);
    expect(marks()).toEqual(['Mother 0.1', 'Guests 5.1']);
    expect(e.lastNotes).toEqual([]);
    const { project } = undo(e.project, e.history)!;
    expect([project.activeSequenceId, Object.keys(project.sequences)]).toEqual([open, [open]]);
  });

  it('has the music that is heard there, coming in softly when it is cut into', () => {
    own({ ranges: [{ start: 10, end: 20 }] });
    const [song] = e.track('music').clips;
    expect([song!.start, song!.sourceIn, song!.duration, song!.audio.fadeIn]).toEqual([0, 6, 300, 12]);
    expect(song!.audio.fadeOut).toBeGreaterThan(0);
  });

  it('can be put together from several, over which the music goes on', () => {
    const { seconds } = own({ ranges: [{ start: 20, end: 25 }, { start: 0, end: 5 }, { start: 10, end: 13 }], name: 'Trailer' });
    expect([e.seq.name, seconds]).toEqual(['Trailer', 13]);
    expect(e.track('main').clips.map((c) => c.sourceIn)).toEqual([0, 10, 20]);
    expect(e.track('music').clips.map((c) => [c.start, c.sourceIn, c.duration])).toEqual([[120, 0, 270]]);
  });

  it('can have another shape, and stay closed while the other one is open', () => {
    const open = e.project.activeSequenceId;
    const { sequenceId, name } = own({ ranges: [{ start: 5, end: 9 }], aspect: '9:16', activate: false });
    const made = e.project.sequences[sequenceId]!;
    expect([e.project.activeSequenceId, name, made.width, made.height]).toEqual([open, 'The oven gets hot', 1080, 1920]);
    expect(own({ ranges: [{ start: 5, end: 9 }] }).name).toBe('The oven gets hot 2');
  });

  it('is not about what the whole is about', () => {
    e.run('set_headline', { text: 'A night in a bakery' });
    e.run('set_sequence', { posts: { youtube: { title: 'All of it', text: 'Two hours' } } });
    e.run('set_range', { in: 2, out: 8 });
    own({ ranges: [{ start: 10, end: 14.9 }] });
    expect(e.seq.tracks.flatMap((t) => t.clips.filter((c) => c.text))).toEqual([]);
    expect([e.seq.posts, e.seq.madeFrom, e.seq.inPoint, marks()]).toEqual([undefined, undefined, null, []]);
    expect(() => own({ ranges: [{ start: 40, end: 50 }] })).toThrow('nothing of the video');
  });
});

it('keeps only some passages of a timeline', () => {
  const kept = e.run<{ removedSeconds: number; seconds: number }>('keep_ranges', { ranges: [{ start: 15, end: 20 }, { start: 5, end: 10 }] });
  expect(kept).toEqual({ removedSeconds: 20, seconds: 10 });
  expect(captions()).toEqual(['The oven gets hot. 0.0', 'Then people come in. 5.0']);
  expect(sequenceDuration(e.seq)).toBe(300);
  expect(marks()).toEqual(['Opening 0', 'Guests 5']);
  expect(e.track('music').clips.map((c) => [c.start, c.sourceIn])).toEqual([[0, 1]]);
});
