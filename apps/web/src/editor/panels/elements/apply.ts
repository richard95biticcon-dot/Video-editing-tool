/** Putting elements on the timeline. Each is one undo step. */
import { clipEnd, drawsItself, exactFps, findClip, freeName, stickerOf, type Clip, type CommandInput, type CommandName } from '@cutroom/core';
import { pickAssets } from '../../../kit';
import type { DragPayload } from '../../../lib/drag';
import { showError, toast } from '../../../state/app';
import { getProject, getSequence, run, runTogether, select, useProjectStore } from '../../../state/project';
import { currentFrame, currentSeconds, seek } from '../../../state/transport';
import { restingBox } from '../../inspector/clips';
import { showGraphic } from '../../inspector/Graphic';
import { meant } from '../../pairs';
import { askTogether } from '../../splitScreen';
import { openTable } from '../../table/TableDialog';
import { staysFrom } from '../stay';
import { spot } from '../subject';
import type { Act, Element, Spot } from './build';
import { MARKS } from './marks';
import { asClip } from './nested';
import { lengthOf } from './scene';

type Place = Parameters<Extract<DragPayload, { type: 'build' }>['build']>[0];

const visible = (id: string | undefined): boolean => !!id && ['image', 'video'].includes(getProject().assets[id]?.kind ?? '');

/** The pictures an element needs: the selected clips when there are enough, else the person chooses files. What becomes a video of its own takes only files, and only pictures. */
async function choosePictures(wanted: string[], own: boolean): Promise<string[] | null> {
  const { selection } = useProjectStore.getState();
  const clips = getSequence().tracks.flatMap((t) => t.clips).filter((c) => selection.includes(c.id) && visible(c.assetId)).sort((a, b) => a.start - b.start);
  if (own ? clips.length === 1 && clips[0]!.kind === 'image' : clips.length === wanted.length) return clips.map((c) => (own ? c.assetId! : c.id));
  const chosen: string[] = [];
  for (const title of wanted) {
    const [id] = await pickAssets({ title, kinds: own ? ['image'] : ['image', 'video'] });
    if (!id) return null;
    chosen.push(id);
  }
  return chosen;
}

function whereFor(element: Element, place: Place | undefined): Spot {
  if (element.last && !place) return { at: 0, seconds: element.seconds, last: true };
  if (element.at !== undefined && !place) return { at: element.at, seconds: element.seconds };
  if (element.own && !place) return { at: 0, seconds: element.seconds };
  if (element.whole) return { at: 0, seconds: lengthOf(getSequence()) || element.seconds, ...(place?.trackId ? { trackId: place.trackId } : {}) };
  const usual = (at: number) => (element.fills || element.own ? element.seconds : staysFrom(getSequence(), at, element.seconds));
  if (place) return { at: place.at, seconds: usual(place.at), ...(place.trackId ? { trackId: place.trackId } : {}) };
  const { at, duration: wanted } = spot(element.seconds);
  // A part of the timeline that somebody has marked is what they want.
  const duration = wanted === element.seconds ? usual(at) : wanted;
  const picked = element.on ? selected(MARKS.includes(element)) : null;
  if (!picked) return { at, seconds: duration };
  // It goes when the thing it is about goes.
  const left = picked.end / exactFps(getSequence().fps) - at;
  return { at, seconds: left > 0.5 ? Math.min(duration, left) : duration, thing: picked.thing };
}

/** What points at something is not itself a thing to point at: the next sticker would go on the one before. A mark can go around a sticker. */
const points = (clip: Clip, mark: boolean): boolean => drawsItself(clip.shape?.shape) || (!mark && !!stickerOf(clip.card?.template));

/** The one thing that is selected and in the picture right now. What fills the frame has no edge that a mark could go around. */
function selected(mark: boolean): { thing: Spot['thing'] & object; end: number } | null {
  const { selection, apart } = useProjectStore.getState();
  const seq = getSequence();
  const [clip, another] = meant(getProject(), selection, apart).clips;
  const here = currentFrame();
  if (!clip || another || here < clip.start || here >= clipEnd(clip) || ['audio', 'caption', 'adjustment', 'solid'].includes(clip.kind) || points(clip, mark)) return null;
  const box = restingBox(getProject(), seq, clip);
  if (!box) return null;
  const [cos, sin] = [Math.cos, Math.sin].map((f) => Math.abs(f((box.rotation * Math.PI) / 180))) as [number, number];
  const [width, height] = [(Math.abs(box.width) * cos + Math.abs(box.height) * sin) / seq.width, (Math.abs(box.width) * sin + Math.abs(box.height) * cos) / seq.height];
  if (!(width > 0.01 && height > 0.01) || (width > 0.9 && height > 0.9)) return null;
  const within = (v: number) => Math.min(1, Math.max(-1, v));
  return { thing: { clipId: clip.id, words: !!clip.text, box: { x: within(box.cx / seq.width - 0.5), y: within(box.cy / seq.height - 0.5), width: Math.min(2, width), height: Math.min(2, height) } }, end: clipEnd(clip) };
}

