/** Music to put under what the studios make: a few moods, and what a generator is asked for. */
import type { Asset } from '@cutroom/core';
import type { MakeRequest } from '../ai/generate';

export type Mood = 'upbeat' | 'chill' | 'driving' | 'warm' | 'tense';
export const MOODS: { id: Mood; name: string; about: string }[] = [
  { id: 'upbeat', name: 'Upbeat', about: 'Light and moving. The safe choice for demos and lists.' },
  { id: 'warm', name: 'Warm', about: 'Soft and close, for stories and reviews.' },
  { id: 'driving', name: 'Driving', about: 'A steady push, for comparisons and offers.' },
  { id: 'chill', name: 'Calm', about: 'Stays out of the way of the voice.' },
  { id: 'tense', name: 'Tense', about: 'Holds a question open, for problems and tests.' },
];

const lasting = (seconds: number): number => Math.max(10, Math.min(120, Math.ceil(seconds)));

export function musicRequest(mood: Mood, seconds: number, modelId: string, use: 'ad' | 'clip'): MakeRequest {
  const { name, about } = MOODS.find((m) => m.id === mood)!;
  return {
    capability: 'music', name: `${name} bed`, role: 'music', tags: [use], modelId,
    prompt: `Instrumental background music for ${use === 'ad' ? 'a short ad' : 'a short clip in which somebody talks'}. ${about} Starts at once without an intro, leaves room for a voice, ends cleanly.`,
    params: { mood, seconds: lasting(seconds) },
  };
}

const isBuiltIn = ({ ai }: Asset): boolean => ai?.provider === 'local' && ai.capability === 'music';
/** The mood of a built-in piece. Undefined for every other music. */
export const moodOf = (asset: Asset | undefined): unknown => (asset && isBuiltIn(asset) ? asset.ai!.params?.mood : undefined);

/** The built-in piece of this mood that is there already and lasts as long, so that trying them out does not fill the library. */
export const builtIn = (assets: Readonly<Record<string, Asset>>, mood: Mood, seconds: number): Asset | undefined =>
  Object.values(assets).find((a) => moodOf(a) === mood && a.status === 'ready' && a.duration > lasting(seconds) - 0.5);
