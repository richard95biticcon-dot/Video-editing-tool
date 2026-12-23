/** Getting sounds and music onto the timeline, and making the free ones. */
import { exactFps, sequenceDuration, type Asset, type Capability, type ModelInfo, type Project } from '@cutroom/core';
import { useMemo } from 'react';
import { makeAndWait, useModels } from '../../../ai/generate';
import { builtInSound, loudestIn } from '../../../ai/sound';
import type { DragPayload } from '../../../lib/drag';
import { plural } from '../../../lib/format';
import { underneath } from '../../../sounds/place';
import { showError, toast } from '../../../state/app';
import { audition } from '../../../state/audition';
import { getProject, getSequence, run, runTogether, select } from '../../../state/project';
import { currentSeconds } from '../../../state/transport';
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
export interface BuiltIns {
  model: ModelInfo | undefined;
  choices: { value: string; label: string; about?: string }[];
}
export function builtIns(models: readonly ModelInfo[], param: string): BuiltIns {
  const model = models.find((m) => m.provider === 'local' && m.available);
  const choices = (model?.params.find((p) => p.key === param)?.options ?? []).filter((o) => o.value !== 'auto').map(({ value, label }) => {
    const [name, about] = label.split(': ') as [string, string?];
    return { value: String(value), label: name.charAt(0).toUpperCase() + name.slice(1), ...(about ? { about } : {}) };
  });
  return { model, choices };
}
export function useBuiltIn(capability: Capability, param: string): BuiltIns {
  const models = useModels(capability);
  return useMemo(() => builtIns(models, param), [models, param]);
}

interface BuiltIn {
  value: string;
  label: string;
}

function withFile({ value, label }: BuiltIn, use: (asset: Asset) => void | Promise<void>): void {
  const { id } = getProject();
  builtInSound(value, label).then((asset) => (asset && getProject().id === id ? use(asset) : undefined)).catch((error) => showError(error, `"${label}" could not be made.`));
}

export const hear = (sound: BuiltIn): void => withFile(sound, audition);

export function put(sound: BuiltIn, place: Place = { at: currentSeconds(), mode: 'place' }): void {
  withFile(sound, (asset) => {
    const done = run('add_clip', { assetId: asset.id, role: 'sfx', volume: SOFT, ...place });
    if (done) select([done.output.clipId]);
  });
}

/** A sound starts on each cut, or `lead` seconds before it. */
export function putOnCuts(asset: Asset, lead = 0): void {
  const places = cues(getSequence(), asset, lead);
  if (!places.length) {
    toast('There is no cut to put this on.', { detail: 'Every cut has it already, or this video has no cuts yet.' });
    return;
  }
  const done = runTogether(`${asset.name} on every cut`, (options) => {
    for (const { at, from } of places) run('add_clip', { assetId: asset.id, role: 'sfx', volume: SOFT, at, ...(from ? { from } : {}) }, options);
  });
  if (done) toast(`"${asset.name}" is on ${plural(places.length, 'cut')}.`, { tone: 'ok' });
}

/** A whoosh passes over the cut, a riser and a drum roll lead up to it. The others start on it. */
const LEADING = new Set(['whoosh', 'riser', 'drumroll']);
export const putBuiltInOnCuts = (sound: BuiltIn): void => withFile(sound, async (asset) => putOnCuts(asset, LEADING.has(sound.value) ? await loudestIn(asset) : 0));

/** Built-in music as long as the video, from the start of it. */
export async function addMusic(model: ModelInfo, mood: string, label: string): Promise<void> {
  const { id } = getProject();
  const length = sequenceDuration(getSequence()) / exactFps(getSequence().fps);
  try {
    const asset = await makeAndWait({ capability: 'music', modelId: model.id, params: { mood, seconds: Math.min(300, Math.max(10, Math.round(length || 30))) }, name: `${label} music`, role: 'music' }, { approvedUsd: 0, quiet: true });
    if (!asset || getProject().id !== id) return;
    const { output, notes } = run('add_clip', { assetId: asset.id, role: 'music', at: 0 }, { strict: true });
    underneath(asset.name, output.clipId, notes[0]);
  } catch (error) {
    showError(error, 'The music could not be made.');
  }
}
