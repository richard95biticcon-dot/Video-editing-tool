/**
 * A new shot that goes on from another one: up to the next clip, for as long as wanted, or only so that a transition has moving pictures. The buttons
 * and the copilot use the same functions.
 */
import { clipEnd, findClip, lookToKeep, onwardFrom, playMend, sourceTimeAt, touching, type Asset, type Clip, type ModelInfo, type Onward, type Project, type Sequence, type Track, type Wish } from '@cutroom/core';
import { spokenOver } from '../editor/inspector/remake';
import { bareName } from '../editor/inspector/requests';
import { getProject, getSequence, importAssets, run, type RunResult } from '../state/project';
import { keepPictures, keepSeen, pixelsAlone, pixelsOf } from './frames';
import type { Made, MakeRequest } from './generate';
import { canGoOn, canMend, handedOn, mendSettings, sharpnessOf, type Shape } from './mends';
import type { Params } from './outcome';
import { ordered, settled } from './repair';
import type { How } from './sound';

/** What is filmed, from which clip to which one. */
export interface Next {
  clip: Clip;
  track: Track;
  /** The clip it arrives at. */
  to: Clip | null;
  wish: Wish;
  plan: Onward;
  /** Whether it takes over the look of the clip. Its pictures then come out of the files as they are. Otherwise they are taken the way they are seen. */
  alike: boolean;
  shape: Shape;
}

/** Null when there is no place for it, see onwardFrom. */
export function nextFrom(project: Project, seq: Sequence, clipId: string, wish: Wish): Next | null {
  const found = findClip(seq, clipId);
  const plan = onwardFrom(seq, clipId, wish);
  if (!found || !plan) return null;
  const { clip, track } = found;
  const alike = lookToKeep(project, seq, clipId, plan) !== null;
  const { width, height } = alike ? project.assets[clip.assetId!]! : seq;
  return { clip, track, to: plan.last === null ? null : touching(track, clip)!, wish, plan, alike, shape: { width, height } };
}

// ---------------------------------------------------------------------------------------------------------------------
// The two pictures

/** For pictures out of the files: which file, and where in it. */
function moments({ clip, to, plan }: Next): { asset: Asset; time: number }[] {
  const { fps } = getSequence();
  const at = (c: Clip, frame: number) => ({ asset: getProject().assets[c.assetId!]!, time: c.kind === 'image' ? 0 : sourceTimeAt(c, frame - c.start, fps) });
  return [at(clip, plan.first), ...(to ? [at(to, plan.last!)] : [])];
}

const framesOf = ({ plan }: Next): number[] => [plan.first, ...(plan.last === null ? [] : [plan.last])];

/** What gives way to the new shot is not in its pictures either: how the clip ends, and how the next one begins. */
function bare({ track, clip, to, wish }: Next): Track {
  if (to && wish.way === 'cover') return track;
  const after = touching(track, clip);
  const { motionOut: _out, transitionOut: _end, ...left } = clip;
  const { motionIn: _in, transitionIn: _start, ...entered } = after ?? clip;
  return { ...track, clips: track.clips.map((c) => (c.id === clip.id ? left : c.id === after?.id ? entered : c)) };
}

/** The picture it goes on from and the one it arrives at, small enough for a panel. */
export async function endsOf(next: Next, width: number, signal?: AbortSignal): Promise<ImageData[]> {
  if (!next.alike) return pixelsAlone(bare(next), framesOf(next), { width, signal });
  return (await Promise.all(moments(next).map(({ asset, time }) => pixelsOf(asset, [time], { width, signal })))).flat();
}

/** Takes them into the library, now that the price is agreed. */
export const withEnds = (next: Next, signal?: AbortSignal) => async ({ later: _later, ...request }: MakeRequest): Promise<MakeRequest> => {
  const binId = getProject().assets[next.clip.assetId ?? '']?.binId ?? null;
  const taken = next.alike ? (await Promise.all(moments(next).map(({ asset, time }) => keepPictures(asset, [time], signal)))).flat() : await keepSeen(bare(next), framesOf(next), `${bareName(next.clip.name)} in the video`, binId, signal);
  const [image, endImage] = taken;
  return { ...request, inputs: { image: image!.id, ...(endImage ? { endImage: endImage.id } : {}) } };
};

// ---------------------------------------------------------------------------------------------------------------------
// Asking for it

export const canFilm = (model: ModelInfo, { to, shape }: Pick<Next, 'to' | 'shape'>): boolean => (to ? canMend : canGoOn)(model, shape);

/** Whether its own sound can be used: it has time of its own then, and nobody goes on speaking there. */
const heard = ({ clip, wish }: Next): boolean => wish.way === 'room' && !spokenOver({ start: clipEnd(clip) - 1, duration: 2 });

/** The settings that follow from its place and from what lies around it. */
export function nextSettings(model: ModelInfo, next: Next, seq: Shape): Params {
  const { audio, ...settings } = mendSettings(model, next.shape, next.plan, sharpnessOf(next.shape, seq));
  return { ...settings, ...(audio === undefined || heard(next) ? {} : { audio }) };
}

/** What a request needs besides its model, words and settings. */
export function nextRequest({ clip, to, wish, shape }: Next, assets: Project['assets']): Pick<MakeRequest, 'capability' | 'name' | 'role' | 'binId' | 'later'> {
  const from = assets[clip.assetId ?? ''];
  const until = to ? assets[to.assetId ?? ''] : from;
  const name = bareName(clip.name);
  // On the way from one kind of footage to another it is neither, and a picture that moves is no longer a product picture.
  const role = from?.kind === 'video' && until?.role === from.role ? from.role : undefined;
  return {
    capability: 'image-to-video', name: to ? `${name} to ${bareName(to.name)}` : wish.way === 'blend' ? `${name}, end` : `${name}, longer`,
    role: role ?? 'broll', binId: from?.binId ?? null, later: { inputs: to ? ['image', 'endImage'] : ['image'], ...shape },
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Laying it

/**
 * Gives the new shot its place, wherever its clip is by now, and shows it there as soon as it is ready. Pictures for a transition take their place only
 * when they exist, because others would be missing until then. Null when the clip is gone or its cut has changed. The shot is in the library in any case.
 */
export function layNext(next: Next, { jobId, asset }: Pick<Made, 'jobId' | 'asset'>, request: MakeRequest, how?: How['run']): RunResult<'lay_after'> | null {
  const { clip, to, wish, alike } = next;
  const { assets } = getProject();
  const inherited: Partial<Asset> = Object.assign({}, ...[to, clip].flatMap((c) => assets[c?.assetId ?? ''] ?? []).map(handedOn));
  if (asset) importAssets([{ ...asset, ...inherited }], []);
  const plan = onwardFrom(getSequence(), clip.id, wish);
  if (!plan) return null;
  const footage = asset?.status === 'ready' && asset.duration ? { ...playMend(plan, asset.duration), assetId: asset.id } : ordered(plan, jobId, request);
  const done = run('lay_after', { clipId: clip.id, ...wish, alike, sound: heard(next), ...footage }, how);
  settled(jobId);
  return done;
}
