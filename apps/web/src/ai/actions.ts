/**
 * What the AI buttons all over the app do: fetch whatever is missing (a transcript, a face track, a cutout), then run the
 * edit that needed it. The copilot has the same abilities as tools.
 */
import { addFaces, allClips, audibleClips, clipSource, exactFps, findClip, momentRanges, sourceSpan, unseen, type AnalysisKind, type Asset, type Clip, type CommandInput, type Range } from '@cutroom/core';
import { api, ApiFailure } from '../lib/api';
import { plural } from '../lib/format';
import { findFaces } from '../local';
import { jobDone, setJobs, toast, useApp } from '../state/app';
import { fetchTranscript, getProject, getSequence, mergeAsset, run, useProjectStore, type RunOptions } from '../state/project';
import { runTask } from '../state/tasks';
import { giveVersion } from '../takes/clip';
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

/** Waits for the transcripts that are being made at the moment. Starts none, and does not mind when one fails. */
export async function awaitTranscripts(assetIds: string[]): Promise<void> {
  const { transcripts } = useProjectStore.getState();
  const jobs = Object.values(useApp.getState().jobs).filter((j) => j.kind === 'transcribe' && (j.status === 'queued' || j.status === 'running'));
  await Promise.allSettled([...new Set(assetIds)].map(async (id) => {
    const job = !transcripts[id] && jobs.find((j) => j.assetId === id || j.request?.inputs?.audio === id || j.title === `Transcript of ${assetOf(id).name}`);
    if (!job) return;
    await jobDone(job.id);
    await fetchTranscript(id);
  }));
}

/** Makes sure these have transcripts, asking about the price once for all of them. False when the person said no. */
export async function ensureTranscripts(assetIds: string[], { modelId, language, ...options }: TranscribeOptions = {}): Promise<boolean> {
  // Nobody should pay twice for the same words.
  await awaitTranscripts(assetIds);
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

/** Below this many seconds a video is searched as a whole, because it is quick and nobody has to wait a second time. */
const SHORT = 60;

/**
 * Finds out where faces are, so that the frame can follow them. Free: it runs in this browser. `needed` says which parts of
 * a long recording matter. Without it: those that are used in clips, or chosen for them.
 */
export async function ensureFaces(assetIds: string[], signal?: AbortSignal, needed: (assetId: string) => Range[] = inUse): Promise<void> {
  await Promise.all([...new Set(assetIds)].map(async (id) => {
    const asset = assetOf(id);
    if (asset.kind !== 'video' && asset.kind !== 'image') return;
    const all: Range[] = [{ start: 0, end: asset.duration }];
    const wanted = needed(id);
    const missing = unseen(asset, asset.duration < SHORT || !wanted.length ? all : wanted);
    if (asset.faces && !missing.length) return;
    // A little more than needed, so that moving an edge does not start another search.
    const parts = unseen(asset, missing.map(({ start, end }) => ({ start: start - 1, end: end + 1 })));
    await runTask({ title: `Finding people in ${asset.name}`, kind: 'analyze', assetId: id, ...(signal ? { signal } : {}) }, async (work) => {
      const found = await findFaces(asset, work, parts);
      mergeAsset((await api.saveFaces(getProject().id, id, addFaces(assetOf(id).faces, found, asset.duration))).asset);
    }).done;
  }));
}

/** The parts of a recording that are on the open sequence or in a moment that may become a clip. */
function inUse(assetId: string): Range[] {
  const { clip } = getProject();
  const seq = getSequence();
  return [
    ...allClips(seq).filter((c) => c.clip.assetId === assetId && c.clip.kind === 'video').map((c) => clipSource(c.clip, seq.fps)),
    ...clip.candidates.filter((c) => c.assetId === assetId && c.status !== 'rejected').flatMap(momentRanges),
  ];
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

/** Makes sure that the beats of the music on the open sequence are known. Free. */
export async function ensureBeats(signal?: AbortSignal): Promise<void> {
  const music = getSequence().tracks.filter((t) => t.kind === 'audio' && t.role === 'music').flatMap((t) => t.clips.flatMap((c) => c.assetId ?? []));
  for (const id of new Set(music)) if (!assetOf(id).beats) await measure(id, ['beats'], signal);
}

/** Media that can be heard on the open sequence, without music. */
export const spokenAssets = (trackIds?: string[]): string[] => [...new Set(audibleClips(getProject(), getSequence(), trackIds).map((c) => c.asset.id))];

export type Extra = MakeOptions & { run?: RunOptions };

export async function captionTimeline(input: CommandInput<'add_captions'> = {}, { run: how, ...options }: Extra = {}): Promise<boolean> {
  return (await ensureTranscripts(spokenAssets(input.trackIds), options)) && run('add_captions', input, how) !== null;
}

export async function tightenSpeech(input: CommandInput<'tighten_speech'> = {}, { run: how, ...options }: Extra = {}): Promise<boolean> {
  return (await ensureTranscripts(spokenAssets(), options)) && run('tighten_speech', input, how) !== null;
}

/** Keeps people in the picture by panning with them. Without clip ids: every video on the open sequence. */
export async function followPeople(input: CommandInput<'auto_reframe'> = {}, { run: how, signal }: Extra = {}): Promise<boolean> {
  const clips = getSequence().tracks.flatMap((t) => t.clips).filter((c) => c.kind === 'video' && c.assetId && (!input.clipIds || input.clipIds.includes(c.id)));
  const { fps } = getSequence();
  await ensureFaces(clips.map((c) => c.assetId!), signal, (id) => clips.filter((c) => c.assetId === id).map((c) => clipSource(c, fps)));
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
 * the part the clip uses is sent, and paid for, when the model allows that. The original stays with the clip as another take.
 * `whole`: the result is painted to fill the frame, so the clip shows all of it.
 */
export async function remakeClip(clipId: string, request: Omit<MakeRequest, 'inputs'> & { inputs?: MakeRequest['inputs'] }, { run: how, whole, ...options }: Extra & { whole?: boolean } = {}): Promise<Asset | null> {
  const seq = getSequence();
  const clip = findClip(seq, clipId)?.clip;
  const asset = clip?.assetId ? getProject().assets[clip.assetId] : undefined;
  if (!clip || !asset) throw new ApiFailure('invalid', 'Pick a clip with a video, picture or sound first.', undefined, 422);
  const { from, to } = sourceRange(clip, seq.fps);
  const slot = asset.kind === 'image' ? 'image' : asset.kind === 'audio' || request.capability === 'clean-voice' ? 'audio' : 'video';
  const made = await make({ ...request, inputs: { [slot]: asset.id, ...request.inputs }, params: { ...(asset.kind === 'image' ? {} : { from, to }), ...request.params } }, { ...options, quiet: true });
  if (!made) return null;
  const result = await made.done;
  // While this was being made, the clip may have been removed or given other media, or another sequence opened.
  if (giveVersion(clipId, asset.id, result.id, { ...how, whole }) !== 'shown') toast(`"${result.name}" is in your library.`, { tone: 'ai', detail: 'The clip it was made for has changed, so it was not swapped in.' });
  return result;
}
