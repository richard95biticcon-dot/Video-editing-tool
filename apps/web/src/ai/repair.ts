/**
 * Mending instead of doing it again: words that are said differently, a mouth that matches them, and a new shot for the bad part of a clip. Each of
 * these looks at what is there, puts what `make()` brings into its place, and does so with one ordinary edit. The buttons and the copilot use the
 * same functions.
 */
import {
  clipEnd, clone, correctedWords, exactFps, findClip, framesOf, makeClip, mendFor, personNamed, playMend, positionOf, quietStretch, spokenAnew, stretchesOf, timelineWords, trimHead, trimTail,
  type Asset, type Clip, type CommandInput, type Flaw, type Mend, type Project, type TimelineWord, type Voice, type WordRef,
} from '@cutroom/core';
import { ApiFailure } from '../lib/api';
import { useApp } from '../state/app';
import { fetchTranscript, getProject, getSequence, importAssets, run, settleJob, useProjectStore, type RunResult } from '../state/project';
import { fittingSettings } from './fitting';
import { keepPictures } from './frames';
import { modelsFor, type Made, type MakeRequest } from './generate';
import { handedOn } from './mends';
import { mouthsUnder, type Mouth } from './mouths';
import type { Params } from './outcome';
import { levelOf, type How } from './sound';

const short = (text: string, most: number): string => (text.length > most ? `${text.slice(0, most - 1).trimEnd()}…` : text);
const bare = (name: string): string => name.replace(/\.[^.\s]{2,5}$/, '');

/** What is said in place of some words. It is worked out before the voice is made, because the timeline can change until the voice is there. */
export interface Anew {
  sequenceId: string;
  from: WordRef;
  to: WordRef;
  /** Everything that is spoken, the words around the new ones included. */
  text: string;
  speaker?: string;
}

const refOf = ({ clipId, assetId, index }: TimelineWord): WordRef => ({ clipId, assetId, word: index });

/** `whole`: the sentence around them is spoken as well. Left out: when they would sound cut in otherwise. */
export function sayAnew(words: readonly TimelineWord[], span: { from: number; to: number }, typed: string, whole?: boolean): Anew {
  const { from, to, text } = spokenAnew(words, span, typed, whole);
  const { speaker } = words[span.from]!;
  return { sequenceId: getSequence().id, from: refOf(words[from]!), to: refOf(words[to]!), text, ...(speaker ? { speaker } : {}) };
}

export interface VoiceChoice {
  modelId: string;
  params: Params;
}

/** The voice that spoke for somebody the last time, so that the next line sounds the same. Null when none did, or it cannot be used any more. */
export function lastVoiceOf({ assets, people, voices }: Project, speaker: string | undefined): VoiceChoice | null {
  const person = speaker ? personNamed({ ...(people ? { people } : {}) }, speaker) : undefined;
  if (!person) return null;
  const models = modelsFor('voiceover').filter((m) => m.available);
  const spoken = Object.values(assets).filter(({ id, ai }) => ai?.capability === 'voiceover' && models.some((m) => m.id === ai.model) && voices?.[id]?.some((turn) => turn.person === person.id));
  const last = spoken.sort((a, b) => b.createdAt - a.createdAt)[0]?.ai;
  return last ? { modelId: last.model, params: (last.params ?? {}) as Params } : null;
}

/** The same, and what fits the project for somebody who had no voice yet. */
export function voiceFor(project: Project, speaker: string | undefined): VoiceChoice | null {
  const model = modelsFor('voiceover').find((m) => m.available);
  return lastVoiceOf(project, speaker) ?? (model ? { modelId: model.id, params: fittingSettings(model) } : null);
}

/** What speaks with a certain voice. Null when nothing of its maker can be used. */
export function speaksAs({ id, provider }: Pick<Voice, 'id' | 'provider'>, modelId?: string): VoiceChoice | null {
  const model = modelsFor('voiceover').find((m) => m.available && m.provider === provider && (!modelId || m.id === modelId));
  return model ? { modelId: model.id, params: { ...fittingSettings(model), voiceId: id } } : null;
}

