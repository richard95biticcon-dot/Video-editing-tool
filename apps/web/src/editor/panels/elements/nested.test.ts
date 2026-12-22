import { makeClip, makeProject, makeSequence, makeTrack, runCommand } from '@cutroom/core';
import { expect, it } from 'vitest';
import { asClip, holds, nestable } from './nested';

const sequence = (id: string, inside?: string) => makeSequence({ id, fps: 30, tracks: [makeTrack('video', { id: `${id} track`, role: 'main', clips: [inside ? makeClip('sequence', { id: `${id} clip`, sequenceId: inside, start: 0, duration: 60 }) : makeClip('solid', { id: `${id} clip`, start: 0, duration: 90 })] })] });
const sequences = { a: sequence('a'), b: sequence('b', 'a'), c: sequence('c', 'b'), empty: makeSequence({ id: 'empty', tracks: [] }) };

it('knows what a sequence contains, also deep inside', () => {
  expect(holds(sequences, 'c', 'a')).toBe(true);
  expect(holds(sequences, 'a', 'c')).toBe(false);
});

it('offers no sequence that would end up inside itself, and no empty one', () => {
  expect(nestable({ sequences, activeSequenceId: 'a' })).toEqual([]);
  expect(nestable({ sequences, activeSequenceId: 'b' }).map((s) => s.id)).toEqual(['a']);
});

it('lands on the open timeline as one clip of the right length', () => {
  const project = makeProject('Test', 'edit', { sequences: { ...sequences, open: makeSequence({ id: 'open', fps: 60, tracks: [makeTrack('video', { id: 'top', role: 'broll' })] }) }, activeSequenceId: 'open' });
  const { project: after } = runCommand(project, 'paste_clips', { from: asClip(sequences.b, project.sequences.open!, 'top'), at: 2, mode: 'place' });
  expect(after.sequences.open!.tracks.flatMap((t) => t.clips.map((c) => [t.id, c.kind, c.sequenceId, c.start, c.duration]))).toEqual([['top', 'sequence', 'b', 120, 120]]);
});
