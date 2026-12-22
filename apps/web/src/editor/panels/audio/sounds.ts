/** Getting sounds and music onto the timeline, and making the free ones. */
import { exactFps, sequenceDuration, type Asset, type Capability, type ModelInfo, type Project } from '@cutroom/core';
import { useMemo } from 'react';
import { create } from 'zustand';
import { makeAndWait, useModels } from '../../../ai/generate';
import type { DragPayload } from '../../../lib/drag';
import { plural } from '../../../lib/format';
import { showError, toast } from '../../../state/app';
import { getProject, getSequence, run, runTogether, select } from '../../../state/project';
import { currentSeconds } from '../../../state/transport';
import { whenUsable } from '../../../state/uploads';
import { audition } from './audition';
import { cues } from './cues';

type Place = Parameters<Extract<DragPayload, { type: 'build' }>['build']>[0];

/** Quieter than a voice, so that it adds to it instead of covering it. */
const SOFT = -8;

const LONG = 20;
/** Music, a sound effect or a voice. Files nobody has sorted go by their length. */
export function soundRole({ kind, role, duration, bpm }: Asset): 'music' | 'sfx' | 'voiceover' | null {
  if (kind !== 'audio') return null;
  if (role === 'music' || role === 'sfx' || role === 'voiceover') return role;
  return bpm || duration >= LONG ? 'music' : 'sfx';
}

export const soundsOf = (assets: Project['assets'], role: 'music' | 'sfx' | 'voiceover'): Asset[] => Object.values(assets).filter((a) => soundRole(a) === role).sort((a, b) => b.createdAt - a.createdAt);

/** The free model on this computer and what it can make. */
export function useBuiltIn(capability: Capability, param: string): { model: ModelInfo | undefined; choices: { value: string; label: string; about?: string }[] } {
  const model = useModels(capability).find((m) => m.provider === 'local' && m.available);
  const choices = useMemo(() => (model?.params.find((p) => p.key === param)?.options ?? []).filter((o) => o.value !== 'auto').map(({ value, label }) => {
    const [name, about] = label.split(': ') as [string, string?];
    return { value: String(value), label: name.charAt(0).toUpperCase() + name.slice(1), ...(about ? { about } : {}) };
  }), [model, param]);
  return { model, choices };
}

/** Sounds that are being made right now, by name. */
export const useMaking = create<Record<string, boolean>>(() => ({}));

interface BuiltIn {
  model: ModelInfo;
  value: string;
  label: string;
}

/** A built-in sound as a file of the library. It is made the first time, which takes a moment and costs nothing. */
async function fileOf({ model, value, label }: BuiltIn): Promise<Asset | null> {
  const made = Object.values(getProject().assets).find((a) => a.role === 'sfx' && a.tags.includes(`built-in ${value}`) && a.status !== 'error');
  if (made) return whenUsable(made.id);
  useMaking.setState({ [value]: true });
  try {
    return await makeAndWait({ capability: 'sound-effect', modelId: model.id, params: { sound: value }, name: label, role: 'sfx', tags: [`built-in ${value}`] }, { approvedUsd: 0, quiet: true });
  } finally {
    useMaking.setState({ [value]: false });
  }
}

function withFile(sound: BuiltIn, use: (asset: Asset) => void): void {
  const { id } = getProject();
  fileOf(sound).then((asset) => asset && getProject().id === id && use(asset)).catch((error) => showError(error, `"${sound.label}" could not be made.`));
}

export const hear = (sound: BuiltIn): void => withFile(sound, audition);

export function put(sound: BuiltIn, place: Place = { at: currentSeconds(), mode: 'place' }): void {
  withFile(sound, (asset) => {
    const done = run('add_clip', { assetId: asset.id, role: 'sfx', volume: SOFT, ...place });
    if (done) select([done.output.clipId]);
  });
}

export function putOnCuts(asset: Asset, sound?: string): void {
  const places = cues(getSequence(), asset, sound);
  if (!places.length) {
    toast('There is no cut to put this on.', { detail: 'Every cut has it already, or this video has no cuts yet.' });
    return;
  }
  const done = runTogether(`${asset.name} on every cut`, (options) => {
    for (const { at, from } of places) run('add_clip', { assetId: asset.id, role: 'sfx', volume: SOFT, at, ...(from ? { from } : {}) }, options);
  });
  if (done) toast(`"${asset.name}" is on ${plural(places.length, 'cut')}.`, { tone: 'ok' });
}

export const putBuiltInOnCuts = (sound: BuiltIn): void => withFile(sound, (asset) => putOnCuts(asset, sound.value));

/** Built-in music as long as the video, from the start of it. */
export async function addMusic(model: ModelInfo, mood: string, label: string): Promise<void> {
  const { id } = getProject();
  const length = sequenceDuration(getSequence()) / exactFps(getSequence().fps);
  try {
    const asset = await makeAndWait({ capability: 'music', modelId: model.id, params: { mood, seconds: Math.min(300, Math.max(10, Math.round(length || 30))) }, name: `${label} music`, role: 'music' }, { approvedUsd: 0, quiet: true });
    if (!asset || getProject().id !== id) return;
    const done = run('add_clip', { assetId: asset.id, role: 'music', at: 0 });
    if (done) toast(`${label} music is under the video.`, { tone: 'ok', detail: 'It goes down by itself when somebody talks. Change that in the mixer.' });
  } catch (error) {
    showError(error, 'The music could not be made.');
  }
}
