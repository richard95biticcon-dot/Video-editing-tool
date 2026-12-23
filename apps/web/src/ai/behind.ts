/** Words behind the person: what lies below a title is cut out for just as long as the title needs it, and laid in front of the words. */
import { clicksText, cutOutsBelow, exactFps, findClip, picturesBelow, secondsToFrames, stillToCut, type Asset, type Capability, type Project, type Range, type Sequence } from '@cutroom/core';
import { create } from 'zustand';
import { ApiFailure } from '../lib/api';
import { clock } from '../lib/format';
import { getProject, getSequence, run, type RunOptions, type RunResult } from '../state/project';
import { clicksOn, clicksWithin, type ClickInFrame } from './cutOut';
import { byClick, makeMany, modelsFor, pickModel, type MakeOptions, type MakeRequest } from './generate';

/** The kinds of media that can lie below a title, and what cuts something out of them. */
const WAYS = { video: 'remove-video-background', image: 'remove-background' } as const satisfies Partial<Record<Asset['kind'], Capability>>;
export type CutWay = (typeof WAYS)[keyof typeof WAYS];

/** Which model does it, for films and for pictures, and what was clicked on, by file. Left out: the model that comes first everywhere else. */
export type CutWith = Partial<Record<CutWay, { modelId?: string; params?: MakeRequest['params'] }>> & { clicked?: Record<string, string> };

/** One model, for the kind of media it is made for. */
export function withModel(modelId?: string, params?: MakeRequest['params']): CutWith {
  const all = Object.values(WAYS);
  const fits = all.filter((way) => modelsFor(way).some((m) => m.id === modelId));
  return Object.fromEntries((fits.length ? fits : all).map((way) => [way, { ...(modelId ? { modelId } : {}), ...(params ? { params } : {}) }]));
}

/** What lies below a title where somebody clicked, by file. */
export function clicksBelow(titleId: string, clicks: readonly ClickInFrame[]): Record<string, string> {
  const seq = getSequence();
  const title = findClip(seq, titleId);
  const below = title ? picturesBelow(getProject(), seq, title) : [];
  const under = (at: number) => below.find((b) => b.start <= secondsToFrames(at, seq.fps) && b.end > secondsToFrames(at, seq.fps))?.clip;
  const missed = clicks.find(({ at }) => !under(at)?.assetId);
  if (missed) {
    const seconds = (frame: number) => (frame / exactFps(seq.fps)).toFixed(1);
    throw new ApiFailure('invalid', `No picture lies below that title at ${missed.at} s.`, below.length ? `Give a moment from ${below.map((b) => `${seconds(b.start)} to ${seconds(b.end)} s`).join(' or ')}.` : 'Lay the title over a clip first.', 422);
  }
  const clicked: Record<string, string> = {};
  for (const clip of new Set(clicks.map(({ at }) => under(at)!))) {
    clicked[clip.assetId!] = [clicked[clip.assetId!], clicksText(clicksOn(clip.id, clicks.filter(({ at }) => under(at) === clip)))].filter(Boolean).join(' | ');
  }
  return clicked;
}

export interface ToCut {
  of: Asset;
  /** Null for a picture, and for a film that is needed from its first frame to its last. */
  range: Range | null;
  request: MakeRequest;
}

function requestFor(of: Asset, range: Range | null, how: CutWith): MakeRequest {
  const capability = of.kind === 'image' ? WAYS.image : WAYS.video;
  const { modelId, params } = how[capability] ?? {};
  const points = clicksText(clicksWithin(how.clicked?.[of.id] ?? '', range));
  const model = pickModel(capability, modelId ?? (points ? byClick(of.kind) : undefined));
  const part = { ...(range ? { from: range.start, to: range.end } : {}), ...(points ? { points } : {}) };
  return {
    capability, modelId: model.id, role: 'cutout', binId: of.binId, inputs: of.kind === 'image' ? { image: of.id } : { video: of.id }, params: { ...params, ...part },
    name: `${of.name.replace(/\.[^.]+$/, '')} cutout${range ? ` ${clock(range.start)} to ${clock(range.end)}` : ''}`,
  };
}

