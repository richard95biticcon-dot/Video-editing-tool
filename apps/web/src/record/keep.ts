/** Brings a take into the project and puts it where it was wanted. */
import { exactFps, type Asset, type AssetRole } from '@cutroom/core';
import { add } from '../editor/panels/media/actions';
import { clock } from '../lib/format';
import { showError, toast } from '../state/app';
import { getProject, getSequence, run, select, undo, useProjectStore } from '../state/project';
import { currentFrame } from '../state/transport';
import { importFiles, whenUsable } from '../state/uploads';
import { showInLibrary } from '../state/view';
import { endingOf } from './format';
import { getRecord, lineOf, setRecord, stemOf, useChoices, type Kept, type Line, type Order, type Part, type Take } from './store';
import { letGo, takeOf } from './take';
import type { Tape } from './tape';

const ROLES: Record<Part, AssetRole> = { camera: 'talking-head', screen: 'screen-recording' };
/** Where they go in the library. */
const FOLDER = 'Recordings';

/** The number given last, because the file before may still be on its way. */
const given = new Map<string, number>();
/** "Recording 3", "H2 take 1": one more than the highest there is. */
function numbered(stem: string): string {
  const { id, assets } = getProject();
  const key = `${id} ${stem}`;
  const taken = Object.values(assets).map(({ name }) => (name.startsWith(`${stem} `) ? Number.parseInt(name.slice(stem.length + 1), 10) || 0 : 0));
  const number = Math.max(given.get(key) ?? 0, ...taken) + 1;
  given.set(key, number);
  return `${stem} ${number}`;
}

/** Null when an upload was cancelled in the task list, or the project was closed meanwhile. The file then stays on disk. */
async function bring({ parts }: Take, stem: string): Promise<Kept['files'] | null> {
  const { id } = getProject();
  const name = numbered(stem);
  const left = new AbortController();
  const off = useProjectStore.subscribe(({ project }) => project?.id !== id && left.abort());
  try {
    const arrived = await Promise.all(parts.map(async ({ what, tape, file }): Promise<[Part, Asset] | null> => {
      const { type } = file;
      const [asset] = await importFiles([{ file: new File([file], `${name}${parts.length > 1 ? ` ${what}` : ''}.${endingOf(type)}`, { type }), path: FOLDER }], { role: ROLES[what] });
      if (!asset) return null;
      await tape.erase().catch(() => {});
      return [what, await whenUsable(asset.id, left.signal)];
    }));
    return arrived.every((part) => part !== null) ? Object.fromEntries(arrived) : null;
  } finally {
    off();
  }
}

/** Takes on their way into the project since the window was opened. */
let arriving: Promise<Kept | null>[] = [];
export const startCounting = (): void => void (arriving = []);
/** Without those whose upload was cancelled. */
export const allArrived = async (): Promise<Kept[]> => (await Promise.all(arriving)).filter((kept) => kept !== null);

/** Keeps the take that is being looked at. The work goes on after the window has closed. */
export function keep(): void {
  const { take, order } = getRecord();
  if (!take || !order) return;
  setRecord({ take: null });
  arriving.push(arrive(take, order, lineOf(getRecord())));
}

async function arrive(take: Take, order: Order, line: Line | null): Promise<Kept | null> {
  const count = (saving: number, takes: number) => {
    // The window may have been closed, or opened for something else.
    if (getRecord().order !== order) return;
    const { kept } = getRecord();
    const { [line?.id ?? '']: now = { takes: 0, saving: 0 } } = kept;
    setRecord({ kept: { ...kept, [line?.id ?? '']: { takes: now.takes + takes, saving: now.saving + saving } } });
  };
  count(1, 0);
  let kept: Kept | null = null;
  try {
    const files = await bring(take, stemOf(line));
    kept = files && { files, take, line };
    if (kept) await order.kept?.(kept);
  } catch (error) {
    showError(error, 'The recording could not be added.');
  }
  letGo(take.id);
  count(-1, kept ? 1 : 0);
  return kept;
}

/** A recording from an earlier visit. Nobody remembers where on the timeline it was meant to go, so it goes to the library. */
export async function addLeft(tapes: Tape[]): Promise<void> {
  const take = await takeOf(tapes);
  try {
    const files = await bring(take, tapes[0]!.reel.name);
    const first = files?.screen ?? files?.camera;
    if (first) toast('The recording is in your library.', { tone: 'ok', detail: clock(take.seconds), action: { label: 'Show', run: () => showInLibrary(first.id) } });
  } catch (error) {
    showError(error, 'The recording could not be added.');
  } finally {
    letGo(take.id);
  }
}

/** Screen and camera of one recording: at the playhead, in step and linked. */
export function placeBoth(screen: Asset, camera: Asset): void {
  const { fps, tracks } = getSequence();
  const started = tracks.some((t) => t.clips.length);
  const made = run('add_recording', { screenAssetId: screen.id, cameraAssetId: camera.id, corner: useChoices.getState().corner, ...(started ? { at: currentFrame() / exactFps(fps) } : {}) });
  if (!made) return;
  const { screenClipId, cameraClipId, start, end } = made.output;
  select([screenClipId, cameraClipId]);
  toast('Screen and camera are on the timeline.', { tone: 'ok', detail: `${clock(end - start)}. They are linked, so they move and are cut as one.`, action: { label: 'Undo', run: undo } });
}

/** A plain recording goes where the person said: to the playhead, or only to the library. */
function toTimeline({ files: { camera, screen }, take }: Kept): void {
  const [first] = [screen, camera].filter((a) => a !== undefined);
  if (!useChoices.getState().place) toast('The recording is in your library.', { tone: 'ok', detail: clock(take.seconds), action: { label: 'Show', run: () => showInLibrary(first!.id) } });
  else if (camera && screen) placeBoth(screen, camera);
  else add([first!.id], 'insert');
}

export const plainOrder = (): Order => ({ title: 'Record', both: true, timeline: true, shape: getSequence().width / getSequence().height, kept: toTimeline });