/** How it is built, once everything for that is there. Null when it cannot be, which has been said then. */
async function prepared({ name, build, prepare }: Element, at: number): Promise<Element['build'] | null> {
  if (!prepare) return build;
  try {
    return await prepare(at);
  } catch (error) {
    showError(error, `"${name}" could not be added.`);
    return null;
  }
}

/** Puts the playhead where all of it has arrived. */
function showEnd(ids: string[]): void {
  const clips = getSequence().tracks.flatMap((t) => t.clips).filter((c) => ids.includes(c.id) && c.kind !== 'audio');
  const from = Math.min(...clips.map((c) => c.start));
  seek(Math.round(from + (Math.max(...clips.map(clipEnd)) - from) * 0.8));
}

/** A whole video in the shape of the one that is open. One without any picture yet will do. */
function openOwn(act: Act, name: string): void {
  const { width, height, tracks } = getSequence();
  if (tracks.some((t) => t.kind === 'video' && t.clips.length)) act('create_sequence', { name: freeName(getProject(), name), width, height });
  act('set_sequence', { runsAs: 'ad' });
}

/** Says where it went, shows it once all of its first shot is there, and offers the words on it for writing. */
function showOwn({ name, rest = 0.5, seconds }: Element, ids: string[], before: string): void {
  const { id, name: called, fps } = getSequence();
  select(ids.filter((one) => findClip(getSequence(), one)?.clip.text).slice(0, 1));
  seek(Math.round(rest * seconds * exactFps(fps)));
  toast(id === before ? `${name} added.` : `"${called}" is a video of its own.`, {
    tone: 'ok', life: 14000, detail: 'Double-click its words to change them. With a price list it becomes one for every product.', action: { label: 'Fill from a table', run: () => openTable(id) },
  });
}

export async function add(element: Element, place?: Place): Promise<void> {
  if (element.made && !place) {
    select([element.made]);
    return showEnd([element.made]);
  }
  if (element.split) {
    // Where it was dropped is a shot that something goes beside.
    if (place) {
      select([]);
      seek(Math.round(place.at * exactFps(getSequence().fps)));
    }
    return askTogether(element.split.layout);
  }
  // Choosing takes a while, and the playhead can move meanwhile.
  const where = whereFor(element, place);
  const projectId = getProject().id;
  const wanted = typeof element.pictures === 'function' ? element.pictures(getProject()) : (element.pictures ?? []);
  const pictures = wanted.length ? await choosePictures(wanted, !!element.own) : [];
  if (!pictures) return;
  const build = await prepared(element, where.at);
  if (!build || getProject().id !== projectId) return;
  let ids: string[] = [];
  const open = getSequence().id;
  const own = place ? undefined : element.own;
  const done = runTogether(element.name, (options) => {
    const act: Act = <N extends CommandName>(name: N, input: CommandInput<N>) => run(name, input, options).output;
    if (own) openOwn(act, own(getProject()));
    ids = build(act, where, getProject(), pictures);
    if (ids.length > 1 && !element.own) act('link_clips', { clipIds: ids, action: 'group' });
  });
  if (!done) return;
  if (own) return showOwn(element, ids, open);
  select(ids);
  if (where.last || (element.at !== undefined && !place)) return showEnd(ids);
  // Most of what there is to fill in now cannot be seen on the first frame of an entrance.
  if (!place) showGraphic(ids[0]!);
}

export const drag = (element: Element): DragPayload => ({ type: 'build', kind: 'video', seconds: element.whole ? lengthOf(getSequence()) || element.seconds : element.seconds, build: (place) => void add(element, place) });

/** A full frame of colour: the picture itself where there is none, else on top of it. */
export function addColor(color: string, place?: Place): void {
  const { at, duration } = place ? { at: place.at, duration: 3 } : spot(3);
  const frame = place ? Math.round(place.at * exactFps(getSequence().fps)) : currentFrame();
  const covered = getSequence().tracks.some((t) => t.role === 'main' && t.clips.some((c) => c.start < frame + duration * exactFps(getSequence().fps) && c.start + c.duration > frame));
  const made = run('add_solid', { color, at, duration, role: covered ? 'overlay' : 'main', ...(place?.trackId ? { trackId: place.trackId } : {}) });
  if (made) select([made.output.clipId]);
}

export function addAdjustment(): void {
  const { at, duration } = spot(Math.max(1, lengthOf(getSequence()) - currentSeconds()));
  const made = run('add_adjustment', { at, duration });
  if (!made) return;
  select([made.output.clipId]);
  toast('Adjustment layer added.', { detail: 'Give it a look or an effect, and everything below it changes.' });
}

export function addSequence(id: string, place?: Place): void {
  const made = run('paste_clips', { from: asClip(getProject().sequences[id]!, getSequence(), place?.trackId), at: place?.at ?? currentSeconds(), mode: place?.mode ?? 'place' });
  if (made) select(made.output.newClipIds);
}
