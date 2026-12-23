/** What the sound buttons do: listen first, then run the edit that uses what was heard. The copilot has the same as tools. */
import { clipEnd, exactFps, heardTracks, loudestMoment, makeTrack, soundGroup, spokenLevels, timelineWords, type Asset, type Clip, type CommandInput, type Loudest, type Project, type Sequence, type Transcripts } from '@cutroom/core';
import { create } from 'zustand';
import { ApiFailure, mediaUrl } from '../lib/api';
import { loadPeaks } from '../lib/media';
import { activeSequence, getProject, getSequence, openedOn, run, useProjectStore, type RunOptions, type RunResult } from '../state/project';
import { runTask, type Work } from '../state/tasks';
import { whenUsable } from '../state/uploads';
import { makeAndWait, modelsFor } from './generate';
import { ensureLevels } from './levels';

/** Large, and only needed once something is listened to. */
const loadEngine = () => import('@cutroom/engine');

export interface How {
  run?: RunOptions;
  signal?: AbortSignal;
}

/** Seconds of a recording that are listened to. More of the same voice measures the same. */
const ENOUGH = 90;
/** Seconds of silence behind a sound, so that a short one is measured as short. */
const TAIL = 0.4;

/** Clips that sound alike: the pieces of one recording, where one person speaks, with the same settings. Effects are each their own. */
function alike(project: Project, seq: Sequence, transcripts: Transcripts): Clip[][] {
  const said = new Map<string, Map<string, number>>();
  for (const { clipId, speaker = '', start, end } of timelineWords(project, seq, transcripts)) {
    const by = said.get(clipId) ?? new Map<string, number>();
    said.set(clipId, by.set(speaker, (by.get(speaker) ?? 0) + end - start));
  }
  const speakerIn = (id: string): string => {
    const [most, ...others] = [...(said.get(id) ?? [])].sort((a, b) => b[1] - a[1]);
    return most && most[1] >= 4 * others.reduce((sum, [, seconds]) => sum + seconds, 0) ? most[0] : '';
  };
  const groups = new Map<string, Clip[]>();
  for (const track of heardTracks(seq, project.assets)) {
    for (const clip of track.clips) {
      const asset = project.assets[clip.assetId ?? ''];
      if (!clip.enabled || clip.audio.muted || !(clip.kind === 'sequence' || asset?.hasAudio)) continue;
      const { volume: _volume, pan: _pan, fadeIn: _in, fadeOut: _out, muted: _muted, studio: _studio, even: _even, balanced: _balanced, ...tone } = clip.audio;
      const part = soundGroup(track, asset) === 'effects' ? [clip.sourceIn, clip.duration, clip.speed] : [speakerIn(clip.id)];
      const key = JSON.stringify([clip.assetId ?? clip.id, tone, ...part]);
      groups.set(key, [...(groups.get(key) ?? []), clip]);
    }
  }
  return [...groups.values()];
}

/** The clips one after the other on a track of their own, at the volume they were recorded with and outside of any sound group. */
function alone(project: Project, seq: Sequence, clips: Clip[]): { project: Project; end: number } {
  let end = 0;
  const most = Math.round(ENOUGH * exactFps(seq.fps));
  const laid = [...clips].sort((a, b) => b.duration - a.duration).flatMap((clip): Clip[] => {
    const duration = Math.min(clip.duration, most - end);
    if (duration <= 0) return [];
    const { 'audio.volume': _volume, 'audio.pan': _pan, ...keyframes } = clip.keyframes;
    const placed = { ...clip, start: end, duration, keyframes, transitionIn: undefined, transitionOut: undefined, audio: { ...clip.audio, volume: 0, pan: 0, fadeIn: 0, fadeOut: 0 } };
    end = clipEnd(placed);
    return [placed];
  });
  const id = `${seq.id} alone`;
  const { buses: _buses, ...plain } = seq;
  return { project: { ...project, sequences: { ...project.sequences, [id]: { ...plain, id, masterVolume: 0, tracks: [makeTrack('audio', { clips: laid })] } }, activeSequenceId: id }, end };
}

/** How loud clips of a sequence are together, before anybody turned them up or down. LUFS, -Infinity when they are silent. */
export async function levelOf(clips: Clip[], signal?: AbortSignal, seq = getSequence()): Promise<{ integrated: number; loudest: number }> {
  const project = getProject();
  const { renderMix, measureLoudness } = await loadEngine();
  const { project: single, end } = alone(project, seq, clips);
  return measureLoudness(await renderMix({ project: single, sequenceId: single.activeSequenceId, mediaUrl, from: 0, to: end + Math.ceil(TAIL * exactFps(seq.fps)), master: false, ...(signal ? { signal } : {}) }));
}

