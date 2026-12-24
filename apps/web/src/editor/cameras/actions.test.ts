import { clipEnd, exactFps, findClip, makeProject, runCommand, type Clip } from '@cutroom/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Editor } from '../../../../../packages/core/src/commands/testing';
import { moment, three } from '../../../../../packages/core/src/commands/testingTalk';
import type { MenuEntry } from '../../ui';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/p/x/edit', search: '' }, history: { pushState() {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
});
vi.mock('../../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));
vi.mock('../../kit', () => ({}));
vi.mock('../inspector/section', () => ({ openSection() {} }));
const framed = vi.hoisted(() => [] as string[][]);
vi.mock('./later', () => ({ frameLater: (ids: string[]) => framed.push(ids) }));

const { useApp } = await import('../../state/app');
const { getProject, getSequence, run, select, undo, useProjectStore } = await import('../../state/project');
const { seek } = await import('../../state/transport');
const { frameWith, hideCamera, offerCamera, recordingEntries, showBeside, showCamera } = await import('./actions');
const { areCameras, recorderBeside, showFiles, splitEntry, splitWith } = await import('../splitScreen');

const clip = (id: string): Clip => findClip(getSequence(), id)!.clip;
const main = (): Clip[] => getSequence().tracks.find((t) => t.role === 'main')!.clips;
const seen = (shot: Clip) => frameWith(shot).map((c) => c.assetId);
const selected = () => useProjectStore.getState().selection.map((id) => clip(id).assetId);
const heard = () => getSequence().tracks.filter((t) => t.kind === 'audio').flatMap((t) => t.clips.map((c) => [c.assetId, c.start, c.duration]));
const labels = (entry: MenuEntry): string[] => (entry && entry !== 'line' && 'items' in entry ? entry.items.flatMap((e) => (e && e !== 'line' && 'label' in e ? [e.label] : [])) : []);
/** Every part of a frame shows the same moment of the talk. */
const together = (shot: Clip): boolean => {
  const at = { seq: getSequence() } as Editor;
  const [first, ...others] = frameWith(shot).map((c) => moment(at, c, shot.start));
  return others.length > 0 && others.every((other) => Math.abs(other - first!) < 1 / 30);
};
const open = (project = three([{ assetId: 'left', start: 30, end: 34 }, { assetId: 'right', start: 34, end: 38 }]).project) => {
  useProjectStore.setState({ status: 'ready', project, client: null, history: { past: [], future: [], nextId: 1 }, selection: [], transcripts: {}, focus: null, inEditor: true } as never);
  framed.length = 0;
  seek(0);
};
beforeEach(() => open());

describe('a camera beside another', () => {
  it('shows the same moment, leaves the sound alone, and keeps the shot selected that was', () => {
    const [shot, before] = [main()[0]!, heard()];
    select([shot.id]);
    showBeside('right', [shot.id]);
    expect(seen(main()[0]!)).toEqual(['left', 'right']);
    expect([together(main()[0]!), heard(), selected()]).toEqual([true, before, ['left']]);
    // Nobody has looked for faces on either of them.
    expect(framed[0]).toHaveLength(2);
    undo();
    expect(seen(main()[0]!)).toEqual(['left']);
  });

  it('comes from the playhead on where that is asked for', () => {
    showBeside('wide', [main()[0]!.id], 60);
    expect(main().map((c) => [c.start, clipEnd(c), seen(c).join(' ')])).toEqual([[0, 60, 'left'], [60, 120, 'left wide'], [120, 240, 'right']]);
  });

  it('is taken out again, and the other one fills the frame', () => {
    showBeside('right', [main()[0]!.id]);
    select([main()[0]!.id]);
    hideCamera('left', frameWith(main()[0]!).map((c) => c.id));
    expect([seen(main()[0]!), selected()]).toEqual([['right'], ['right']]);
  });

  it('makes way for one that is to be seen alone, where all of the frame was meant', () => {
    showBeside('right', [main()[0]!.id]);
    showCamera('wide', frameWith(main()[0]!).map((c) => c.id));
    expect(seen(main()[0]!)).toEqual(['wide']);
  });
});

describe('the menu of a shot', () => {
  const cameras = (shot: Clip) => labels(recordingEntries(shot, [shot.id]).find((e) => e && e !== 'line' && 'label' in e && e.label === 'Cameras'));

  it('offers the others in its place, beside it, and alone', () => {
    seek(0);
    expect(cameras(main()[0]!)).toEqual(['Show left.mp4', 'Show right.mp4', 'Show wide.mp4', 'Show right.mp4 beside it', 'Show wide.mp4 beside it', 'Cut between these cameras…']);
    showBeside('right', [main()[0]!.id]);
    expect(cameras(main()[0]!).slice(3, -1)).toEqual(['Show wide.mp4 beside it', 'Only left.mp4', 'Only right.mp4']);
  });

  it('does not offer to show two views of one moment after each other', () => {
    showBeside('right', [main()[0]!.id]);
    const entry = splitEntry(frameWith(main()[0]!).map((c) => c.id));
    expect(labels(entry)).toContain('Over each other');
    expect(labels(entry)).not.toContain('One after the other');
  });
});

it('one recorder is heard for all cameras of a frame', () => {
  showBeside('right', [main()[0]!.id]);
  const split = splitWith([main()[0]!.id])!;
  expect([areCameras(split), recorderBeside(split).map((c) => c.assetId)]).toEqual([true, ['anna']]);
});

describe('after something was cut out', () => {
  const told = () => useApp.getState().toasts;
  /** One long shot of one camera, and what is said about it once this much is gone. */
  const without = (start: number, end: number) => {
    open(three([{ assetId: 'left', start: 20, end: 60 }]).project);
    run('delete_ranges', { ranges: [{ start, end }] });
    useApp.setState({ toasts: [] });
    offerCamera(start);
  };

  it('offers another camera where the picture jumps, and shows it there for a moment', () => {
    without(10, 14);
    expect(told().map((t) => t.title)).toEqual(['The picture jumps where the words were.']);
    told()[0]!.action!.run();
    expect(main().map((c) => c.assetId)).toEqual(['left', 'right', 'left']);
    expect([main()[1]!.start, told().at(-1)!.title]).toEqual([300, '1 jump hidden with another camera.']);
    undo();
    expect(main().map((c) => c.assetId)).toEqual(['left', 'left']);
  });

  it('offers it at a line of the same camera that is said earlier in the talk', () => {
    without(10, 14);
    run('move_clips', { clipIds: [main()[1]!.id], to: 0, mode: 'insert' });
    const cut = main()[1]!.start / 30;
    useApp.setState({ toasts: [] });
    offerCamera(cut, cut + 2, 'The picture jumps at the new line.');
    expect(told().map((t) => t.title)).toEqual(['The picture jumps at the new line.']);
    told()[0]!.action!.run();
    expect(main().map((c) => c.assetId)).toEqual(['left', 'right', 'left']);
  });

  it('says nothing of a breath, of the beginning, or where the picture changes anyway', () => {
    without(10, 10.6);
    expect(told()).toEqual([]);
    without(0, 4);
    expect(told()).toEqual([]);
    open();
    run('delete_ranges', { ranges: [{ start: 3, end: 5 }] });
    useApp.setState({ toasts: [] });
    offerCamera(3);
    expect(told()).toEqual([]);
  });

  it('says nothing of a jump that somebody hid before', () => {
    without(10, 14);
    run('smooth_jumps', {});
    useApp.setState({ toasts: [] });
    offerCamera(10);
    expect(told()).toEqual([]);
  });
});

describe('files of one event', () => {
  it('show the moment of the shot beside it, whenever they were switched on', () => {
    const [shot, before] = [main()[0]!, heard()];
    showFiles(['right'], 'stack', shot);
    expect([seen(main()[0]!), together(main()[0]!)]).toEqual([['left', 'right'], true]);
    expect(splitWith([main()[0]!.id])!.look!.layout).toBe('stack');
    expect(heard()).toEqual(before);
  });

  it('begin together where all of them ran, and the first is heard', () => {
    const { project } = runCommand(getProject(), 'create_sequence', { name: 'Two of them', aspect: '16:9' });
    open(project);
    showFiles(['left', 'right'], undefined);
    const shot = main()[0]!;
    expect([seen(shot), together(shot)]).toEqual([['left', 'right'], true]);
    // "left" had run for four seconds when "right" was switched on, and both ran for a minute.
    expect([shot.sourceIn, shot.duration / exactFps(getSequence().fps)].map((n) => Math.round(n))).toEqual([4, 56]);
    expect(frameWith(shot).map((c) => c.audio.muted)).toEqual([false, true]);
  });

  it('are laid side by side as they are where nothing says that they belong together', () => {
    const { assets } = getProject();
    const project = { ...makeProject('New', 'edit'), assets };
    open(project);
    showFiles(['left', 'right'], undefined);
    expect(frameWith(main()[0]!).map((c) => c.sourceIn)).toEqual([0, 0]);
  });
});
