import { emptyHistory, makeAsset, makeProject, sequenceDuration, type Sequence } from '@cutroom/core';
import { beforeEach, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  // Just enough of a browser for the parts that listen to the window when they are loaded.
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, document: { hidden: false, addEventListener() {} }, location: { pathname: '/p/x/edit', search: '' }, history: {}, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
});
vi.mock('../../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));
vi.mock('../../studios/ads/media/posters', () => ({ inTurn: (work: () => Promise<void>) => void work(), drawFrame: async (_project: unknown, seq: Sequence, frame: number) => `${seq.name} at ${frame}` }));
const listenTo = vi.fn(async (_asset: { id: string }) => true);
vi.mock('../musicFit', () => ({ listenTo }));

const { getProject, getSequence, run, useProjectStore } = await import('../../state/project');
const { useApp } = await import('../../state/app');
const { candidates, endingOf, hasOthers, onEndCard, openSharing, share, songShort, useSharing } = await import('./sharing');

const PLAIN = { own: false, instead: false };
const named = (name: string): Sequence => Object.values(getProject().sequences).find((s) => s.name === name)!;
const lasts = (name: string): number => sequenceDuration(named(name)) / 30;
const texts = (name: string): string[] => named(name).tracks.flatMap((t) => t.clips).flatMap((c) => c.text?.text ?? []);

/** A new video, opened: four seconds of a photo, and a card of its own colour after it. */
function video(name: string, card?: { seconds: number; line: string }): void {
  run('create_sequence', { name, activate: true });
  run('add_clip', { assetId: 'ast_photo', at: 0, duration: 4, role: 'main' });
  if (!card) return;
  run('add_solid', { color: '#1f3a34', at: 4, duration: card.seconds, role: 'main', mode: 'append' });
  run('add_text', { text: card.line, at: 4, duration: card.seconds });
  run('add_text', { text: 'Shop now', at: 4, duration: card.seconds, preset: 'button', y: 0.2 });
}

beforeEach(() => {
  useProjectStore.setState({ status: 'ready', project: makeProject('Brisk', 'ad'), history: emptyHistory(), selection: [], transcripts: {}, focus: null });
  listenTo.mockClear();
  run('rename_project', { name: 'Brisk' });
  run('set_sequence', { name: 'Empty' });
  run('add_assets', { assets: [makeAsset({ id: 'ast_photo', kind: 'image', name: 'photo.jpg', width: 1080, height: 1920 }), makeAsset({ id: 'ast_song', kind: 'audio', name: 'song.mp3', role: 'music', duration: 8, hasAudio: true })] });
  video('Ad 10', { seconds: 2, line: 'Ten' });
  video('Ad 2', { seconds: 2, line: 'Two' });
  video('Talk');
  video('Ad 1', { seconds: 3, line: 'One' });
  useApp.setState({ toasts: [] });
});

it('knows who else can end like this one, in the order of their names, and why another one cannot', () => {
  expect(hasOthers()).toBe(true);
  openSharing();
  expect(useSharing.getState().fromId).toBe(named('Ad 1').id);
  const all = () => candidates(getProject(), getSequence(), false).map(({ seq, card, why }) => [seq.name, !!card, why]);
  expect(all()).toEqual([['Ad 2', true, null], ['Ad 10', true, null], ['Empty', false, 'It has no shots yet.'], ['Talk', false, null]]);
  // Nothing would be left of a video with only one shot when the card took its place.
  expect(candidates(getProject(), getSequence(), true).find((c) => c.seq.name === 'Talk')!.why).toBe('It has only this one shot.');
});

it('offers it for what lies on the card, and for nothing else', () => {
  const clips = getSequence().tracks.flatMap((t) => t.clips);
  const [photo, ...card] = ['photo.jpg', 'One', 'Shop now'].map((name) => clips.find((c) => c.name === name)!.id);
  expect([onEndCard(card), onEndCard([card[0]!]), onEndCard([photo!, ...card]), onEndCard([])]).toEqual([true, true, false, false]);
});

it('shows how each of them would end without changing anything', async () => {
  const before = getProject();
  const [two, talk, id] = [named('Ad 2'), named('Talk'), named('Ad 1').id];
  expect(await endingOf(before, id, two, null)).toMatchObject({ seconds: 6, notes: [], same: false, song: null });
  expect(await endingOf(before, id, two, PLAIN)).toEqual({ picture: 'Ad 2 at 183', seconds: 7, notes: [], same: false, song: null });
  expect(await endingOf(before, id, talk, PLAIN)).toMatchObject({ seconds: 7 });
  expect(getProject()).toBe(before);
  await share(getSequence(), [two.id], PLAIN, [], []);
  expect(await endingOf(getProject(), id, named('Ad 2'), PLAIN)).toMatchObject({ seconds: 7, same: true });
});

it('puts it into all of them in one step, which the message takes back', async () => {
  const [open, before] = [getSequence().id, getProject()];
  expect(await share(getSequence(), [named('Ad 2').id, named('Ad 10').id, named('Talk').id], PLAIN, [named('Talk').id], [])).toBe(true);
  expect(getSequence().id).toBe(open);
  expect(['Ad 2', 'Ad 10', 'Talk'].map((name) => [lasts(name), texts(name)])).toEqual([[7, ['One', 'Shop now']], [7, ['One', 'Shop now']], [7, ['One', 'Shop now']]]);
  const [told] = useApp.getState().toasts;
  expect(told!.title).toBe('3 videos end with the card of "Ad 1" now.');
  told!.action!.run();
  expect(getProject().sequences).toEqual(before.sequences);
  expect(listenTo).not.toHaveBeenCalled();
});

it('listens to music first that is over before the card is, and once to each song', async () => {
  for (const name of ['Ad 1', 'Ad 2']) {
    run('activate_sequence', { sequenceId: named(name).id });
    run('add_clip', { assetId: 'ast_song', at: 0, from: name === 'Ad 1' ? 2 : 3, to: 8, role: 'music' });
  }
  const [one, two] = [named('Ad 1'), named('Ad 2')];
  expect([songShort(getProject(), one), songShort(getProject(), two)]).toEqual(['ast_song', 'ast_song']);
  await share(one, [two.id], PLAIN, [], ['ast_song']);
  expect(listenTo.mock.calls.map(([asset]) => asset.id)).toEqual(['ast_song']);
  // Nobody has found two places in it that sound alike, so it stays as it is and says so.
  expect(useApp.getState().toasts.at(-1)!.detail).toContain('"Ad 1" and "Ad 2": ');
});
