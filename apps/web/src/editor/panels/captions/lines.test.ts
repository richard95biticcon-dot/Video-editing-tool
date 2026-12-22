import { captionPreset, makeAsset, makeProject, runCommand, type CommandInput, type CommandName, type Project, type Sequence, type Transcript } from '@cutroom/core';
import { expect, it } from 'vitest';
import { captionTrack, emphasised, isSpoken, layAgain, wordsOn } from './lines';

const asset = makeAsset({ id: 'ast_talk', kind: 'video', name: 'Talk.mp4', status: 'ready', duration: 20, width: 1080, height: 1920, hasAudio: true, hasTranscript: true });
const words = 'We put the price up on a Monday. Nobody said a word about it, not one.'.split(' ').map((text, i) => ({ text, start: 1 + i * 0.4, end: 1.35 + i * 0.4 }));
const transcripts = { [asset.id]: { assetId: asset.id, language: 'en', provider: 'test', words } satisfies Transcript };
const edit = <N extends CommandName>(project: Project, name: N, input: CommandInput<N>): Project => runCommand(project, name, input, { transcripts }).project;
const open = (project: Project): Sequence => project.sequences[project.activeSequenceId]!;

const captioned = (): Project => {
  const project = edit(edit(makeProject('P', 'edit'), 'add_assets', { assets: [asset] }), 'add_clip', { assetId: asset.id, at: 2, role: 'main' });
  return edit(project, 'add_captions', { preset: 'clean', emphasize: ['Monday'] });
};

it('reads words where they are on the timeline', () => {
  const seq = open(captioned());
  const read = wordsOn(captionTrack(seq)!, seq.fps);
  expect(read.map((w) => w.text)).toEqual(words.map((w) => w.text));
  expect(read[0]!.start).toBeCloseTo(3, 1);
  expect(read.at(-1)!.end).toBeCloseTo(words.at(-1)!.end + 2, 1);
  expect(emphasised(captionTrack(seq)!.clips)).toEqual(['Monday.']);
});

it('knows captions of what is heard from typed ones, also after a correction', () => {
  const project = captioned();
  const [first] = captionTrack(open(project))!.clips;
  expect(isSpoken(captionTrack(open(edit(project, 'edit_caption', { clipId: first!.id, text: 'We put our prices up on' })))!.clips)).toBe(true);
  expect(isSpoken(captionTrack(open(edit(project, 'write_captions', { lines: [{ text: 'Subimos el precio un lunes.', start: 3, end: 6 }] })))!.clips)).toBe(false);
  expect(isSpoken([])).toBe(false);
});

it('lays a translation out again without losing a word or its place', () => {
  const project = edit(captioned(), 'write_captions', { lines: [{ text: 'Subimos el precio un lunes.', start: 3, end: 6 }, { text: 'Nadie dijo nada.', start: 6, end: 8 }] });
  const seq = open(project);
  const lines = layAgain(wordsOn(captionTrack(seq)!, seq.fps), { ...captionPreset('punch'), maxWords: 2 });
  expect(lines.map((l) => l.text).join(' ')).toBe('Subimos el precio un lunes. Nadie dijo nada.');
  expect(lines.every((l) => l.text.split(' ').length <= 2)).toBe(true);
  expect(lines[0]!.start).toBeCloseTo(3);
  expect(lines.at(-1)!.end).toBeGreaterThanOrEqual(7.9);
  for (let i = 1; i < lines.length; i++) expect(lines[i]!.start).toBeGreaterThanOrEqual(lines[i - 1]!.end - 0.001);
});
