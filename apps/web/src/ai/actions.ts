/**
 * What the AI buttons all over the app do: fetch whatever is missing (a transcript, a face track, a cutout), then run the
 * edit that needed it. The copilot has the same abilities as tools.
 */
import { addFaces, allClips, audibleClips, clipSource, exactFps, findClip, momentRanges, shareInSight, unseen, type AnalysisKind, type Asset, type Clip, type CommandInput, type Job, type Range, type Sequence } from '@cutroom/core';
import { api, ApiFailure } from '../lib/api';
import { plural } from '../lib/format';
import { findFaces } from '../local';
import { jobDone, setJobs, toast, useApp } from '../state/app';
import { fetchTranscript, getProject, getSequence, mergeAsset, oldWords, run, useProjectStore, type RunOptions } from '../state/project';
import { isLong, runTask } from '../state/tasks';
import { cutoutName, whenUsable } from '../state/uploads';
import { giveVersion } from '../takes/clip';
import { CAPABILITY_NAMES, make, makeAndWait, makeMany, type MakeOptions, type MakeRequest } from './generate';
import { clipsHeardWith, clipsOf, giveParts, giveSound, stretchOf, voiceClip, type For } from './newSound';
import { hears, slotFor } from './outcome';

const assetOf = (id: string): Asset => {
  const asset = getProject().assets[id];
  if (!asset) throw new ApiFailure('not_found', 'That file is no longer in the library.', undefined, 404);
  return asset;
};

export interface TranscribeOptions extends MakeOptions {
  modelId?: string;
  /** Two-letter code. Left out: detected. */
  language?: string;
  /** Also those that have a transcript. The new one takes its place. */
  again?: boolean;
}

/** The transcripts of these files that are being made at the moment. */
export function comingTranscripts(assetIds: string[]): { id: string; job: Job }[] {
  const { transcripts } = useProjectStore.getState();
  const jobs = Object.values(useApp.getState().jobs).filter((j) => j.kind === 'transcribe' && (j.status === 'queued' || j.status === 'running'));
  return [...new Set(assetIds)].flatMap((id) => {
    const job = !transcripts[id] && jobs.find((j) => j.assetId === id || j.request?.inputs?.audio === id || j.title === `Transcript of ${assetOf(id).name}`);
    return job ? [{ id, job }] : [];
  });
}

/** Waits for them, and for what a voice says that was just made: that is written, but may not be here yet. Starts none, and does not mind when one fails. */
export async function awaitTranscripts(assetIds: string[], signal?: AbortSignal): Promise<void> {
  await Promise.allSettled(comingTranscripts(assetIds).map(async ({ id, job }) => {
    await jobDone(job.id, signal);
    await fetchTranscript(id);
  }));
  const { transcripts } = useProjectStore.getState();
  await Promise.allSettled([...new Set(assetIds)].filter((id) => !transcripts[id] && getProject().assets[id]?.hasTranscript).map(fetchTranscript));
}

const isArriving = ({ status }: Asset): boolean => status === 'uploading' || status === 'processing';

/** Makes sure these have transcripts, asking about the price once for all of them. False when the person said no. */
export async function ensureTranscripts(assetIds: string[], { modelId, language, again, ...options }: TranscribeOptions = {}): Promise<boolean> {
  const { signal } = options;
  // Nobody should pay twice for the same words.
  await awaitTranscripts(assetIds, signal);
  signal?.throwIfAborted();
  const then = useProjectStore.getState();
  const unheard = [...new Set(assetIds)].map(assetOf).filter((a) => again || !then.transcripts[a.id]);
  // Before a file is there as a whole, nobody can say whether it has sound, and no service can listen to it.
  await Promise.all(unheard.filter(isArriving).map((a) => whenUsable(a.id, signal, (now) => !isArriving(now))));
  const missing = unheard.map((a) => assetOf(a.id)).filter((a) => a.hasAudio);
  if (!missing.length) return true;
  const requests = missing.map((a): MakeRequest => ({
    capability: 'transcribe', name: `Transcript of ${a.name}`, inputs: { audio: a.id }, ...(modelId ? { modelId } : {}), ...(language ? { params: { language } } : {}),
  }));
  const started = await makeMany(missing.length === 1 ? requests[0]!.name! : `Transcripts of ${plural(missing.length, 'file')}`, requests, options);
  if (!started) return false;
  const ended = await Promise.allSettled(started.map((s) => (s.status === 'fulfilled' ? s.value.done : Promise.reject(s.reason as Error))));
  const failed = ended.find((e) => e.status === 'rejected');
  if (failed) throw failed.reason;
  const ids = missing.map((a) => a.id);
  const back = oldWords(ids, then);
  if (back) {
    await Promise.all(ids.map(fetchTranscript));
    toast(`${missing.length === 1 ? `"${missing[0]!.name}" was` : `${plural(missing.length, 'recording')} were`} listened to again.`, { tone: 'ok', life: 12_000, action: back });
  }
  return true;
}

