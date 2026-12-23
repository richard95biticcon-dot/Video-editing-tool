import { emptyHistory } from '@cutroom/core';
import { HOOKS } from '@cutroom/core/marketing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/p/x/edit', search: '' }, history: { pushState() {}, replaceState() {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
});
vi.mock('../../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

const { Film } = await import('../../review/testing');
const { api } = await import('../../lib/api');
const { getProject, runByName, useProjectStore } = await import('../../state/project');
const { call } = await import('./toolbox');
type Hands = import('./tool').Hands;

const how = { actor: 'ai' as const, group: 'reply', groupTitle: 'Reading' };
const hands: Hands = {
  signal: new AbortController().signal, how, approve: async () => true, propose: async () => ({ yes: true }), held: () => false, startOver: () => true,
  edit: (name, input, on) => runByName(name, input, { ...how, ...(on ? { on } : {}) }),
};
const read = async (name: string, input: object = {}): Promise<string> => (await call(name, input, hands)).text;

let film = Film.finished();
let [first, second] = ['', ''];
const open = (transcripts: object = film.transcripts) => useProjectStore.setState({ status: 'ready', project: film.project, history: emptyHistory(), transcripts: transcripts as never, selection: [], client: null });
beforeEach(() => {
  film = Film.finished();
  first = film.seq.id;
  film.run('duplicate_sequence', { name: 'Second hook' });
  second = film.seq.id;
  film.run('activate_sequence', { sequenceId: first });
  open();
});

describe('the marketing library', () => {
  it('lists what there is in a line each, and all about what was chosen', async () => {
    const lines = (await read('get_craft', { topic: 'hooks', limit: 5 })).split('\n');
    expect(lines).toHaveLength(6);
    expect(lines.at(-1)).toBe(`5 of ${HOOKS.length}. What to say, show and avoid in one of them: this again with its ids.`);
    expect(lines.join()).not.toContain('Avoid when');
    const ids = lines.slice(0, 2).map((line) => line.split(':')[0]!);
    const chosen = (await read('get_craft', { topic: 'hooks', ids })).split('\n');
    expect(chosen.map((line) => line.split(':')[0])).toEqual(ids);
    for (const line of chosen) expect(line).toMatch(/First frame: .*Avoid when: .*Example: /);
  });

  it('names what there is when an id is wrong', async () => {
    await expect(read('get_craft', { topic: 'shots', ids: ['handheld-nonsense'] })).rejects.toMatchObject({ message: 'None of the shots is called handheld-nonsense.', hint: expect.stringMatching(/^They are: \w/) });
  });
});

it('says which ads are out of date, and of a translation when its original has changed', async () => {
  film = new Film();
  const { scriptId, beats } = film.run('add_script', { title: 'Pans', beats: [{ role: 'hook', vo: 'Stop.', overlay: 'Stop', seconds: 2 }, { role: 'cta', overlay: 'Get the pan', seconds: 2 }] }) as unknown as { scriptId: string; beats: { id: string }[] };
  film.run('build_ads', { scriptIds: [scriptId] });
  const { id } = film.seq;
  film.run('duplicate_sequence', { name: 'In German' });
  film.project = { ...film.project, sequences: { ...film.project.sequences, [film.seq.id]: { ...film.seq, language: 'de' } } };
  const states = async () => { open(); return (await read('get_studio')).split('\n').filter((line) => line.startsWith('var_')).map((line) => line.replace(/^.*own\)/, '')); };
  expect(await states()).toEqual(['', ` TRANSLATION, made from ${id}`]);
  film.run('set_beat', { scriptId, beatId: beats[0]!.id, overlay: 'Stop it' });
  expect(await states()).toEqual([' OUT OF DATE, different by now: script', ` TRANSLATION, made from ${id}`]);
  film.run('renew_ads', { sequenceIds: [id] });
  expect(await states()).toEqual(['', ` TRANSLATION, made from ${id} OUT OF DATE, different by now: script (translate_timeline on that again)`]);
});

it('reads clips of any timeline, and says of one that is gone that it is', async () => {
  const clip = getProject().sequences[second]!.tracks.flatMap((t) => t.clips).find((c) => c.kind === 'text')!;
  const [there, gone] = (await read('get_clip', { clipIds: [clip.id, 'clp_gone'] })).split('\n');
  expect(there).toMatch(new RegExp(`^On ${second}: \\{.*burning`));
  expect(gone).toContain('There is no clip "clp_gone" on any timeline.');
});

describe('what is said', () => {
  it('is read for a stretch, also of a timeline that is not open, with the times of its sentences', async () => {
    const all = await read('get_transcript');
    expect(all).toContain('My pan used to burn every single egg.');
    const part = await read('get_transcript', { sequenceId: second, from: 3.3, to: 7 });
    expect(part).toContain('Then a friend lent me this one for a week.');
    expect(part).not.toContain('My pan used');
    expect(part).not.toContain('halden.com');
    expect(part).toMatch(/\d+\.\d+-\d+\.\d+/);
    expect(await read('get_transcript', { from: 100 })).toContain('Nothing is said there.');
    expect(await read('get_transcript', { assetId: 'talk', from: 100 })).toContain('Nothing is said there.');
  });

  it('is fetched when it was written down but is not in this window yet', async () => {
    open({});
    const fetched = vi.spyOn(api, 'transcript').mockResolvedValue(film.transcripts.talk as never);
    expect(await read('get_transcript', { wordNumbers: true })).toContain('burn');
    expect(fetched).toHaveBeenCalledTimes(1);
  });

  it('is said to be missing when nobody has written it down', async () => {
    film.asset('talk', { hasTranscript: false });
    open({});
    await expect(read('get_transcript', { assetId: 'talk' })).rejects.toMatchObject({ message: expect.stringContaining('has no transcript yet'), hint: 'Make one with transcribe first.' });
  });
});
