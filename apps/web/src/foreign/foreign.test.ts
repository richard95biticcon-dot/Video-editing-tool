import { makeAsset, makeProject, readTimelines, runCommand, writeTimeline, type Asset, type ForeignMedia, type OpenedTimelines, type TimelineFile } from '@cutroom/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/p/x/edit', search: '' }, history: { pushState() {}, replaceState() {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
});
vi.mock('../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

const { api, ApiFailure } = await import('../lib/api');
const { getProject, undo, useProjectStore } = await import('../state/project');
const { importFiles } = await import('../state/uploads');
const { foundIn, inFolder, linkFiles, putInPlace, whereTheyWere } = await import('./finding');
const { anotherCut, inputOf, lostAsText, newsIn, outcomeOf, placesOf, whereabouts } = await import('./outcome');
const { missingFiles, nextTimeline, openTimelines, timelineIn, useForeign } = await import('./store');
const { foreignTools } = await import('../ai/agent/foreign');
const { toolbox } = await import('../ai/agent/toolbox');

const time = (value: number) => ({ OTIO_SCHEMA: 'RationalTime.1', rate: 25, value });
const span = (start: number, duration: number) => ({ OTIO_SCHEMA: 'TimeRange.1', start_time: time(start), duration: time(duration) });
const shot = (url: string, seconds: number) => ({
  OTIO_SCHEMA: 'Clip.1', name: url.split('/').at(-1), source_range: span(0, 50),
  media_reference: { OTIO_SCHEMA: 'ExternalReference.1', target_url: url, available_range: span(0, seconds * 25) },
});
const timeline = (name: string, ...shots: object[]) => ({ OTIO_SCHEMA: 'Timeline.1', name, tracks: { OTIO_SCHEMA: 'Stack.1', children: [{ OTIO_SCHEMA: 'Track.1', kind: 'Video', name: 'V', children: shots }] } });
const CUT = { name: 'Cut.otio', text: JSON.stringify(timeline('Cut', shot('/old/one.mov', 10), shot('/old/two.mov', 20), shot('/old/three.mov', 30))) };
const EDL = { name: 'List.edl', text: 'TITLE: List\nFCM: NON-DROP FRAME\n\n001  AX  V  C  00:00:10:00 00:00:12:00 01:00:00:00 01:00:02:00\n* FROM CLIP NAME: one.mov\n' };

const video = (id: string, name: string, duration: number, more: Partial<Asset> = {}): Asset => makeAsset({ id, kind: 'video', name, duration, width: 1920, height: 1080, hasAudio: true, ...more });
const media = (): ForeignMedia[] => readTimelines(CUT.name, CUT.text).media;
const keyOf = (name: string): string => media().find((m) => m.name === name)!.key;
/** Files that lie on this computer, by their paths. */
let disk: Record<string, Asset> = {};

const { signal } = new AbortController();
const call = async (name: string, input: unknown): Promise<string> => {
  const found = foreignTools.find((t) => t.name === name)!;
  const how = { strict: true, actor: 'ai' as const, group: 'reply', groupTitle: 'Reply' };
  const edit = (command: string, given: unknown) => {
    const { project, output, notes } = runCommand(getProject(), command, given);
    useProjectStore.setState({ project });
    return { output, notes };
  };
  const answer = await found.run(found.input.parse(input), { signal, how, edit } as never);
  return typeof answer === 'string' ? answer : answer.text;
};

beforeEach(() => {
  useProjectStore.setState({ status: 'ready', project: makeProject('Test', 'edit', { assets: { ast_one: video('ast_one', 'one.mov', 10) } }), client: null, selection: [] });
  useForeign.setState({ waiting: [], done: 0, finding: false });
  disk = { '/old/two.mov': video('ast_two', 'two.mov', 20), '/new/deep/three.mov': video('ast_three', 'three.mov', 30) };
  vi.spyOn(api, 'lookFor').mockImplementation(async (_, { paths = [], folder, names = [] }) => {
    const all = Object.keys(disk).map((path) => ({ name: path.split('/').at(-1)!, path }));
    return { files: folder ? all.filter((f) => f.path.startsWith(`${folder}/`) && names.includes(f.name)) : all.filter((f) => paths.includes(f.path)) };
  });
  vi.spyOn(api, 'linkPath').mockImplementation(async (_, path, into) => {
    if (path === `/x/${CUT.name}`) return { assets: [], bins: [], skipped: [], timelines: [{ ...CUT, path }] };
    if (!disk[path]) throw new ApiFailure('not_found', `There is nothing at ${path}.`, 'Check the path.', 404);
    const bin = into ? [{ id: 'bin_into', name: into, parentId: null }] : [];
    return { assets: [{ ...disk[path], linkedPath: path, binId: bin[0]?.id ?? null }], bins: bin, skipped: [] };
  });
});
afterEach(() => vi.restoreAllMocks());

describe('timelines among the files', () => {
  it('tells them from anything else', async () => {
    expect(await timelineIn(new File([EDL.text], 'List.edl'))).toEqual(EDL);
    expect(await timelineIn(new File([CUT.text], 'content.otio'), 'shoot/Cut.otiod')).toEqual({ name: 'Cut.otiod', text: CUT.text });
    expect(await timelineIn(new File(['<html></html>'], 'page.xml'))).toBeNull();
    expect(await timelineIn(new File([EDL.text], 'notes.txt'))).toBeNull();
    expect(await timelineIn({ name: 'huge.xml', size: 1e9 } as File)).toBeNull();
  });

  it('opens what is dropped one after the other, and adds no media', async () => {
    const upload = vi.spyOn(api, 'upload');
    expect(await importFiles([{ file: new File([EDL.text], EDL.name) }, { file: new File([CUT.text], CUT.name) }])).toEqual([]);
    expect(upload).not.toHaveBeenCalled();
    expect(useForeign.getState().waiting.map((f) => f.name).sort()).toEqual(['Cut.otio', 'List.edl']);
    nextTimeline();
    expect(useForeign.getState()).toMatchObject({ waiting: [{}], done: 1 });
    nextTimeline();
    expect(useForeign.getState()).toMatchObject({ waiting: [], done: 0 });
  });

  it('forgets them with the project they were meant for', () => {
    openTimelines([EDL]);
    useProjectStore.setState({ project: makeProject('Another', 'edit') });
    expect(useForeign.getState().waiting).toEqual([]);
  });
});

describe('what opening would bring', () => {
  it('is worked out without a change, and a broken file is a sentence', () => {
    const before = getProject();
    const outcome = outcomeOf(before, { file: EDL, fps: 24, media: {} });
    expect(outcome).toMatchObject({ made: [{ name: 'List', fps: 24 }] });
    expect(getProject()).toBe(before);
    expect(outcomeOf(before, { file: { name: 'Cut.otio', text: CUT.text.slice(0, 200) }, media: {} })).toMatchObject({ problem: expect.stringMatching(/damaged|cannot/) });
  });

  it('shows what turned up when the files were here', () => {
    const open = (assets: Record<string, string>): OpenedTimelines => (outcomeOf(getProject(), { file: CUT, media: assets }) as { opened: OpenedTimelines }).opened;
    const before = open({});
    useProjectStore.setState({ project: { ...getProject(), assets: { ...getProject().assets, ast_cut: video('ast_cut', 'two.mov', 1) } } });
    const after = open({ [keyOf('two.mov')]: 'ast_cut' });
    expect([...newsIn(before, after)].sort()).toEqual(['More of "two.mov" than there is in the file here its last picture stands still, or there is silence', `${keyOf('two.mov')} It is 20 s long there and 1 s here.`].sort());
    expect(newsIn(after, after).size).toBe(0);
    expect(after.media.map((m) => whereabouts(m, { [keyOf('three.mov')]: '/new' }))).toEqual(['here', 'here', 'there']);
  });

  it('says where things were, and writes the whole list down', () => {
    expect(placesOf({ what: '', now: '', count: 5, at: [{ name: 'A', second: 1 }, { name: 'B', second: 62 }] })).toBe('"A" at 0:01, "B" at 1:02 and 3 more');
    expect(placesOf({ what: '', now: '', count: 3, at: [] })).toBe('3 times');
    expect(lostAsText(CUT, (outcomeOf(getProject(), { file: CUT, media: {} }) as { opened: OpenedTimelines }).opened)).toBe(
      'Cut.otio (OpenTimelineIO)\n\nLeft out or different here\n- The size of the frame, which the file does not name: 1920 × 1080, like most of the footage\n\nFiles that are missing\n- two.mov, which was at /old/two.mov\n- three.mov, which was at /old/three.mov\n\nColour labels, notes about scenes and settings for exports are not looked at.\n',
    );
  });
});

describe('one that was here before', () => {
  /** Three shots, which somebody gets and hands back with the last one shorter. */
  function comesBack(): { mine: string; file: TimelineFile } {
    const edit = (project = getProject(), name: string, input: unknown) => runCommand(project, name, input).project;
    const own = [1, 3, 5].reduce((project, from) => edit(project, 'add_clip', { assetId: 'ast_one', from, to: from + 2 }), edit(undefined, 'set_sequence', { name: 'Launch' }));
    useProjectStore.setState({ project: own });
    const last = own.sequences[own.activeSequenceId]!.tracks.find((t) => t.role === 'main')!.clips.at(-1)!;
    const theirs = edit(own, 'trim_clip', { clipId: last.id, endBy: -0.5 });
    const { text } = writeTimeline('fcpxml', theirs, theirs.sequences[theirs.activeSequenceId]!, ({ name }) => `file:///other/${name}`);
    return { mine: own.activeSequenceId, file: { name: 'Launch.fcpxml', text } };
  }

  it('says what is different before it is opened', () => {
    const { mine, file } = comesBack();
    const outcome = outcomeOf(getProject(), { file, media: {} }) as Extract<ReturnType<typeof outcomeOf>, { made: unknown }>;
    expect(anotherCut(getProject(), outcome)).toMatchObject({ of: { id: mine }, seq: { name: 'Launch 2' }, differences: [{ what: 'one.mov', how: 'ends 0.5 s earlier' }] });
    expect(anotherCut(getProject(), outcomeOf(getProject(), { file: CUT, media: {} }) as typeof outcome)).toBeNull();
  });

  it('is named to the copilot with the timeline to compare it with', async () => {
    const { mine, file } = comesBack();
    vi.mocked(api.linkPath).mockResolvedValue({ assets: [], bins: [], skipped: [], timelines: [{ ...file, path: `/x/${file.name}` }] });
    const answer = await call('open_timeline_file', { path: `/x/${file.name}` });
    expect(answer).toContain(`${getProject().activeSequenceId} is another cut of the sequence ${mine} "Launch", with 1 change. compare_versions with ${mine} lists them.`);
  });
});

describe('finding files', () => {
  it('looks where they were and in a folder', async () => {
    expect(await whereTheyWere(media())).toEqual({ [keyOf('two.mov')]: '/old/two.mov' });
    expect(await inFolder(media(), '/new')).toEqual({ there: { [keyOf('three.mov')]: '/new/deep/three.mov' }, cutShort: false });
    expect([foundIn(0, 1), foundIn(0, 2), foundIn(1, 3), foundIn(2, 2)]).toEqual(['The file is not in there, going by the name.', 'None of the files is in there, going by the name.', '1 of 3 are in there. Show the folder of the others next.', '']);
  });

  it('links them into a folder, says why one did not make it, and links none twice', async () => {
    const done = await linkFiles({ a: '/old/two.mov', b: '/old/two.mov', c: '/gone.mov' }, 'Cut');
    expect(done).toEqual({ here: { a: 'ast_two', b: 'ast_two' }, failed: { c: 'There is nothing at /gone.mov. Check the path.' } });
    expect(api.linkPath).toHaveBeenCalledTimes(2);
    expect(getProject().bins['bin_into']!.name).toBe('Cut');
    vi.mocked(api.linkPath).mockResolvedValue({ assets: [], bins: [], skipped: [{ name: 'two.mov', reason: 'It is already in this project.' }] });
    expect(await linkFiles({ a: '/old/two.mov' })).toEqual({ here: { a: 'ast_two' }, failed: {} });
  });

  it('puts them in place in one step, and only tells a file that has moved where it lies now', async () => {
    runInto(CUT);
    const moved = video('ast_moved', 'moved.mov', 5, { status: 'offline', linkedPath: '/old/moved.mov', sizeBytes: 9 });
    useProjectStore.setState({ project: { ...getProject(), assets: { ...getProject().assets, ast_moved: moved } } });
    vi.spyOn(api, 'relinkAsset').mockImplementation(async (_, id, path) => ({ asset: { ...getProject().assets[id]!, status: 'ready', linkedPath: path } }));
    const [two, three] = ['two.mov', 'three.mov'].map((name) => missingFiles().find((a) => a.name === name)!.id) as [string, string];
    const done = await putInPlace({ here: {}, there: { [two]: '/old/two.mov', [three]: '/nowhere.mov', ast_moved: '/new/moved.mov' } });
    expect(done).toEqual({ done: ['ast_moved', two], failed: { [three]: 'There is nothing at /nowhere.mov. Check the path.' }, edited: true });
    expect(getProject().assets['ast_moved']).toMatchObject({ status: 'ready', linkedPath: '/new/moved.mov' });
    expect(missingFiles().map((a) => a.name)).toEqual(['three.mov']);
    expect(shots()).toEqual(['ast_one', 'ast_two', three]);
    undo();
    expect(missingFiles().map((a) => a.name).sort()).toEqual(['three.mov', 'two.mov']);
  });

  it('puts no sound in the place of a picture', async () => {
    runInto(CUT);
    const two = missingFiles().find((a) => a.name === 'two.mov')!.id;
    useProjectStore.setState({ project: { ...getProject(), assets: { ...getProject().assets, ast_wav: makeAsset({ id: 'ast_wav', kind: 'audio', name: 'two.wav', duration: 20, hasAudio: true }) } } });
    expect(await putInPlace({ here: { [two]: 'ast_wav' }, there: {} })).toEqual({ done: [], failed: { [two]: '"two.wav" is no picture, so it cannot be it.' }, edited: false });
  });
});

describe('the copilot', () => {
  it('opens a timeline, links what is there, and says what is missing and different', async () => {
    const text = await call('open_timeline_file', { path: `/x/${CUT.name}`, folder: '/new' });
    expect(text).toContain('Opened as 1 new timeline, in one step that can be undone. 3 files, none of them missing.');
    expect(text).toContain('<material source="timeline Cut.otio">');
    expect(text).toMatch(/- seq_\w+ "Cut": 3 clips on 1 track, 0:06 · 1920 × 1080, 25 fps \(open now\)/);
    expect(shots()).toEqual(['ast_one', 'ast_two', 'ast_three']);
    expect(getProject().assets['ast_two']!.binId).toBe('bin_into');
  });

  it('says which files are missing, and brings them back from a folder', async () => {
    expect(await call('open_timeline_file', { path: `/x/${CUT.name}` })).toMatch(/3 files, 1 of them missing[\s\S]*Missing files\n- ast_\w+ "three\.mov", which was at \/old\/three\.mov\n/);
    expect(await call('find_missing_files', {})).toMatch(/^Found 0 of 1 missing files\.[\s\S]*Still missing\n- ast_\w+ "three\.mov", which was at \/old\/three\.mov\n<\/material>$/);
    expect(await call('find_missing_files', { folder: '/new' })).toBe('The missing file is back.');
    expect(shots()).toEqual(['ast_one', 'ast_two', 'ast_three']);
    expect(await call('find_missing_files', {})).toMatch(/^No file is missing/);
  });

  it('leaves a file of another length to the person', async () => {
    runInto(CUT);
    useProjectStore.setState({ project: { ...getProject(), assets: { ...getProject().assets, ast_short: video('ast_short', 'three.mov', 3) } } });
    expect(await call('find_missing_files', {})).toMatch(/Found 1 of 2 missing files\.[\s\S]*may be one of them[\s\S]*- ast_short "three\.mov" for ast_\w+ "three\.mov": It is 30 s long there and 3 s here\./);
  });

  it('refuses what is no timeline before anything is added', async () => {
    await expect(call('open_timeline_file', { path: '/shoot' })).rejects.toThrow('"/shoot" is no timeline of another program.');
    expect(api.linkPath).not.toHaveBeenCalled();
    await expect(call('open_timeline_file', { path: `/x/${CUT.name}`, timelines: ['Other'] })).rejects.toThrow('There is no timeline "Other" in this file.');
    expect(toolbox('edit').filter((t) => 'name' in t && /open_timeline|find_missing|replace_missing/.test(t.name)).map((t) => (t as { name: string }).name).sort()).toEqual(['find_missing_files', 'open_timeline_file', 'replace_missing']);
  });
});

function runInto(file: { name: string; text: string }): void {
  useProjectStore.setState({ project: runCommand(getProject(), 'open_timeline', inputOf({ file, media: {} })).project });
}
function shots(): (string | undefined)[] {
  const project = getProject();
  return project.sequences[project.activeSequenceId]!.tracks.flatMap((t) => t.clips.map((c) => c.assetId));
}