/** The seconds of a recording in which somebody speaks, to copy their voice from. Null when they are alone in it, or nobody can tell. */
export function spokenBy(project: Project, assetId: string, speaker: string | undefined): [start: number, end: number][] | null {
  const words = correctedWords(project, assetId, useProjectStore.getState().transcripts[assetId]?.words ?? []);
  if (!speaker || !words.some((w) => w.speaker && w.speaker !== speaker)) return null;
  return stretchesOf(words, (w) => w.speaker === speaker, project.assets[assetId]?.duration ?? 0).slice(0, 1000).map(({ start, end }) => [start, end]);
}

export const voiceRequest = ({ text, speaker }: Pick<Anew, 'text' | 'speaker'>, { modelId, params }: VoiceChoice): MakeRequest =>
  ({ capability: 'voiceover', modelId, params, prompt: text, role: 'voiceover', name: `${speaker ?? 'New words'}: ${short(text, 40)}` });

// ---------------------------------------------------------------------------------------------------------------------
// Laying the voice

/** Seconds on both sides of the old words that are listened to as well. A word alone says little about how loud somebody talks. */
const AROUND = 8;
/** How far below a voice the sound of a room lies, in dB. Louder is music or traffic, which would be heard to repeat. Quieter is not heard at all. */
const ROOM = { nearest: 12, farthest: 48 };

/** The old words with what the same person says before and after them, as one piece of their clip. Null when they are not on the timeline any more. */
function recordingOf({ from, to }: Anew): Clip | null {
  const { transcripts } = useProjectStore.getState();
  const seq = getSequence();
  const words = timelineWords(getProject(), seq, transcripts);
  const first = words[positionOf(words, from)];
  const clip = first && findClip(seq, first.clipId)?.clip;
  if (!clip) return null;
  const { start, speaker } = first;
  const until = Math.max(...words.filter((w) => w.clipId === clip.id && w.index >= from.word && w.index <= to.word).map((w) => w.end));
  const near = words.filter((w) => w.clipId === clip.id && w.speaker === speaker && w.start > start - AROUND && w.end < until + AROUND);
  const rate = exactFps(seq.fps);
  const piece = clone(clip);
  trimHead(piece, Math.max(0, Math.round(near[0]!.start * rate) - clip.start), seq.fps);
  trimTail(piece, Math.min(0, Math.round(near.at(-1)!.end * rate) - clipEnd(clip)), seq.fps);
  return piece;
}

/** What is measured before the new words can take their place: how far they have to be turned up, and where the room can be heard on its own. */
async function compare(anew: Anew, voice: Asset, signal?: AbortSignal): Promise<Pick<CommandInput<'say_differently'>, 'volume' | 'room'>> {
  const old = recordingOf(anew);
  const recording = getProject().assets[anew.from.assetId];
  if (!old || !recording) return {};
  const frames = (seconds: number): number => Math.max(1, Math.round(seconds * exactFps(getSequence().fps)));
  const level = async (clip: Clip): Promise<number> => (await levelOf([clip], signal)).integrated;
  const before = await level(old);
  const volume = before - await level(makeClip('audio', { id: 'new', start: 0, duration: frames(voice.duration), assetId: voice.id }));
  const quiet = quietStretch(recording, useProjectStore.getState().transcripts[recording.id]?.words ?? []);
  const { ramp: _ramp, ...plain } = old;
  const under = quiet ? before - await level({ ...plain, start: 0, duration: frames(quiet.end - quiet.start), sourceIn: quiet.start, speed: 1, reversed: false, keyframes: {} }) : NaN;
  return {
    ...(Number.isFinite(volume) ? { volume: Math.min(60, Math.max(-60, volume)) } : {}),
    ...(quiet && under >= ROOM.nearest && under <= ROOM.farthest ? { room: { from: quiet.start, to: quiet.end } } : {}),
  };
}

/**
 * Lays a recording of the new words over the old ones, as loud as those and with the sound of their room. `measured` is false when one of the two
 * could not be listened to. The recording stays in the library whatever happens.
 */
