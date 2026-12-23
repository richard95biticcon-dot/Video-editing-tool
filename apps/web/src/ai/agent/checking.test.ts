import { emptyHistory } from '@cutroom/core';
import { beforeEach, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/p/x/edit', search: '' }, history: { pushState() {}, replaceState() {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
});
vi.mock('../../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

const { Film } = await import('../../review/testing');
const { getProject, runByName, undo, useProjectStore } = await import('../../state/project');
const { call } = await import('./toolbox');
type Hands = import('./tool').Hands;

const how = { actor: 'ai' as const, group: 'reply', groupTitle: 'Check' };
const hands: Hands = {
  signal: new AbortController().signal, how, approve: async () => true, propose: async () => ({ yes: true }), held: () => false, startOver: () => true,
  edit: (name, input, on) => runByName(name, input, { ...how, ...(on ? { on } : {}) }),
};
const check = (input: object = {}) => call('check_video', input, hands);
const solo = (sequenceId: string) => getProject().sequences[sequenceId]!.tracks.some((t) => t.solo);

/** One that is fine, and two on which somebody listened to the music alone and forgot it. The good one is open. */
let [good, first, second] = ['', '', ''];
beforeEach(() => {
  const film = Film.finished();
  good = film.seq.id;
  film.run('duplicate_sequence', { name: 'First' });
  first = film.seq.id;
  film.run('set_track', { trackId: film.track('music').id, solo: true });
  film.run('duplicate_sequence', { name: 'Second' });
  second = film.seq.id;
  film.run('activate_sequence', { sequenceId: good });
  useProjectStore.setState({ status: 'ready', project: film.project, history: emptyHistory(), transcripts: film.transcripts as never, selection: [], client: null });
});

it('says once what is wrong with several videos in the same way, and which are fine', async () => {
  expect((await check()).text).toBe('Nothing to complain about.');
  const { text } = await check({ sequenceIds: [first, good, second] });
  expect(text.match(/\[solo\]/g)).toHaveLength(1);
  expect(text).toContain(`[solo] Problem in ${first}, ${second}: Solo is still on.`);
  expect(text).toContain(`Nothing to complain about in ${good}.`);
  expect((await check({ sequenceIds: [first, second] })).text).toMatch(/^\[solo\] Problem in all 2: Solo is still on\./);
});

it('says it once too when every video has the same fault with a file of its own', async () => {
  const { project } = useProjectStore.getState();
  const rights = { source: 'ElevenLabs', limits: 'Commercial use needs a paid plan' };
  const song = { ...project!.assets.music!, rights };
  useProjectStore.setState({ project: { ...project!, assets: { ...project!.assets, music: song, other: { ...song, id: 'other', name: 'other.mp3' } } } });
  const music = getProject().sequences[second]!.tracks.find((t) => t.role === 'music')!.clips[0]!;
  runByName('replace_media', { clipIds: [music.id], assetId: 'other' }, { ...how, on: second });
  const { text } = await check({ sequenceIds: [first, second] });
  expect(text).toContain('[limited:music, limited:other] Tip in all 2: Media with limits. "music.mp3" is marked "Commercial use needs a paid plan". Check that this video keeps to it. In the others it is about other files.');
});

it('repairs a video that is not open where it is, and leads the person there', async () => {
  const answer = await check({ sequenceIds: [second], repair: ['solo'] });
  expect([solo(first), solo(second)]).toEqual([true, false]);
  expect(getProject().activeSequenceId).toBe(good);
  expect(answer.text).toMatch(/^\[solo\] repaired: .+\.\n\nStill there:\nNothing to complain about\.$/);
  expect(answer.sequenceId).toBe(second);
  undo();
  expect(solo(second)).toBe(true);
});

it('repairs the same in all of them for one name', async () => {
  const { text } = await check({ sequenceIds: [good, first, second], repair: ['solo'] });
  expect([solo(first), solo(second)]).toEqual([false, false]);
  expect(text).toMatch(/^\[solo\] repaired on 2: /);
});

it('tells a finding that is gone from one it cannot repair', async () => {
  const title = getProject().sequences[good]!.tracks.flatMap((t) => t.clips).find((c) => c.text?.text.includes('burning'))!;
  runByName('set_text', { clipIds: [title.id], text: 'Every single morning for years on end all of my eggs burned onto this pan' }, how);
  const { text } = await check({ repair: ['long-hook', 'solo'] });
  expect(text).toContain('[long-hook] has no ready repair. Do it with the other tools.');
  expect(text).toContain('[solo] is not there (any more).');
  await expect(check({ sequenceIds: ['seq_gone'] })).rejects.toThrow('There is no sequence "seq_gone".');
});
