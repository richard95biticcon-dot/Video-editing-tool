import { SPEAKER_COLORS } from '@cutroom/core';
import { expect, it } from 'vitest';
import type { SpokenWord } from './text';
import { namelessIn, refsOf, sampleOf, voicesIn } from './voices';

const word = (assetId: string, index: number, speaker?: string): SpokenWord => ({ text: 'word', start: index, end: index + 0.5, assetId, index, ...(speaker ? { speaker } : {}) });

it('lists who speaks, with the colours that naming them will keep', () => {
  const ben = { id: 'per_1', name: 'Ben', about: 'Baker', color: SPEAKER_COLORS[0]! };
  const voices = voicesIn({ people: { per_1: ben } }, [word('a', 0, 'Speaker 1'), word('a', 1, 'Ben'), word('b', 0, 'Speaker 2'), word('b', 1, 'Ben'), word('c', 0)]);
  expect(voices).toEqual([
    { name: 'Speaker 1', color: SPEAKER_COLORS[1], about: '', seconds: 0.5, files: ['a'] },
    { name: 'Ben', color: ben.color, about: 'Baker', seconds: 1, files: ['a', 'b'] },
    { name: 'Speaker 2', color: SPEAKER_COLORS[2], about: '', seconds: 0.5, files: ['b'] },
  ]);
});

it('finds a place at which a voice can be heard alone for a while', () => {
  const words = [word('a', 0, 'Ben'), word('a', 1, 'Ana'), word('a', 2, 'Ben'), word('a', 3, 'Ben'), word('a', 9, 'Ben'), ...Array.from({ length: 20 }, (_, i) => word('a', 10 + i, 'Ana'))];
  expect(sampleOf(words, 'Ben')).toEqual({ start: 2, end: 3.5 });
  expect(sampleOf(words, 'Ana')).toEqual({ start: 10, end: 16 });
  expect(sampleOf(words, 'Tom')).toBeNull();
});

it('knows the recordings in which nobody is told apart', () => {
  expect(namelessIn([word('a', 0), word('b', 0), word('b', 1, 'Ben')])).toEqual(['a']);
});

it('turns words on show into stretches, across cuts and recordings', () => {
  const words = [word('a', 3), word('a', 4), word('a', 9), word('b', 10), word('b', 11)];
  expect(refsOf(words, { from: 1, to: 4 })).toEqual([{ assetId: 'a', from: 4, to: 4 }, { assetId: 'a', from: 9, to: 9 }, { assetId: 'b', from: 10, to: 11 }]);
});
