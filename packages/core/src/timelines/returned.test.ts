import { describe, expect, it } from 'vitest';
import type { Editor } from '../commands/testing';
import { allClips } from '../timeline';
import type { Clip, Sequence } from '../types';
import type { TimelineFormat } from './foreign';
import { clip, editorWith, everything, track, words } from './full';
import { compareTimelines, otherCutOf } from './returned';
import { writeTimeline } from './write';

const pathOf = ({ name }: { name: string }): string => `file://localhost/${encodeURIComponent(name)}`;
/** The nth clip that shows this file or these words. */
const find = (e: Editor, what: string, nth = 0): Clip =>
  allClips(e.seq).map((c) => c.clip).filter((c) => (e.project.assets[c.assetId ?? '']?.name ?? c.text?.text) === what).sort((a, b) => a.start - b.start)[nth]!;

/** Hands a timeline to somebody who opens it, changes it and hands it back. `retold` is what their program makes of the file. */
function away(format: TimelineFormat, change: (there: Editor) => void = () => {}, { e = everything(), retold = (text: string) => text }: { e?: Editor; retold?: (text: string) => string } = {}): { e: Editor; own: Sequence; back: Sequence } {
  const own = e.seq;
  const there = everything();
  there.project = e.project;
  const open = (at: Editor, from: Editor): void => void at.run('open_timeline', { name: 'cut', text: retold(writeTimeline(format, from.project, from.seq, pathOf).text), fps: 30 });
  open(there, e);
  change(there);
  open(e, there);
  return { e, own, back: e.seq };
}

const clipOf = (seq: Sequence, assetId: string): Clip => allClips(seq).find(({ clip }) => clip.assetId === assetId)!.clip;

const changes = ({ e, own, back }: ReturnType<typeof away>): string[] => compareTimelines(own, back, e.project).comparison.differences.map(({ what, how }) => `${what} ${how}`);

