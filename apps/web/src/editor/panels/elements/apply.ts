/** Putting elements on the timeline. Each is one undo step. */
import { exactFps, type CommandInput, type CommandName } from '@cutroom/core';
import { pickAssets } from '../../../kit';
import type { DragPayload } from '../../../lib/drag';
import { toast } from '../../../state/app';
import { getProject, getSequence, run, runTogether, select, useProjectStore } from '../../../state/project';
import { currentFrame, currentSeconds } from '../../../state/transport';
import { showGraphic } from '../../inspector/Graphic';
import { spot } from '../subject';
import type { Act, Element, Spot } from './build';
import { asClip } from './nested';
import { lengthOf } from './scene';

type Place = Parameters<Extract<DragPayload, { type: 'build' }>['build']>[0];

const visible = (id: string | undefined): boolean => !!id && ['image', 'video'].includes(getProject().assets[id]?.kind ?? '');

/** The pictures an element needs: the selected clips when there are enough, else the person chooses files. */
async function choosePictures(wanted: string[]): Promise<string[] | null> {
  const { selection } = useProjectStore.getState();
  const clips = getSequence().tracks.flatMap((t) => t.clips).filter((c) => selection.includes(c.id) && visible(c.assetId)).sort((a, b) => a.start - b.start);
  if (clips.length === wanted.length) return clips.map((c) => c.id);
  const chosen: string[] = [];
  for (const title of wanted) {
    const [id] = await pickAssets({ title, kinds: ['image', 'video'] });
    if (!id) return null;
    chosen.push(id);
  }
  return chosen;
}

function whereFor(element: Element, place: Place | undefined): Spot {
  if (element.whole) return { at: 0, seconds: lengthOf(getSequence()) || element.seconds, ...(place?.trackId ? { trackId: place.trackId } : {}) };
  if (place) return { at: place.at, seconds: element.seconds, ...(place.trackId ? { trackId: place.trackId } : {}) };
  const { at, duration } = spot(element.seconds);
  return { at, seconds: duration };
}

export async function add(element: Element, place?: Place): Promise<void> {
  // Choosing takes a while, and the playhead can move meanwhile.
  const where = whereFor(element, place);
  const projectId = getProject().id;
  const pictures = element.pictures ? await choosePictures(element.pictures) : [];
  if (!pictures || getProject().id !== projectId) return;
  let ids: string[] = [];
  const done = runTogether(element.name, (options) => {
    const act: Act = <N extends CommandName>(name: N, input: CommandInput<N>) => run(name, input, options).output;
    ids = element.build(act, where, getProject(), pictures);
    if (ids.length > 1) act('link_clips', { clipIds: ids, action: 'group' });
  });
  if (!done) return;
  select(ids);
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