type Levels = CommandInput<'balance_mix'>['levels'];

/** How loud everything on a sequence is, before anybody turned it up or down, and voices with every passage as loud as the others. */
async function listen(seq: Sequence, { signal, progress }: Work): Promise<Levels> {
  progress(0, 'Finding loud and quiet passages');
  const { assets } = getProject();
  const voices = heardTracks(seq, assets).flatMap((track) => track.clips.filter((clip) => soundGroup(track, assets[clip.assetId ?? '']) === 'voice'));
  await ensureLevels(voices.flatMap((clip) => clip.assetId ?? []), signal);
  const project = getProject();
  const groups = alike(project, seq, useProjectStore.getState().transcripts);
  const levels: Levels = [];
  for (const [i, clips] of groups.entries()) {
    const asset = project.assets[clips[0]!.assetId ?? ''];
    progress(i / groups.length, `Listening to ${asset?.name ?? clips[0]!.name}`);
    const even = Boolean(asset && voices.includes(clips[0]!) && spokenLevels(project.assets, asset)?.length);
    const { integrated, loudest } = await levelOf(even ? clips.map((clip) => ({ ...clip, audio: { ...clip.audio, even } })) : clips, signal, seq);
    if (Number.isFinite(integrated)) levels.push({ clipIds: clips.map((c) => c.id), loudness: integrated, loudest, ...(even && { even }) });
  }
  return levels;
}

/** Sets every volume on the open sequence so that the mix is right, from what each sound measures. Null when it was not possible. */
export async function balanceSound({ run: how, signal }: How = {}): Promise<RunResult<'balance_mix'> | null> {
  const { id: on, name } = getSequence();
  const levels = await runTask({ title: `Listening to every sound in ${name}`, kind: 'analyze', ...(signal ? { signal } : {}) }, (work) => listen(activeSequence(openedOn(on)), work)).done;
  if (!levels.length) throw new ApiFailure('invalid', `Nothing in "${name}" can be heard.`, 'Add a voice or music, or switch muted clips on.', 0);
  return run('balance_mix', { levels }, { ...how, on });
}

// ---------------------------------------------------------------------------------------------------------------------
// Built-in sounds

/** Built-in sounds that are being made right now, by the name they have on the server. */
export const useMaking = create<Record<string, boolean>>(() => ({}));

export const builtIn = (project: Project, sound: string): Asset | undefined =>
  Object.values(project.assets).find((a) => a.role === 'sfx' && a.tags.includes(`built-in ${sound}`) && a.status !== 'error');

/** A built-in sound as a file of the library. It is made the first time, which takes a moment and costs nothing. */
export async function builtInSound(sound: string, name: string): Promise<Asset | null> {
  const made = builtIn(getProject(), sound);
  if (made) return whenUsable(made.id);
  const model = modelsFor('sound-effect').find((m) => m.provider === 'local' && m.available);
  if (!model) throw new ApiFailure('unsupported', 'The built-in sounds are not there.', 'Start the app again, or add a sound file of your own.', 404);
  useMaking.setState({ [sound]: true });
  try {
    return await makeAndWait({ capability: 'sound-effect', modelId: model.id, params: { sound }, name, role: 'sfx', tags: [`built-in ${sound}`] }, { approvedUsd: 0, quiet: true });
  } finally {
    useMaking.setState({ [sound]: false });
  }
}

/** What can go with a cut, by the name it has on the server. */
export const CUT_SOUNDS = { whoosh: 'Whoosh', click: 'Click', impact: 'Hit' } as const;
export type CutSound = keyof typeof CUT_SOUNDS;
export const cutSounds = Object.keys(CUT_SOUNDS) as CutSound[];

/** Seconds into a sound at which it is loudest. A new file has its waveform a moment later than its length. */
export async function loudestIn({ id }: Asset): Promise<number> {
  const { files } = await whenUsable(id, undefined, (asset) => Boolean(asset.files.peaks));
  return loudestMoment(await loadPeaks(files.peaks!));
}

/** Puts a sound on cuts, given in seconds, so that its loudest moment falls on them. Null takes off the one that is there. */
export async function soundOnCuts(at: number[], sound: CutSound | null, { run: how }: How = {}): Promise<RunResult<'sound_on_cuts'> | null> {
  const { id } = getProject();
  const asset = sound && (await builtInSound(sound, CUT_SOUNDS[sound]));
  const used = cutSounds.flatMap((name) => builtIn(getProject(), name) ?? []);
  const loudest: Loudest = Object.fromEntries(await Promise.all(used.map(async (a) => [a.id, await loudestIn(a)] as const)));
  return getProject().id === id ? run('sound_on_cuts', { at, assetId: asset?.id ?? null, loudest }, how) : null;
}