/** Below this many seconds a video is searched as a whole, because it is quick and nobody has to wait a second time. */
const SHORT = 60;

/**
 * Finds out where faces are, so that the frame can follow them. Free: it runs in this browser. `needed` says which parts of
 * a long recording matter. Without it: those that are used in clips, or chosen for them. `around` seconds more are looked at on
 * both sides, so that moving an edge does not start another search.
 */
export async function ensureFaces(assetIds: string[], signal?: AbortSignal, needed: (assetId: string) => Range[] = inUse, around = 1): Promise<void> {
  await Promise.all([...new Set(assetIds)].map(async (id) => {
    const asset = assetOf(id);
    if (asset.kind !== 'video' && asset.kind !== 'image') return;
    const all: Range[] = [{ start: 0, end: asset.duration }];
    const wanted = needed(id);
    const missing = unseen(asset, asset.duration < SHORT || !wanted.length ? all : wanted);
    if (asset.faces && !missing.length) return;
    const parts = unseen(asset, missing.map(({ start, end }) => ({ start: start - around, end: end + around })));
    const seconds = parts.reduce((sum, { start, end }) => sum + end - start, 0);
    await runTask({ title: `Finding people in ${asset.name}`, kind: 'analyze', assetId: id, long: isLong(seconds), ...(signal ? { signal } : {}) }, async (work) => {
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
    ...clip.candidates.filter((c) => c.assetId === assetId && c.status !== 'rejected').flatMap((c) => momentRanges(c)),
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
  const { id: on } = getSequence();
  return (await ensureTranscripts(spokenAssets(input.trackIds), options)) && run('add_captions', input, { ...how, on }) !== null;
}

export async function tightenSpeech(input: CommandInput<'tighten_speech'> = {}, { run: how, ...options }: Extra = {}): Promise<boolean> {
  const { id: on } = getSequence();
  return (await ensureTranscripts(spokenAssets(), options)) && run('tighten_speech', input, { ...how, on }) !== null;
}

/** Seconds. To look through a longer film for what moves would take minutes. */
const WATCHED = 1200;

/** What the frame can go with in these clips: faces, and in films without any whatever moves. Without clip ids: in every video on the sequence. Free. */
export async function ensureSubjects(seq: Sequence, clipIds?: readonly string[], signal?: AbortSignal): Promise<void> {
  const clips = allClips(seq).map(({ clip }) => clip).filter((c) => c.kind === 'video' && c.assetId && (!clipIds || clipIds.includes(c.id)));
  const ids = [...new Set(clips.map((c) => c.assetId!))];
  await ensureFaces(ids, signal, (id) => clips.filter((c) => c.assetId === id).map((c) => clipSource(c, seq.fps)));
  const faceless = ids.map(assetOf).filter((a) => a.status === 'ready' && a.duration <= WATCHED && !a.worth?.along && !a.faces?.samples.some((found) => found.length) && shareInSight(a, seq) < 0.98);
  // Without it, such a shot only shows its middle.
  await Promise.all(faceless.map(({ id }) => measure(id, ['worth'], signal).catch(() => signal?.throwIfAborted())));
}

/** Keeps people in the picture by panning with them, and where nobody is seen what moves. Without clip ids: every video on the open sequence. */
export async function followPeople(input: CommandInput<'auto_reframe'> = {}, { run: how, signal }: Extra = {}): Promise<boolean> {
  const seq = getSequence();
  await ensureSubjects(seq, input.clipIds, signal);
  return run('auto_reframe', input, { ...how, on: seq.id }) !== null;
}

/** The see-through version of a picture or video. Null when the person said no to the price. */
export function removeBackground(assetId: string, request: Partial<MakeRequest> = {}, options: MakeOptions = {}): Promise<Asset | null> {
  const asset = assetOf(assetId);
  const isImage = asset.kind === 'image';
  return makeAndWait({ capability: isImage ? 'remove-background' : 'remove-video-background', name: cutoutName(asset), role: 'cutout', binId: asset.binId, ...request, inputs: isImage ? { image: assetId } : { video: assetId } }, options);
}

/**
 * Changes the media inside a clip with AI and puts the result in its place, keeping position, timing and effects. Only
 * the part the clip uses is sent, and paid for, when the model allows that. The original stays with the clip as another take.
 * A voice is changed where it is heard, which can be a clip of its own. `whole`: the result is painted to fill the frame, so the clip shows all of it.
 * `everywhere`: a voice changes in every clip of its recording, for one request.
 */
export async function remakeClip(clipId: string, request: Omit<MakeRequest, 'inputs'> & { inputs?: MakeRequest['inputs'] }, { run: how, whole, everywhere, ...options }: Extra & { whole?: boolean; everywhere?: boolean } = {}): Promise<Asset | null> {
  const seq = getSequence();
  const { assets } = getProject();
  const sound = hears(request.capability);
  const found = findClip(seq, clipId)?.clip;
  const clip = found && sound ? voiceClip(seq, assets, found) : found;
  const asset = clip?.assetId ? assets[clip.assetId] : undefined;
  if (!clip || !asset) throw new ApiFailure('invalid', 'Pick a clip with a video, picture or sound first.', undefined, 422);
  if (sound && !asset.hasAudio) throw new ApiFailure('invalid', `Nothing is heard in "${clip.name}".`, undefined, 422);
  const fps = exactFps(seq.fps);
  const { from, to } = stretchOf(sound && everywhere ? [clip, ...clipsHeardWith(seq, asset.id)] : [clip], fps);
  const made = await make({ ...request, inputs: { [slotFor(request.capability, asset.kind)]: asset.id, ...request.inputs }, params: { ...(asset.kind === 'image' ? {} : { from, to }), ...request.params } }, { ...options, quiet: true });
  if (!made) return null;
  const result = await made.done;
  // While this was being made, the clip may have been removed or given other media.
  const shown = sound ? giveSound(everywhere ? { from, to, fps, on: seq.id } : { clipId }, asset.id, result.id, CAPABILITY_NAMES[request.capability], how)?.shown : giveVersion(clipId, asset.id, result.id, { ...how, whole }) === 'shown';
  if (!shown) toast(`"${result.name}" is in your library.`, { tone: 'ai', detail: 'The clip it was made for has changed, so it was not swapped in.' });
  return result;
}

export interface Split {
  /** Under this clip, the parts take the place of its sound, each on a track of its own. */
  clipId?: string | undefined;
  /** Every clip of the same recording as well. */
  everywhere?: boolean | undefined;
  /** A file of the library. Its parts only go there. */
  assetId?: string | undefined;
  /** Names of other parts than the voice, the music and the effects. */
  parts?: readonly string[] | undefined;
  modelId?: string | undefined;
}

/** Splits what is heard into its voice, music and effects. `laid`: where they are on the timeline, if anywhere. Null when the person said no to the price. */
export async function splitSound({ clipId, everywhere, assetId, parts, modelId }: Split, { run: how, ...options }: Extra = {}): Promise<{ parts: Asset[]; laid: ReturnType<typeof giveParts> } | null> {
  const seq = getSequence();
  const fps = exactFps(seq.fps);
  const clip = clipId ? findClip(seq, clipId)?.clip : undefined;
  if (clipId && !clip) throw new ApiFailure('not_found', 'That clip is no longer there.', undefined, 404);
  const asset = assetOf(clip ? (clip.assetId ?? '') : (assetId ?? ''));
  if (!asset.hasAudio) throw new ApiFailure('invalid', `Nothing is heard in "${asset.name}".`, undefined, 422);
  const stretch = clip && stretchOf(everywhere ? [clip, ...clipsOf(seq, getProject().assets, asset.id)] : [clip], fps);
  const made = await make({
    capability: 'split-sound', name: asset.name, binId: asset.binId, inputs: { audio: asset.id }, ...(stretch ? { params: { ...stretch } } : {}), ...(parts?.length ? { prompt: parts.join('; ') } : {}), ...(modelId ? { modelId } : {}),
  }, { ...options, quiet: true });
  if (!made) return null;
  const all = await made.all;
  const where: For | null = !stretch ? null : everywhere ? { ...stretch, fps, on: seq.id } : { clipId: clip!.id };
  return { parts: all, laid: where && giveParts(where, asset.id, all, how) };
}
