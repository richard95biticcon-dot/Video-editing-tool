/** Painting more of a scene around a clip until it fills its frame, and taking one thing out of its picture: which models can, what they are told, and the way the copilot takes. */
import { beyond, exactFps, findClip, hasPlaces, offLength, shapeAround, sourceSpan, suitedFor, withoutOrder, type Asset, type Beyond, type Capability, type Clip, type ModelInfo, type Sequence } from '@cutroom/core';
import { groundFor } from '../editor/inspector/clips';
import { nameAfter, shapeLike } from '../editor/inspector/requests';
import { ApiFailure } from '../lib/api';
import { getProject, getSequence } from '../state/project';
import { remakeClip, type Extra } from './actions';
import { modelsFor, needsClick, pickModel, type MakeRequest } from './generate';
import type { Params } from './outcome';

export type Change = 'wider' | 'erase';

/** What does it, for a picture and for a video. */
export const CHANGES: Record<Change, Record<'image' | 'video', Capability>> = {
  wider: { image: 'edit-image', video: 'outpaint-video' },
  erase: { image: 'edit-image', video: 'erase-from-video' },
};
/** What the result is called, after the name of the clip. */
export const SUFFIX: Record<Change, string> = { wider: 'wider', erase: 'cleared' };

/** What stays empty in the frame of a clip when all of its picture is shown. */
export const emptyAround = (clip: Clip, asset: Asset, seq: Sequence): Beyond | null => beyond(asset, groundFor(seq, clip));

/** Why a clip cannot get a wider picture. */
export const HELD = 'A blur, a correction or a mask lies at one place of this picture, and in a wider one something else is there. Take it away, paint the rest, then set it again.';

/** Seconds of a recording that go along for a clip. A picture has none. */
export const secondsOf = (clip: Clip, { kind }: Pick<Asset, 'kind'>, fps: number): number => (kind === 'image' ? 0 : sourceSpan(clip, exactFps(fps)));

/**
 * Whether a model needs nothing but the clip, and can be asked for a shape where that matters. One for pictures that takes no others along does a
 * single thing with the one it gets, such as putting a product into a scene.
 */
export const isAble = ({ capability, inputs, params }: ModelInfo, change: Change): boolean =>
  inputs.required.length === 1 && (capability !== 'edit-image' || inputs.optional.includes('references')) && (change === 'erase' || params.some((p) => p.key === 'aspect'));
export const takesAll = (model: ModelInfo, seconds: number): boolean => !seconds || !offLength(model, seconds);

/** What to do about a clip that is too long for every model that can run. Null when one takes it. */
export function tooLong(models: readonly ModelInfo[], change: Change, seconds: number): string | null {
  const able = models.filter((m) => m.available && isAble(m, change));
  if (!able.length || able.some((m) => takesAll(m, seconds))) return null;
  const most = Math.max(...able.map((m) => m.limits?.length?.[1] ?? Infinity));
  return `This clip plays ${Math.ceil(seconds)} seconds of its file, and at most ${Math.ceil(most)} can be done at a time. Split it, then do its parts one by one.`;
}

/** The shape to ask for: one that fills the frame, or the picture's own. */
export function shapeFor(change: Change, model: ModelInfo, clip: Clip, asset: Asset, seq: Sequence): Params {
  if (change === 'erase') return shapeLike(model, asset);
  const aspect = shapeAround(model.params.find((p) => p.key === 'aspect')?.options?.map((o) => String(o.value)) ?? [], asset, groundFor(seq, clip));
  return aspect ? { aspect } : {};
}

const SIDES: Record<Beyond['sides'], string> = { 'above and below': 'above and below the picture', 'left and right': 'to the left and to the right of the picture' };

/** A model for pictures can do anything, so it is told what stays. Those for videos do nothing else, and get the words as they are. */
export function told(change: Change, sides: Beyond['sides'], request: MakeRequest): MakeRequest {
  const words = request.prompt?.trim();
  if (request.capability !== 'edit-image' || !words) return request;
  return {
    ...request, prompt: change === 'erase' ? `Remove ${withoutOrder(words)}. Fill the place with what is behind it, and change nothing else.`
      : `Show more of this scene ${SIDES[sides]}, until it fills the new shape. ${words} Keep everything that is in the picture now exactly as it is, whole and in the middle: people, things, letters, colours and light. No border and no seam.`,
  };
}

/** Does it to a clip, puts the result in its place and keeps what was there as another take. Null when the person said no to the price. */
export async function changeClip(clipId: string, change: Change, { prompt, modelId, params }: Pick<MakeRequest, 'prompt' | 'modelId' | 'params'>, options: Extra = {}): Promise<Asset | null> {
  const seq = getSequence();
  const clip = findClip(seq, clipId)?.clip;
  const asset = clip?.assetId ? getProject().assets[clip.assetId] : undefined;
  if (!clip || (asset?.kind !== 'image' && asset?.kind !== 'video')) throw new ApiFailure('invalid', 'Only a clip with a video or a picture can be changed like this.', undefined, 422);
  const gap = emptyAround(clip, asset, seq);
  if (change === 'wider' && !gap) throw new ApiFailure('invalid', `"${clip.name}" already has the shape of its frame, so nothing is missing at its edges.`, undefined, 422);
  if (change === 'wider' && hasPlaces(clip)) throw new ApiFailure('invalid', HELD, undefined, 422);
  const capability = CHANGES[change][asset.kind];
  const able = modelsFor(capability).filter((m) => m.available && isAble(m, change) && needsClick(m) === (params?.points !== undefined));
  const model = pickModel(capability, modelId ?? suitedFor(able, secondsOf(clip, asset, seq.fps))?.id);
  const request = told(change, gap?.sides ?? 'above and below', { capability, modelId: model.id, name: nameAfter(clip.name, SUFFIX[change]), params: { ...shapeFor(change, model, clip, asset, seq), ...params }, ...(prompt ? { prompt } : {}) });
  return remakeClip(clipId, request, { ...options, whole: change === 'wider' });
}