describe('a timeline that comes back from another program', () => {
  it.each(['xmeml', 'fcpxml', 'otio', 'edl'] as const)('is the same when nobody changed it, whatever its file cannot hold (%s)', (format) => {
    const { e, own, back } = away(format);
    expect(back.cameFrom).toBe(format);
    expect(changes({ e, own, back })).toEqual([]);
    expect(compareTimelines(back, own, e.project)).toMatchObject({ returned: true, comparison: { differences: [] } });
  });

  it.each(['xmeml', 'fcpxml'] as const)('is still the same when the numbers in it were rounded (%s)', (format) => {
    const retold = (text: string): string => text.replace(/(?<=<value>|amount="|scale="|rotation=")-?\d+\.\d{4,}/g, (number) => Number(number).toFixed(3));
    expect(changes(away(format, undefined, { retold }))).toEqual([]);
  });

  it.each(['xmeml', 'fcpxml', 'otio'] as const)('says what was changed, and only that (%s)', (format) => {
    const found = away(format, (there) => {
      there.run('trim_clip', { clipId: find(there, 'tall.mp4').id, endBy: -0.4 });
      there.run('set_audio', { clipIds: [find(there, 'voice.mp3').id], volume: -9 });
      there.run('set_text', { clipIds: [find(there, 'Only now').id], text: 'Today only' });
      there.run('set_clip', { clipIds: [find(there, 'still.png').id], scale: 0.2 });
    });
    expect(changes(found).sort()).toEqual(['"Today only" says "Today only" instead of "Only now"', 'still.png smaller, animated differently (scale)', 'tall.mp4 ends 0.4 s earlier', 'voice.mp3 9 dB quieter']);
  });

  it.each(['xmeml', 'fcpxml', 'otio'] as const)('says that something was changed inside of a nested timeline (%s)', (format) => {
    const found = away(format, (there) => {
      const { id } = there.seq;
      there.run('activate_sequence', { sequenceId: allClips(there.seq).find((c) => c.clip.sequenceId)!.clip.sequenceId! });
      there.run('set_audio', { clipIds: [find(there, 'music.mp3').id], volume: -20 });
      there.run('activate_sequence', { sequenceId: id });
    });
    expect(changes(found)).toEqual([expect.stringMatching(/ is different inside \(1 change\)$/)]);
  });

  it('knows its tracks again when somebody put one between them', () => {
    const song = { assetId: 'ast_music', at: 2, duration: 3, from: 20 };
    const found = away('xmeml', (there) => {
      const { trackId } = there.run<{ trackId: string }>('add_track', { kind: 'audio', name: 'New song' });
      there.run('add_clip', { ...song, trackId });
      const { seq } = there;
      const tracks = [...seq.tracks];
      tracks.splice(3, 0, tracks.pop()!);
      there.project = { ...there.project, sequences: { ...there.project.sequences, [seq.id]: { ...seq, tracks } } };
    });
    expect(changes(found)).toEqual(['music.mp3 is new']);
  });

  it('takes single changes back', () => {
    const { e, own, back } = away('fcpxml', (there) => {
      there.run('trim_clip', { clipId: find(there, 'tall.mp4').id, endBy: -0.4 });
      there.run('set_audio', { clipIds: [find(there, 'voice.mp3').id], volume: -9 });
    });
    const { comparison: { differences }, then } = compareTimelines(own, back, e.project);
    const [quieter] = differences.filter((d) => d.kind === 'sound');
    e.run('take_back', { from: then.seq, sequences: then.sequences, ids: [quieter!.id] });
    expect(changes({ e, own, back: e.seq })).toEqual(['tall.mp4 ends 0.4 s earlier']);
    e.run('take_back', { from: then.seq, sequences: then.sequences, ids: differences.map((d) => d.id) });
    expect(changes({ e, own, back: e.seq })).toEqual([]);
  });

  it('is what the one from here is compared with, clip by clip, but nothing is taken over by itself', () => {
    const { e, own, back } = away('xmeml', (there) => void there.run('delete_clips', { clipIds: [find(there, 'tall.mp4').id] }));
    const { differences } = compareTimelines(back, own, e.project).comparison;
    expect(differences.map(({ what, how, clipIds, back: way }) => [what, how, clipIds, typeof way])).toEqual([['tall.mp4', 'is new', [clipOf(own, 'ast_tall').id], 'string']]);
  });

  it('is compared with an earlier one that came in, whatever was done to that one here', () => {
    const { e, back: monday } = away('xmeml');
    // Nothing in the file will know of this.
    e.run('set_track', { trackId: monday.tracks[0]!.id, name: 'Reviewed' });
    const tuesday = away('fcpxml', (there) => void there.run('set_text', { clipIds: [find(there, 'Only now').id], text: 'Today only' }), { e });
    expect(tuesday.own.id).toBe(monday.id);
    expect(changes(tuesday)).toEqual(['"Today only" says "Today only" instead of "Only now"']);
  });

  it('is compared with its own earlier states and copies as they are', () => {
    const { e, back } = away('otio');
    const { sequenceId } = e.run<{ sequenceId: string }>('duplicate_sequence', { name: 'Copy' });
    const copy = e.project.sequences[sequenceId]!;
    expect(copy.cameFrom).toBe('otio');
    e.run('set_audio', { clipIds: [find(e, 'voice.mp3').id], volume: -9 });
    expect(compareTimelines(back, copy, e.project)).toMatchObject({ returned: false, comparison: { differences: [] } });
    expect(compareTimelines(copy, e.seq, e.project).comparison.differences).toHaveLength(1);
    expect(compareTimelines(e.seq, back, e.project)).toMatchObject({ returned: false, comparison: { differences: [{}] } });
  });

  it('is compared as usual when no file of that kind can hold the other one', () => {
    const { seq, project } = editorWith({ tracks: [track('video', 'Main', [words('Only now', 0, 90)])] });
    const found = compareTimelines(seq, { ...seq, id: 'seq_back', tracks: [], cameFrom: 'edl' }, project);
    expect(found).toMatchObject({ returned: false, comparison: { differences: [{ how: 'is gone, with 1 clip' }] } });
  });

  it('counts at the rate of the open one when the other program had another rate', () => {
    const { e, own, back } = away('xmeml', (there) => {
      there.run('set_audio', { clipIds: [find(there, 'voice.mp3').id], volume: -9 });
      there.run('set_sequence', { fps: 60 });
    });
    const at = clipOf(own, 'ast_voice').start;
    expect([own.fps, back.fps]).toEqual([30, 60]);
    const [away60, here30] = [compareTimelines(own, back, e.project), compareTimelines(back, own, e.project)].map(({ comparison }) => comparison.differences.filter((d) => d.kind === 'sound').map((d) => d.now.at));
    expect(away60).toEqual([at * 2]);
    expect(here30).toEqual([at]);
  });
});

describe('the timeline that one is another cut of', () => {
  it('shares most of its footage', () => {
    const { e, own, back } = away('xmeml');
    expect(otherCutOf(back, e.project)!.id).toBe(own.id);
    const other = (...clips: Clip[]) => editorWith({ tracks: [track('video', 'Main', clips)] }).seq;
    const project = { ...e.project, sequences: { [own.id]: own } };
    expect(otherCutOf(other(clip('video', 0, 90, { assetId: 'ast_tall', sourceIn: 5 }), clip('video', 90, 180, { assetId: 'ast_wide', sourceIn: 50 }), words('Now', 180, 200)), project)).toBeUndefined();
    expect(otherCutOf(other(words('Only now', 0, 20)), project)).toBeUndefined();
  });

  it('is the one with its name, or else the open one', () => {
    const { e, own, back } = away('xmeml');
    const named = (id: string, name: string, more: Partial<Sequence> = {}): Sequence => ({ ...own, id, name, ...more });
    const project = (activeSequenceId: string) => ({ activeSequenceId, sequences: { s: named('s', 'Cut', { scene: { id: 'own' } }), a: named('a', 'Other'), b: named('b', 'Cut'), c: named('c', 'Another') } });
    expect(otherCutOf({ ...back, name: 'Cut 3' }, project('c'))!.id).toBe('b');
    expect(otherCutOf({ ...back, name: 'Final' }, project('c'))!.id).toBe('c');
    expect(otherCutOf({ ...back, name: 'Final' }, project(back.id))!.id).toBe('a');
    expect(e.project.activeSequenceId).toBe(back.id);
  });
});