export async function layAnew(anew: Anew, voice: Asset, { run: how, signal }: How = {}): Promise<(RunResult<'say_differently'> & { measured: boolean }) | null> {
  const here = () => {
    if (getSequence().id !== anew.sequenceId) throw new ApiFailure('invalid', `"${voice.name}" is in your library, but another timeline is open now.`, 'Open the one with the old words and choose them again.', 0);
  };
  await fetchTranscript(voice.id).catch(() => null);
  here();
  // What was paid for is put to use, also when nobody can tell how loud it is.
  const measured = await compare(anew, voice, signal).catch(() => null);
  signal?.throwIfAborted();
  here();
  const { from, to } = anew;
  const done = run('say_differently', { from, to, assetId: voice.id, ...measured }, how);
  return done && { ...done, measured: measured !== null };
}

// ---------------------------------------------------------------------------------------------------------------------
// The mouth

export function mouthRequest({ clipId, voiceId, footage }: Mouth, seq = getSequence()): MakeRequest {
  const [picture, voice] = [clipId, voiceId].map((id) => findClip(seq, id)!.clip) as [Clip, Clip];
  return { capability: 'lipsync', inputs: { video: picture.assetId!, audio: voice.assetId! }, params: { ...footage }, name: `${bare(picture.name)}, new words` };
}

/** Lays footage with the new mouth over the old one, wherever both clips are by now. Null when one of them is gone. */
export function layMouth({ clipId, voiceId }: Mouth, result: Asset, how?: How['run']): RunResult<'lay_over'> | null {
  const now = mouthsUnder(getProject(), voiceId, [clipId])[0];
  return now ? run('lay_over', { clipId, at: now.at, duration: now.duration, assetId: result.id, from: now.from, speed: now.speed }, how) : null;
}

/** Gives footage with the new mouth its place while it is still being made. The old one is seen until then. */
export function reserveMouth({ clipId, at, duration, from, speed }: Mouth, { jobId }: Pick<Made, 'jobId'>, name: string, how?: How['run']): RunResult<'lay_over'> | null {
  const done = run('lay_over', { clipId, at, duration, from, speed, making: { jobId, name } }, how);
  settled(jobId);
  return done;
}

/** Quick ones can be finished before their place existed. */
export function settled(jobId: string): void {
  const job = useApp.getState().jobs[jobId];
  if (job) settleJob(job);
}

// ---------------------------------------------------------------------------------------------------------------------
// The picture

/** Takes the two good pictures out of the footage and into the library, now that the price is agreed. */
export const withPictures = (footage: Asset, { first, last }: Mend, signal?: AbortSignal) => async ({ later: _later, ...request }: MakeRequest): Promise<MakeRequest> => {
  const [image, endImage] = await keepPictures(footage, last === null ? [first] : [first, last], signal);
  return { ...request, inputs: { image: image!.id, ...(endImage ? { endImage: endImage.id } : {}) } };
};

/** How footage that is on its way is going to play, and what it waits for. */
export function ordered(mend: Pick<Mend, 'seconds' | 'lead' | 'last'>, jobId: string, { params, name = 'New shot' }: Pick<MakeRequest, 'params' | 'name'>) {
  const seconds = Number(params?.seconds) || mend.seconds;
  const play = playMend(mend, seconds);
  // With no picture to arrive at, footage that is long enough is not fitted to its place but cut off at the end.
  return { ...play, making: { jobId, name, ...(mend.last === null && play.speed === 1 ? {} : { seconds }) } };
}

/**
 * Gives a new shot its place over the bad part, wherever that is by now. The old pictures are seen until it is there. Null when the clip is gone,
 * and the shot then only comes into the library.
 */
export function layMend(flaw: Flaw, { jobId, asset }: Made, { params, name = 'Mended' }: MakeRequest, how?: How['run']): RunResult<'lay_over'> | null {
  const seq = getSequence();
  const clip = findClip(seq, flaw.clipId)?.clip;
  const footage = getProject().assets[clip?.assetId ?? ''];
  const mend = clip && mendFor(seq, clip.id, ...framesOf(clip, flaw, seq.fps));
  if (asset && footage) importAssets([{ ...asset, ...handedOn(footage) }], []);
  if (!mend) return null;
  // Hard edges: it meets the good pictures by itself, and a dissolve would let the bad ones shine through.
  const done = run('lay_over', { clipId: clip.id, at: mend.at, duration: mend.duration, ...ordered(mend, jobId, { params, name }), blend: 0 }, how);
  settled(jobId);
  return done;
}
