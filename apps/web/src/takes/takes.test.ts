import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, document: { hidden: false, addEventListener() {} }, location: { pathname: '/p/x/edit', search: '' }, history: { pushState() {}, replaceState() {} }, localStorage: { getItem: () => null, setItem() {} } });
});
vi.mock('../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

const { emptyHistory, findClip, makeAsset, makeProject } = await import('@cutroom/core');
const { getProject, getSequence, run, select, useProjectStore } = await import('../state/project');
const { openTakesOfSelection, useTakes, closeTakes } = await import('./store');
const { clipTakes, fileTakes } = await import('./entries');
const { arrange, FOOT, GAP, goalsFor, keptWords, leavesOut, partsIn, SIDE, wholeOf } = await import('./which');

const ai = { provider: 'x', model: 'x/one', capability: 'text-to-video', prompt: 'A cup of coffee' };
const video = (id: string, fields: object = {}) => makeAsset({ id, kind: 'video', name: `${id}.mp4`, duration: 8, width: 1080, height: 1920, status: 'ready', hasAudio: true, createdAt: Number(id.at(-1)), ...fields });
const files = [video('take1', { ai }), video('take2', { ai }), video('take3', { ai }), video('take4', { ai }), video('take5', { ai }), video('other6'), video('busy7', { status: 'processing' }), makeAsset({ id: 'sound8', kind: 'audio', name: 'sound.mp3', duration: 3, status: 'ready', hasAudio: true })];

beforeEach(() => {
  closeTakes();
  const project = makeProject('Test', 'edit', { assets: Object.fromEntries(files.map((f) => [f.id, f])) });
  useProjectStore.setState({ status: 'ready', project, history: emptyHistory(), transcripts: {}, selection: [] });
});
const asset = (id: string) => getProject().assets[id]!;
const place = (assetId: string, more: object = {}): string => run('add_clip', { assetId, at: 0, from: 2, to: 5, ...more })!.output.clipId;
const goals = (ids: string[], clipId: string | null = null) => goalsFor(getSequence(), getProject().assets, ids.map(asset), clipId).map((g) => [g.label, g.clipIds.length]);

describe('what is opened', () => {
  it('shows the clip that is selected with its closest takes, in the order in which they were made', () => {
    const clipId = place('take2');
    select([clipId]);
    openTakesOfSelection(['take4', 'other6']);
    expect(useTakes.getState().open).toEqual({ ids: ['take2', 'take3', 'take4', 'take5'], clipId });
  });

  it('shows what is picked in the library when nothing is selected', () => {
    openTakesOfSelection(['sound8', 'take4', 'busy7', 'other6']);
    expect(useTakes.getState().open).toEqual({ ids: ['take4', 'other6'], clipId: null });
    openTakesOfSelection(['take4']);
    expect(useTakes.getState().open!.ids).toEqual(['take2', 'take3', 'take4', 'take5']);
  });

  it('says in the menus how many there are, and why it cannot', () => {
    const clip = (id: string) => findClip(getSequence(), id)!.clip;
    expect(clipTakes(clip(place('take1')), asset('take1'))).toMatchObject({ label: 'Compare takes (5)', disabled: false });
    expect(clipTakes(clip(place('other6')), asset('other6'))).toMatchObject({ label: 'Compare with another take…', disabled: false });
    expect(clipTakes(clip(place('busy7')), asset('busy7'))).toMatchObject({ disabled: true, why: 'Its file is not ready.' });
    expect(clipTakes(clip(place('sound8')), asset('sound8'))).toBeNull();
    expect(fileTakes([asset('take1'), asset('sound8')])).toMatchObject({ label: 'Compare takes (5)' });
    expect(fileTakes([asset('take1'), asset('other6')])).toMatchObject({ label: 'Compare side by side', disabled: false });
    expect(fileTakes(files.slice(0, 5))).toMatchObject({ disabled: true, why: '4 at once is the most.' });
    expect(fileTakes([asset('other6')])).toBeNull();
  });
});

describe('what happens with the one that is kept', () => {
  it('goes into the clip that was asked about, or into all that show the same', () => {
    const first = place('take1');
    place('take1', { at: 3 });
    expect(goals(['take1', 'take2'], first)).toEqual([['Goes into the clip at 0:00.0', 1], ['Goes into all 2 clips', 2], ['Becomes the favourite', 0]]);
  });

  it('goes into clips that show one of them, and only becomes the favourite when none does', () => {
    place('take1');
    expect(goals(['take1', 'take2'])).toEqual([['Goes into the clip at 0:00.0', 1], ['Becomes the favourite', 0]]);
    // Made for the same shot, so that clip can be chosen too.
    expect(goals(['take2', 'take3'])).toEqual([['Becomes the favourite', 0], ['Goes into the clip at 0:00.0', 1]]);
    expect(goals(['take2', 'other6']).at(0)).toEqual(['Becomes the favourite', 0]);
  });

  it('goes onto the card that asked for it', () => {
    place('take1');
    const card = { name: 'the card', assetId: 'take1', put: () => {} };
    const all = goalsFor(getSequence(), getProject().assets, [asset('take1'), asset('take2')], null, card);
    expect(all.map((g) => g.label)).toEqual(['Goes onto the card', 'Goes into the clip at 0:00.0', 'Becomes the favourite']);
    expect(all[0]!.about).toBe('In place of "take1.mp4".');
    expect(keptWords(asset('take2'), all[0]!, []).text).toBe('"take2.mp4" is on the card now.');
  });

  it('says what became of the others', () => {
    const [favorite] = goalsFor(getSequence(), getProject().assets, [asset('take1')], null);
    run('set_asset', { assetIds: ['take1', 'take3'], favorite: true });
    expect(keptWords(asset('take2'), favorite!, [asset('take1'), asset('take3')])).toEqual({ text: '"take2.mp4" is a favourite now.', detail: '"take1.mp4" and "take3.mp4" no longer are.' });
    expect(keptWords(asset('take2'), { ...favorite!, clipIds: ['a', 'b'] }, [asset('take1')])).toEqual({ text: '"take2.mp4" is in 2 clips now.', detail: 'The other takes stay in your library.' });
  });
});

describe('which part of each', () => {
  it('is what the clip would show', () => {
    const clipId = place('take1');
    const { clip } = findClip(getSequence(), clipId)!;
    const project = getProject();
    const takes = [asset('take1'), asset('take2'), { ...asset('take3'), duration: 2 }];
    const parts = partsIn(clip, takes, project.assets, 30, {});
    expect([...parts.values()]).toEqual([{ from: 2, length: 3 }, { from: 2, length: 3 }, { from: 0, length: 2 }]);
    expect(leavesOut(parts, takes)).toBe(true);
    expect(leavesOut(wholeOf(takes), takes)).toBe(false);
  });

  it('is where the edit puts it', () => {
    const clipId = place('take1', { from: 1, to: 7 });
    useProjectStore.setState((s) => ({ project: { ...s.project!, assets: { ...s.project!.assets, long9: video('long9', { duration: 20 }) } } }));
    const { clip } = findClip(getSequence(), clipId)!;
    for (const id of ['take2', 'long9']) {
      const { from } = partsIn(clip, [asset(id)], getProject().assets, 30, {}).get(id)!;
      run('keep_take', { assetId: id, clipIds: [clipId] });
      expect(findClip(getSequence(), clipId)!.clip.sourceIn).toBeCloseTo(from, 5);
      run('keep_take', { assetId: 'take1', clipIds: [clipId] });
      run('slip_clip', { clipId, by: 1 - findClip(getSequence(), clipId)!.clip.sourceIn });
    }
  });
});

describe('how they are laid out', () => {
  const [tall, wide] = [9 / 16, 16 / 9];
  const room = { width: 1200, height: 620 };
  const inside = (shapes: number[], at = room) => {
    const { columns, beside, sizes } = arrange(shapes, at);
    const rows = Math.ceil(shapes.length / columns);
    const [w, h] = [Math.max(...sizes.map((s) => s.width)) + (beside ? SIDE + GAP : 0), Math.max(...sizes.map((s) => s.height)) + (beside ? 0 : FOOT)];
    expect(columns * w + (columns - 1) * GAP).toBeLessThanOrEqual(at.width);
    expect(rows * h + (rows - 1) * GAP).toBeLessThanOrEqual(at.height);
    return [columns, beside];
  };

  it('makes the pictures as large as there is room', () => {
    expect(inside([tall, tall])).toEqual([2, true]);
    expect(inside([tall, tall, tall])).toEqual([3, false]);
    expect(inside([tall, tall, tall, tall])).toEqual([4, false]);
    expect(inside([wide, wide])).toEqual([2, false]);
    expect(inside([wide, wide, wide, wide])).toEqual([2, true]);
    expect(inside([wide, tall, 1], { width: 1000, height: 420 })[0]).toBe(3);
    expect(arrange([], room).sizes).toEqual([]);
    expect(arrange([wide], { width: 0, height: 0 }).sizes[0]!.width).toBeGreaterThanOrEqual(0);
  });
});
