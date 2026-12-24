import { clipEnd, findClip, makeAsset, makeProject, runCommand, type Project } from '@cutroom/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/p/x/edit', search: '' }, history: {} });
});
vi.mock('../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));
vi.mock('./inspector/section', () => ({ openSection() {} }));
const chosen = vi.hoisted(() => ({ files: [] as string[], asked: [] as string[] }));
vi.mock('../kit', () => ({ pickAssets: async ({ title }: { title: string }) => (chosen.asked.push(title), chosen.files) }));

const { getProject, getSequence, run, select, undo, useProjectStore } = await import('../state/project');
const { currentFrame, seek } = await import('../state/transport');
const { useApp } = await import('../state/app');
const { arrange, askTogether, filesEntry, moveForward, shotHere, showFiles, splitEntry, splitWith } = await import('./splitScreen');

const clip = (id: string) => findClip(getSequence(), id)!.clip;
const span = (id: string) => [clip(id).start, clipEnd(clip(id))];
const names = (ids: readonly string[]) => ids.map((id) => clip(id).name);
const selected = () => useProjectStore.getState().selection;
const messages = () => useApp.getState().toasts.map((t) => t.title);
/** Who has which part, from the first one on. */
const parts = (id: string) => splitWith([id])!.parts.map((p) => p.clip.name);
let [first, second, still] = ['', '', ''];

/** Two shots of four seconds in a row, and a picture after them. */
beforeEach(() => {
  let project: Project = makeProject('Kettle', 'edit');
  const step = (name: string, input: unknown) => {
    const result = runCommand(project, name, input);
    ({ project } = result);
    return result.output as { clipId: string };
  };
  const film = (id: string, duration: number, hasAudio = true) => makeAsset({ id, kind: 'video', name: `${id}.mp4`, duration, width: 1080, height: 1920, fps: 30, hasAudio, status: 'ready' });
  step('add_assets', { assets: [film('talk', 9), film('hands', 6), film('short', 2, false), makeAsset({ id: 'photo', kind: 'image', name: 'photo.jpg', width: 1000, height: 1000, status: 'ready' }), makeAsset({ id: 'song', kind: 'audio', name: 'song.mp3', duration: 30, status: 'ready' })] });
  first = step('add_clip', { assetId: 'talk', from: 0, duration: 4, mode: 'append' }).clipId;
  second = step('add_clip', { assetId: 'hands', from: 0, duration: 4, mode: 'append' }).clipId;
  still = step('add_clip', { assetId: 'photo', duration: 3, mode: 'append' }).clipId;
  useProjectStore.setState({ status: 'ready', project, client: null, history: { past: [], future: [], nextId: 1 }, selection: [], transcripts: { talk: { words: [{ text: 'Hello', start: 1, end: 2 }] } } as never, focus: null, inEditor: true });
  useApp.setState({ toasts: [] });
  Object.assign(chosen, { files: [], asked: [] });
  seek(0);
});

describe('who shares the frame', () => {
  it('is the shot and the one after it when only one was selected', () => {
    arrange([first], { layout: 'stack' });
    expect(parts(first)).toEqual(['talk.mp4', 'hands.mp4']);
    expect([span(first), span(second)]).toEqual([[0, 120], [0, 120]]);
    // The last one has nobody after it, and joins those before it.
    arrange([still], { layout: 'columns' });
    expect(parts(still)).toEqual(['talk.mp4', 'hands.mp4', 'photo.jpg']);
    expect(clip(first).transform.x).toBeLessThan(clip(second).transform.x);
    undo();
    undo();
    arrange([still], { layout: 'columns' });
    expect(parts(still)).toEqual(['hands.mp4', 'photo.jpg']);
  });

  it('is what covers the shot rather than its neighbour, but not a logo over it', () => {
    const over = run('add_clip', { assetId: 'photo', at: 1, duration: 2, role: 'broll' })!.output.clipId;
    arrange([first], { layout: 'stack' });
    expect(parts(over)).toEqual(['talk.mp4', 'photo.jpg']);
    undo();
    run('set_clip', { clipIds: [over], scale: 0.2, x: 0.3, y: -0.3 });
    arrange([first], { layout: 'stack' });
    expect(parts(first)).toEqual(['talk.mp4', 'hands.mp4']);
  });

  it('keeps those selected who were, and comes to them with the playhead', () => {
    select([second, still]);
    seek(230);
    arrange([second, still], { layout: 'stack' });
    expect(names(selected())).toEqual(['hands.mp4', 'photo.jpg']);
    expect(currentFrame()).toBeGreaterThanOrEqual(span(second)[0]!);
    expect(currentFrame()).toBeLessThan(span(second)[1]!);
    // The large one is the lowest from then on, so the photo is another clip now. It stays the one that is selected.
    select([still]);
    moveForward(splitWith([still])!, 1);
    expect(parts(selected()[0]!)).toEqual(['photo.jpg', 'hands.mp4']);
    arrange([selected()[0]!], { layout: 'corner' });
    expect([names(selected()), parts(selected()[0]!)]).toEqual([['photo.jpg'], ['photo.jpg', 'hands.mp4']]);
  });

  it('is offered in the menu where it can be, with the ways apart once they share the frame', () => {
    const labels = (ids: string[]) => {
      const entry = splitEntry(ids);
      return entry && typeof entry === 'object' && 'items' in entry ? entry.items.flatMap((i) => (i && typeof i === 'object' && 'label' in i ? [i.label] : [])) : null;
    };
    expect(labels([first])).toEqual(['Above each other', 'Side by side', 'Small in the corner']);
    expect(labels([first, second, still])).toEqual(['Above each other', 'Side by side', 'In a grid', 'Small in the corner']);
    arrange([first, second], { layout: 'stack' });
    expect(labels([first])).toEqual(['Above each other', 'Side by side', 'Small in the corner', 'One after the other', 'Over each other']);
    const title = run('add_text', { text: 'Only today', at: 0, duration: 2 })!.output.clipId;
    expect(labels([title])).toBeNull();
    run('delete_clips', { clipIds: [first, second], ripple: 'all' });
    expect(labels([still])).toBeNull();
  });
});

describe('files from the library', () => {
  const file = (id: string) => getProject().assets[id]!;

  it('lie beside the shot at the playhead for as long as it lasts, in one step', () => {
    expect(shotHere()?.id).toBe(first);
    showFiles(['hands'], 'columns', shotHere());
    expect(parts(first)).toEqual(['talk.mp4', 'hands.mp4']);
    expect(selected().map(span)).toEqual([[0, 120], [0, 120]]);
    expect(messages()).toEqual(['Only "talk.mp4" is heard.']);
    showFiles(['photo'], undefined, shotHere());
    expect(parts(first)).toEqual(['talk.mp4', 'hands.mp4', 'photo.jpg']);
    undo();
    undo();
    expect(getSequence().tracks.flatMap((t) => t.clips)).toHaveLength(3);
  });

  it('start at the playhead without a shot there, and last as long as somebody talks', () => {
    seek(330);
    expect(shotHere()).toBeNull();
    showFiles(['photo', 'talk'], 'stack');
    expect(names(selected())).toEqual(['photo.jpg', 'talk.mp4']);
    expect(selected().map(span)).toEqual([[330, 600], [330, 600]]);
    // Nobody is known to talk in these, so the shorter one says when it is over.
    seek(600);
    showFiles(['hands', 'short'], 'stack');
    expect(selected().map(span)).toEqual([[600, 660], [600, 660]]);
    seek(660);
    showFiles(['photo', 'photo'], 'stack');
    expect(selected().map(span)).toEqual([[660, 780], [660, 780]]);
  });

  it('are offered for one beside a shot and for two to four together', () => {
    expect(filesEntry([file('hands')])?.label).toBe('Show beside "talk.mp4"');
    expect(filesEntry([file('hands'), file('photo')])?.label).toBe('Show at the same time');
    expect(filesEntry([file('song')])).toBeNull();
    expect(filesEntry(['talk', 'hands', 'short', 'photo', 'talk'].map(file))).toBeNull();
    seek(330);
    expect(filesEntry([file('hands')])).toBeNull();
  });

  it('are asked for when only one shot is there, and not when two are selected', async () => {
    select([first, second]);
    await askTogether('stack');
    expect([chosen.asked, parts(first)]).toEqual([[], ['talk.mp4', 'hands.mp4']]);
    undo();
    select([]);
    chosen.files = ['photo'];
    await askTogether('corner');
    expect([chosen.asked, parts(first)]).toEqual([['What is shown beside "talk.mp4"?'], ['talk.mp4', 'photo.jpg']]);
    select([]);
    seek(330);
    await askTogether();
    expect(messages().at(-1)).toBe('It takes two to share the frame.');
  });
});
