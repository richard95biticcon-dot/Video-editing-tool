import { makeAsset, makeProject, runCommand, type Asset, type Project } from '@cutroom/core';
import { expect, it } from 'vitest';
import { isSpoken, lastsFor, longerBy, otherTakes, saidNow, stretchTo } from './swap';

const film = (id: string, more: Partial<Asset> = {}): Asset => makeAsset({ id, kind: 'video', name: `${id}.mov`, duration: 20, width: 1080, height: 1920, fps: 30, hasAudio: true, hasTranscript: true, status: 'ready', binId: 'lena', ...more });
/** One that nobody has listened to. */
const neverRead = (id: string, more: Partial<Asset> = {}): Asset => {
  const { hasTranscript: _hasTranscript, ...asset } = film(id, more);
  return asset;
};
const said = (assetId: string, text: string) => ({ assetId, language: 'en', provider: 'test', words: text.split(' ').map((word, i) => ({ text: word, start: 1 + i * 0.5, end: 1.4 + i * 0.5 })) });
const transcripts = { one: said('one', 'I drink four coffees. Every day.'), two: said('two', 'My barista hates this can.') };

function withClip(assetId: string, more: Asset[] = []): { project: Project; clipId: string } {
  const project = makeProject('Test', 'edit');
  const assets = Object.fromEntries([film('two'), film('one'), film('kitchen', { role: 'broll', hasTranscript: false }), ...more].map((a) => [a.id, a]));
  const made = runCommand({ ...project, assets }, 'add_clip', { assetId, from: 0.9, to: 3.1 }, { transcripts });
  return { project: made.project, clipId: (made.output as { clipId: string }).clipId };
}
const open = (project: Project) => project.sequences[project.activeSequenceId]!;

it('knows what is said in a clip now, and that nobody speaks in footage', () => {
  const { project, clipId } = withClip('one');
  const now = saidNow(project, open(project), transcripts, [clipId])!;
  expect(now.text).toBe('I drink four coffees.');
  expect([...now.words]).toEqual([0, 1, 2, 3]);
  expect(now.seconds).toBeCloseTo(2.2, 1);
  expect(isSpoken(project, open(project), [clipId])).toBe(true);
  const other = withClip('kitchen');
  expect(isSpoken(other.project, open(other.project), [other.clipId])).toBe(false);
});

it('offers the other takes of the same folder first, and names those nobody has read', () => {
  const { project } = withClip('one', [film('alone', { binId: 'max' }), neverRead('three'), film('wind', { hasTranscript: false }), neverRead('far', { binId: 'max' })]);
  const { read, unread } = otherTakes(project, { assetId: 'one', seen: true });
  expect(read.map((a) => a.id)).toEqual(['one', 'two', 'alone']);
  expect(unread.map((a) => a.id)).toEqual(['three']);
});

it('leaves out the cameras beside a recorder, and voices without a picture where the line is seen', () => {
  const voice = (id: string) => ({ ...film(id), kind: 'audio' as const, name: `${id}.wav`, width: 0, height: 0 });
  const { project: made, clipId } = withClip('one', [voice('recorder'), neverRead('camera'), voice('voiceover')]);
  const project: Project = { ...made, together: [{ id: 'evt', recordings: [{ assetId: 'recorder', at: 0, pace: 1 }, { assetId: 'camera', at: 1, pace: 1 }] }] };
  const now = saidNow(project, open(project), transcripts, [clipId])!;
  expect(now.seen).toBe(true);
  const { read, unread, unseen } = otherTakes(project, now);
  expect([read, unread, unseen].map((list) => list.map((a) => a.id).sort())).toEqual([['one', 'recorder', 'two'], [], ['voiceover']]);
  expect(otherTakes(project, { ...now, seen: false }).read.map((a) => a.id).sort()).toEqual(['one', 'recorder', 'two', 'voiceover']);
});

it('takes several lines of one recording, and says how long they last', () => {
  const [first, second] = [{ assetId: 'one', from: 0, to: 3 }, { assetId: 'one', from: 4, to: 5 }];
  expect(stretchTo(second, first)).toEqual({ assetId: 'one', from: 0, to: 5 });
  expect(stretchTo({ assetId: 'two', from: 0, to: 4 }, first)).toEqual(first);
  const { project } = withClip('one');
  // From the first word to the last, a breath before and a longer one behind.
  expect(lastsFor(project, transcripts, first, 1)).toBeCloseTo(1.9 + 0.08 + 0.1, 5);
  expect(lastsFor(project, transcripts, first, 2)).toBeCloseTo(1.04, 5);
  expect([longerBy(3.4, 2.5), longerBy(2, 2.52), longerBy(2.51, 2.5)]).toEqual(['0.9 s longer', '0.5 s shorter', 'as long as before']);
});
