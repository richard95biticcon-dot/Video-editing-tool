/**
 * What the AI buttons all over the app do: fetch whatever is missing (a transcript, a face track, a cutout), then run the
 * edit that needed it. The copilot has the same abilities as tools.
 */
import { audibleClips, exactFps, findClip, sourceSpan, type AnalysisKind, type Asset, type Clip, type CommandInput } from '@cutroom/core';
import { api, ApiFailure } from '../lib/api';
import { plural } from '../lib/format';
import { findFaces } from '../local';
import { jobDone, setJobs, toast } from '../state/app';
import { getProject, getSequence, mergeAsset, run, useProjectStore, type RunOptions } from '../state/project';
import { runTask } from '../state/tasks';
import { make, makeAndWait, makeMany, type MakeOptions, type MakeRequest } from './generate';

const assetOf = (id: string): Asset => {
  const asset = getProject().assets[id];
  if (!asset) throw new ApiFailure('not_found', 'That file is no longer in the library.', undefined, 404);
  return asset;
};

export interface TranscribeOptions extends MakeOptions {
  modelId?: string;
  /** Two-letter code. Left out: detected. */
  language?: string;
}

/** Makes sure these have transcripts, asking about the price once for all of them. False when the person said no. */
export async function ensureTranscripts(assetIds: string[], { modelId, language, ...options }: TranscribeOptions = {}): Promise<boolean> {
  const { transcripts } = useProjectStore.getState();
  const missing = [...new Set(assetIds)].map(assetOf).filter((a) => !transcripts[a.id] && a.hasAudio);
  if (!missing.length) return true;
  const requests = missing.map((a): MakeRequest => ({
    capability: 'transcribe', name: `Transcript of ${a.name}`, inputs: { audio: a.id }, ...(modelId ? { modelId } : {}), ...(language ? { params: { language } } : {}),
  }));
  const started = await makeMany(missing.length === 1 ? requests[0]!.name! : `Transcripts of ${plural(missing.length, 'file')}`, requests, options);
  if (!started) return false;
  const ended = await Promise.allSettled(started.map((s) => (s.status === 'fulfilled' ? s.value.done : Promise.reject(s.reason as Error))));
  const failed = ended.find((e) => e.status === 'rejected');
  if (failed) throw failed.reason;
  return true;
}

/** Makes sure people have been located in these videos, for reframing. Runs in this browser and costs nothing. */
export async function ensureFaces(assetIds: string[], signal?: AbortSignal): Promise<void> {
  const missing = [...new Set(assetIds)].map(assetOf).filter((a) => !a.faces && (a.kind === 'video' || a.kind === 'image'));
  await Promise.all(missing.map((asset) => runTask({ title: `Finding people in ${asset.name}`, kind: 'analyze', assetId: asset.id, ...(signal ? { signal } : {}) }, async (work) => {
    const faces = await findFaces(asset, work);
    mergeAsset((await api.saveFaces(getProject().id, asset.id, faces)).asset);
  }).done));
}

/** Measures sound or picture on the server: pauses, scene cuts, loudness, musical beats. Free. */
export async function measure(assetId: string, what: AnalysisKind[], signal?: AbortSignal): Promise<Asset> {
  const { job } = await api.analyze(getProject().id, assetId, what);
  setJobs([job]);
  await jobDone(job.id, signal);
  // The new facts arrive on their own; this only makes sure they are here before anyone reads them.
  const { project } = await api.openProject(getProject().id);
  const fresh = project.assets[assetId];
  if (fresh) mergeAsset(fresh);
  return assetOf(assetId);
}

/** Media that can be heard on the open sequence, without music. */
export const spokenAssets = (trackIds?: string[]): string[] => [...new Set(audibleClips(getProject(), getSequence(), trackIds).map((c) => c.asset.id))];

type Extra = MakeOptions & { run?: RunOptions };

export async function captionTimeline(input: CommandInput<'add_captions'> = {}, { run: how, ...options }: Extra = {}): Promise<boolean> {
  return (await ensureTranscripts(spokenAssets(input.trackIds), options)) && run('add_captions', input, how) !== null;
}

export async function tightenSpeech(input: CommandInput<'tighten_speech'> = {}, { run: how, ...options }: Extra = {}): Promise<boolean> {
  return (await ensureTranscripts(spokenAssets(), options)) && run('tighten_speech', input, how) !== null;
}

/** Keeps people in the picture by panning with them. Without clip ids: every video on the open sequence. */
export async function followPeople(input: CommandInput<'auto_reframe'> = {}, { run: how, signal }: Extra = {}): Promise<boolean> {
  const clips = getSequence().tracks.flatMap((t) => t.clips).filter((c) => c.kind === 'video' && c.assetId && (!input.clipIds || input.clipIds.includes(c.id)));
  await ensureFaces(clips.map((c) => c.assetId!), signal);
  return run('auto_reframe', input, how) !== null;
}

/** The see-through version of a picture or video. Null when the person said no to the price. */
export function removeBackground(assetId: string, request: Partial<MakeRequest> = {}, options: MakeOptions = {}): Promise<Asset | null> {
  const asset = assetOf(assetId);
  const isImage = asset.kind === 'image';
  return makeAndWait({ capability: isImage ? 'remove-background' : 'remove-video-background', name: `${asset.name.replace(/\.[^.]+$/, '')} cutout`, role: 'cutout', binId: asset.binId, ...request, inputs: isImage ? { image: assetId } : { video: assetId } }, options);
}

/** Seconds of the source file a clip plays, first to last. */
export function sourceRange(clip: Clip, fps: number): { from: number; to: number } {
  return { from: clip.sourceIn, to: clip.sourceIn + sourceSpan(clip, exactFps(fps)) };
}

/**
 * Changes the media inside a clip with AI and puts the result in its place, keeping position, timing and effects. Only
 * the part the clip uses is sent, and paid for, when the model allows that. The original stays in the library.
 */
export async function remakeClip(clipId: string, request: Omit<MakeRequest, 'inputs'> & { inputs?: MakeRequest['inputs'] }, { run: how, ...options }: Extra = {}): Promise<Asset | null> {
  const seq = getSequence();
  const clip = findClip(seq, clipId)?.clip;
  const asset = clip?.assetId ? getProject().assets[clip.assetId] : undefined;
  if (!clip || !asset) throw new ApiFailure('invalid', 'Pick a clip with a video, picture or sound first.', undefined, 422);
  const { from, to } = sourceRange(clip, seq.fps);
  const slot = asset.kind === 'image' ? 'image' : asset.kind === 'audio' || request.capability === 'clean-voice' ? 'audio' : 'video';
  const made = await make({ ...request, inputs: { [slot]: asset.id, ...request.inputs }, params: { ...(asset.kind === 'image' ? {} : { from, to }), ...request.params } }, options);
  if (!made) return null;
  const result = await made.done;
  const now = findClip(getSequence(), clipId)?.clip;
  // While this was being made, the clip may have been removed or given other media, or another sequence opened.
  if (now?.assetId !== asset.id) {
    toast(`"${result.name}" is in your library.`, { tone: 'ai', detail: 'The clip it was made for has changed, so it was not swapped in.' });
    return result;
  }
  const wholeFile = asset.duration > 0 && Math.abs(result.duration - asset.duration) < 0.12;
  run('replace_media', { clipIds: [clipId], assetId: result.id, from: wholeFile ? now.sourceIn : 0 }, how);
  return result;
}
