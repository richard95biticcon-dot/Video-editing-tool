/** The app's own edits, called the way Claude calls them: not always by the letter, and not always on the timeline that is open. */
import { emptyHistory, makeProject, type ClipCandidate, type Project } from '@cutroom/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

const findFaces = vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/p/x/edit', search: '' }, history: { pushState() {}, replaceState() {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
  return vi.fn();
});
vi.mock('../../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));
vi.mock('../../local', async (original) => ({ ...(await original<object>()), findFaces }));

const { Film } = await import('../../review/testing');
const { api } = await import('../../lib/api');
const { getProject, runByName, undo, useProjectStore } = await import('../../state/project');
const { meant } = await import('./edits');
const { call, titleOf } = await import('./toolbox');
type Hands = import('./tool').Hands;
interface Failure {
  message: string;
  hint?: string;
}

const how = { actor: 'ai' as const, group: 'reply', groupTitle: 'Titles' };
const hands: Hands = {
  signal: new AbortController().signal, how, approve: async () => true, propose: async () => ({ yes: true }), held: () => false, startOver: () => true,
  edit: (name, input, on) => runByName(name, input, { ...how, ...(on ? { on } : {}) }),
};
const failing = (name: string, input: unknown): Promise<Failure> => call(name, input, hands).then(() => { throw new Error('It worked.'); }, (error: Failure) => error);

let film = Film.finished();
let [first, second] = ['', ''];
const open = (project: Project, transcripts: object = film.transcripts) => useProjectStore.setState({ status: 'ready', project, history: emptyHistory(), transcripts: transcripts as never, selection: [], client: null });
const clipsOf = (sequenceId: string) => getProject().sequences[sequenceId]!.tracks.flatMap((t) => t.clips);
const titleIn = (sequenceId: string) => clipsOf(sequenceId).find((c) => c.kind === 'text')!;
const captionsOf = (sequenceId: string) => getProject().sequences[sequenceId]!.tracks.find((t) => t.role === 'captions');

beforeEach(() => {
  film = Film.finished();
  first = film.seq.id;
  film.run('duplicate_sequence', { name: 'Second hook' });
  second = film.seq.id;
  film.run('activate_sequence', { sequenceId: first });
  open(film.project);
});

describe('what is nearly right', () => {
  const schema = z.object({ clipIds: z.array(z.string()), at: z.number().optional(), note: z.string().optional() });
  it('is taken as it can only be meant', () => {
    expect(meant(schema, { clipId: 'clp_a' })).toEqual({ clipIds: ['clp_a'] });
    expect(meant(schema, { clipIds: 'clp_a' })).toEqual({ clipIds: ['clp_a'] });
    expect(meant(schema, { clipIds: '["clp_a","clp_b"]', at: 2 })).toEqual({ clipIds: ['clp_a', 'clp_b'], at: 2 });
    expect(meant(z.object({ clipId: z.string() }), { clipIds: ['clp_a'] })).toEqual({ clipId: 'clp_a' });
    expect(meant(schema, '{"clipIds":["clp_a"]}')).toEqual({ clipIds: ['clp_a'] });
    // A text that looks like a list is still a text where one is wanted.
    expect(meant(schema, { note: '[sigh] Fine.', clipIds: [] })).toEqual({ note: '[sigh] Fine.', clipIds: [] });
  });

  it('stays as it is when it could mean several things', () => {
    expect(meant(z.object({ clipId: z.string() }), { clipIds: ['clp_a', 'clp_b'] })).toEqual({ clipIds: ['clp_a', 'clp_b'] });
    expect(meant(schema, { clipId: 'clp_a', clipIds: ['clp_b'] })).toEqual({ clipId: 'clp_a', clipIds: ['clp_b'] });
    expect(meant(schema, null)).toEqual({});
  });

  it('works for edits and for the other tools, and has the same title', async () => {
    const { id } = titleIn(first);
    await call('set_text', { clipId: id, text: 'No more eggs' }, hands);
    expect(titleIn(first).text!.text).toBe('No more eggs');
    expect((await call('get_clip', { clipId: id }, hands)).text).toContain('No more eggs');
    expect(titleOf('get_clip', { clipId: id })).toBe('Reading a clip');
  });

  it('is refused with what the tool takes when it cannot be guessed', async () => {
    const { message, hint = '' } = await failing('set_text', { clipIds: [titleIn(first).id], words: 'Hello' });
    expect(`${message} ${hint}`).toMatch(/"words"[\s\S]*text/);
  });
});

describe('an edit of clips', () => {
  it('works on the timeline that holds them, without opening it', async () => {
    const answer = await call('set_text', { clipIds: [titleIn(second).id], text: 'No more eggs' }, hands);
    expect([titleIn(first).text!.text, titleIn(second).text!.text]).toEqual(['My eggs kept *burning*', 'No more eggs']);
    expect(getProject().activeSequenceId).toBe(first);
    expect(answer).toMatchObject({ sequenceId: second, clipIds: [titleIn(second).id] });
    expect(answer.text).toContain(`On ${second} "Second hook", which is not open:`);
    undo();
    expect(titleIn(second).text!.text).toBe('My eggs kept *burning*');
  });

  it('is made on each of several timelines that hold them, in one call and one step', async () => {
    const [a, b] = [titleIn(first).id, titleIn(second).id];
    const { text } = await call('set_text', { clipIds: [b, a], text: 'No more eggs' }, hands);
    expect([titleIn(first).text!.text, titleIn(second).text!.text]).toEqual(['No more eggs', 'No more eggs']);
    expect(text.split('\n')).toEqual([`${first} ${JSON.stringify(getProject().sequences[first]!.name)}: {"changed":["${a}"]}`, `${second} "Second hook": {"changed":["${b}"]}`]);
    expect(getProject().activeSequenceId).toBe(first);
    undo();
    expect([titleIn(first).text!.text, titleIn(second).text!.text]).not.toContain('No more eggs');
    // An id that is nowhere is a mistake, and nobody knows on which timeline.
    expect((await failing('set_text', { clipIds: [a, 'clp_gone', b], text: 'No more eggs' })).message).toMatch(/^Nothing was changed\. .*clp_gone/);
    expect(titleIn(first).text!.text).toBe('My eggs kept *burning*');
  });

  it('says how to divide it when it names more than a list of clips', async () => {
    const [a, b] = [titleIn(first).id, titleIn(second).id];
    const track = getProject().sequences[first]!.tracks.find((t) => t.role === 'overlay')!.id;
    const { message, hint } = await failing('move_clips', { clipIds: [a, b], trackId: track, by: 1 });
    expect(message).toContain('on several timelines');
    expect(hint).toBe(`Make one call for each: ${track}, ${a} on ${first}; ${b} on ${second}.`);
  });

  it('finds out for free what the button would find out before', async () => {
    // The words are written on the server, but this window has not fetched them yet.
    const words = vi.spyOn(api, 'transcript').mockResolvedValue(film.transcripts.talk as never);
    film.run('remove_track', { trackId: film.track('captions').id });
    open(film.project, {});
    await call('add_captions', { preset: 'punch' }, hands);
    expect(words).toHaveBeenCalledTimes(1);
    expect(captionsOf(first)!.clips.length).toBeGreaterThan(3);
  });

  it('is made all the same when that cannot be found out', async () => {
    vi.spyOn(api, 'transcript').mockRejectedValue(new Error('offline'));
    film.run('remove_track', { trackId: film.track('captions').id });
    open(film.project, {});
    // It is the edit that says what is missing.
    expect((await failing('add_captions', { preset: 'punch' })).message).not.toContain('offline');
  });

});

describe('making clips', () => {
  const moment: ClipCandidate = { id: 'cnd_1', assetId: 'talk', start: 1, end: 9, title: 'Eggs', headline: 'My eggs', hookLine: '', why: '', score: 80, scores: {}, warnings: [], opening: null, status: 'kept', sequenceId: null, origin: 'ai' };
  beforeEach(() => {
    const clips = new Film('clip');
    open({ ...clips.project, clip: { ...clips.project.clip, sourceAssetId: 'talk', candidates: [moment], step: 'moments' } }, clips.transcripts);
    vi.spyOn(api, 'analyze').mockRejectedValue(new Error('offline'));
    findFaces.mockReset().mockRejectedValue(new Error('offline'));
  });

  it('shows the results in the studio afterwards, as the button does', async () => {
    await call('build_clips', { candidateIds: ['cnd_1'] }, hands);
    expect(getProject().clip.step).toBe('review');
  });

  it('reads the moments that are made when none is named', async () => {
    await call('build_clips', {}, hands);
    expect(findFaces.mock.calls.map(([asset]) => asset.id)).toEqual(['talk']);
    expect(getProject().clip.candidates[0]!.status).toBe('made');
  });

  it('looks for faces first, and again where a clip reaches after its moment was moved', async () => {
    const looked = (start: number, end: number) => expect(findFaces.mock.calls.map(([asset, , parts]) => [asset.id, parts])).toEqual([['talk', [{ start: expect.closeTo(start, 0), end: expect.closeTo(end, 0) }]]]);
    await call('build_clips', { candidateIds: ['cnd_1'] }, hands);
    looked(0, 10);
    findFaces.mockClear();
    await call('set_candidate', { candidateId: 'cnd_1', start: 14, end: 22 }, hands);
    await call('renew_clips', { sequenceIds: [getProject().clip.candidates[0]!.sequenceId] }, hands);
    looked(13, 23);
  });
});

describe('edits of several sequences', () => {
  const colour = (sequenceId: string) => captionsOf(sequenceId)?.captionStyle?.activeColor;
  const edits = [{ name: 'set_caption_style', input: { style: { activeColor: '#ff0055' } } }];

  it('are made on each of them in one call and one step, with a line for each', async () => {
    const { text } = await call('edit_sequences', { sequenceIds: [first, second, first], edits }, hands);
    expect([colour(first), colour(second)]).toEqual(['#ff0055', '#ff0055']);
    expect(text.split('\n').map((line) => line.slice(0, line.indexOf(':')))).toEqual([expect.stringContaining(first), `${second} "Second hook"`]);
    expect(getProject().activeSequenceId).toBe(first);
    undo();
    expect([colour(first), colour(second)]).not.toContain('#ff0055');
  });

  it('go on when one of them does not take it, and say which', async () => {
    film.run('activate_sequence', { sequenceId: second });
    film.run('remove_track', { trackId: film.track('captions').id });
    open(film.project);
    const { text } = await call('edit_sequences', { sequenceIds: [second, first], edits }, hands);
    expect(colour(first)).toBe('#ff0055');
    expect(text.split('\n')[0]).toMatch(new RegExp(`^${second} .*set_caption_style failed: `));
  });

  it('are refused when nothing would come of it', async () => {
    expect((await failing('edit_sequences', { sequenceIds: [first], edits: [{ name: 'set_text', input: { clipIds: [titleIn(second).id], text: 'x' } }] })).message).toContain('Nothing was changed.');
    expect(await failing('edit_sequences', { sequenceIds: ['seq_gone'], edits })).toMatchObject({ message: 'There is no sequence "seq_gone".', hint: expect.stringContaining(second) });
    expect((await failing('edit_sequences', { sequenceIds: [first], edits: [{ name: 'generate', input: {} }] })).message).toBe('"generate" is none of the edits of a timeline.');
    // What is wrong with an input is wrong everywhere, so it is said once and before anything is changed.
    const wrong = await failing('edit_sequences', { sequenceIds: [first, second], edits: [...edits, { name: 'set_pace', input: { quickly: true } }] });
    expect(`${wrong.message} ${wrong.hint}`).toContain('quickly');
    expect(colour(first)).not.toBe('#ff0055');
  });
});

it('knows an empty project from one without a clip', async () => {
  open(makeProject('New', 'edit'), {});
  expect((await failing('set_text', { clipIds: ['clp_gone'], text: 'x' })).message).toContain('clp_gone');
});