/** What still has to be cut out so that a title stands behind it for all of its time. What the library has already is not made again. */
export function cutsFor(project: Project, seq: Sequence, titleId: string, how: CutWith = {}): ToCut[] {
  const title = findClip(seq, titleId);
  if (!title?.clip.text) return [];
  return stillToCut(project, seq, title, [...(title.clip.behind ?? []), ...cutOutsBelow(project, seq, title)]).map(({ assetId, range }) => {
    const of = project.assets[assetId]!;
    const part = range && (range.start > 0 || range.end < of.duration - 0.1) ? range : null;
    return { of, range: part, request: requestFor(of, part, how) };
  });
}

/** Titles whose picture is being cut out at the moment, with the tasks that do it. */
const useCutting = create<Record<string, string[] | undefined>>(() => ({}));
export const useCuttingFor = (titleId: string): string[] | undefined => useCutting((s) => s[titleId]);
export const isCutting = (titleId: string): boolean => !!useCutting.getState()[titleId];

export interface Behind extends RunResult<'set_text_behind'> {
  /** Files that were made for it. */
  made: Asset[];
  /** Why some of the picture could not be cut out. The words stand in front there. */
  failed: { name: string; reason: Error }[];
}

/**
 * Cuts out what is missing and puts the words behind it, as one step of undo. Null when somebody said no to the price, or when the edit is not
 * possible, which has been said then.
 */
export async function putBehind(titleId: string, cutWith: CutWith = {}, { run: how, ...options }: MakeOptions & { run?: RunOptions } = {}): Promise<Behind | null> {
  if (isCutting(titleId)) throw new ApiFailure('conflict', 'The picture below this title is being cut out already.', 'The words go behind it as soon as that is ready.', 409);
  const seq = getSequence();
  const cuts = cutsFor(getProject(), seq, titleId, cutWith);
  const made: { cut: ToCut; asset: Asset }[] = [];
  const failed: Behind['failed'] = [];
  if (cuts.length) {
    useCutting.setState({ [titleId]: [] });
    try {
      const started = await makeMany(cuts.length === 1 ? cuts[0]!.request.name! : `${findClip(seq, titleId)!.clip.name}, behind the picture`, cuts.map((c) => c.request), { ...options, quiet: true });
      if (!started) return null;
      useCutting.setState({ [titleId]: started.flatMap((s) => (s.status === 'fulfilled' ? [s.value.jobId] : [])) });
      const ended = await Promise.allSettled(started.map((s) => (s.status === 'fulfilled' ? s.value.done : Promise.reject(s.reason as Error))));
      ended.forEach((end, i) => (end.status === 'fulfilled' ? made.push({ cut: cuts[i]!, asset: end.value }) : failed.push({ name: cuts[i]!.request.name!, reason: end.reason as Error })));
    } finally {
      useCutting.setState({ [titleId]: undefined });
    }
    options.signal?.throwIfAborted();
    if (!made.length) throw failed[0]!.reason;
    if (getSequence().id !== seq.id || !findClip(getSequence(), titleId)) {
      throw new ApiFailure('not_found', 'The title is no longer on the open timeline. What was cut out for it is in your library.', 'Open its timeline and put the title behind the person again. That costs nothing now.', 0);
    }
  }
  const title = findClip(getSequence(), titleId);
  const fresh = made.map(({ cut: { of, range }, asset }) => ({ assetId: asset.id, of: of.id, ...(range ? { from: range.start, to: range.end } : {}) }));
  const known = (title ? cutOutsBelow(getProject(), getSequence(), title) : []).filter((c) => !fresh.some((f) => f.assetId === c.assetId)).slice(-40).map(({ assetId }) => ({ assetId }));
  const cutouts = [...known, ...fresh];
  const done = run('set_text_behind', { clipId: titleId, ...(cutouts.length ? { cutouts } : {}) }, how);
  return done && { ...done, made: made.map((m) => m.asset), failed };
}
