/** What to ask for when the media of a clip is changed or made once more. */
import { exactFps, sourceSpan, type Asset, type AssetKind, type Capability, type Clip, type GenerateRequest, type Job, type ModelInfo, type Project } from '@cutroom/core';
import type { MakeRequest } from '../../ai/generate';
import { hears, slotFor } from '../../ai/outcome';

type Inputs = NonNullable<GenerateRequest['inputs']>;
type Params = NonNullable<GenerateRequest['params']>;

export const bareName = (name: string): string => name.replace(/\.[^.\s]{2,5}$/, '');

/** "Bottle.png" that was changed is "Bottle, changed", and one that is changed once more "Bottle, changed 2". */
export function nameAfter(name: string, done: string): string {
  const bare = bareName(name);
  const again = bare.match(/^(.+), ([^,]+?)(?: (\d+))?$/);
  return again?.[2] === done ? `${again[1]}, ${done} ${Number(again[3] ?? 1) + 1}` : `${bare}, ${done}`;
}

/** Adds the media of a clip to a request. Only the part the clip plays is sent, and paid for, when the model allows that. */
export function aimAt(clip: Clip, asset: Asset, fps: number, request: MakeRequest): MakeRequest {
  return { ...request, inputs: { [slotFor(request.capability, asset.kind)]: asset.id, ...request.inputs }, params: { ...(asset.kind === 'image' ? {} : { from: clip.sourceIn, to: clip.sourceIn + sourceSpan(clip, exactFps(fps)) }), ...request.params } };
}

/** The shape on offer that comes closest to a picture's own. */
export function shapeLike(model: ModelInfo, { width, height }: Pick<Asset, 'width' | 'height'>): { aspect?: string } {
  const shapes = model.params.find((p) => p.key === 'aspect')?.options?.map((o) => String(o.value)) ?? [];
  if (shapes.includes('auto')) return { aspect: 'auto' };
  const off = (shape: string) => {
    const [w = 1, h = 1] = shape.split(':').map(Number);
    return Math.abs(Math.log((w / h) / (width / height)));
  };
  const [nearest] = width && height ? shapes.filter((s) => /^\d+:\d+$/.test(s)).sort((a, b) => off(a) - off(b)) : [];
  return nearest ? { aspect: nearest } : {};
}

/** Only the kind of each source file was kept with the result, not what it was used as. */
function inputsFrom(capability: Capability, sources: Asset[]): Inputs {
  if (hears(capability)) return sources[0] ? { audio: sources[0].id } : {};
  const of = (kind: AssetKind) => sources.filter((a) => a.kind === kind).map((a) => a.id);
  const [first, ...more] = of('image');
  const [video] = of('video');
  const [audio] = of('audio');
  const rest = capability === 'image-to-video' ? { endImage: more[0] } : { references: more };
  return { ...(capability === 'text-to-video' ? { references: of('image') } : { image: first, ...rest }), video, audio };
}

/** The request something was made with, to make it once more. Files that were deleted since are left out. Null when nothing here can make it. */
export function requestAgain({ ai, role, name }: Pick<Asset, 'ai' | 'role' | 'name'>, job: Job | undefined, assets: Project['assets'], models: readonly ModelInfo[]): MakeRequest | null {
  if (!ai || !models.some((m) => m.capability === ai.capability)) return null;
  const capability = ai.capability as Capability;
  const stored = job?.request;
  // The same seed would give the same thing again.
  const { seed: _seed, ...params } = stored?.params ?? ((ai.params ?? {}) as Params);
  const { references, ...files } = stored?.inputs ?? inputsFrom(capability, (ai.sourceAssetIds ?? []).flatMap((id) => assets[id] ?? []));
  const pictures = references?.filter((id) => assets[id]);
  const inputs: Inputs = { ...Object.fromEntries(Object.entries(files).filter(([, id]) => id && assets[id])), ...(pictures?.length ? { references: pictures } : {}) };
  const prompt = stored?.prompt ?? ai.prompt;
  return {
    capability, name, params, ...(models.some((m) => m.id === ai.model) ? { modelId: ai.model } : {}),
    ...(prompt ? { prompt } : {}), ...(Object.keys(inputs).length ? { inputs } : {}), ...(role ? { role } : {}),
  };
}
