/** Music to put under what the studios make: a few moods, and what a generator is asked for. */
import type { MakeRequest } from '../ai/generate';

export type Mood = 'upbeat' | 'chill' | 'driving' | 'warm' | 'tense';
export const MOODS: { id: Mood; name: string; about: string }[] = [
  { id: 'upbeat', name: 'Upbeat', about: 'Light and moving. The safe choice for demos and lists.' },
  { id: 'warm', name: 'Warm', about: 'Soft and close, for stories and reviews.' },
  { id: 'driving', name: 'Driving', about: 'A steady push, for comparisons and offers.' },
  { id: 'chill', name: 'Calm', about: 'Stays out of the way of the voice.' },
  { id: 'tense', name: 'Tense', about: 'Holds a question open, for problems and tests.' },
];

export function musicRequest(mood: Mood, seconds: number, modelId: string, use: 'ad' | 'clip'): MakeRequest {
  const { name, about } = MOODS.find((m) => m.id === mood)!;
  return {
    capability: 'music', name: `${name} bed`, role: 'music', tags: [use], modelId,
    prompt: `Instrumental background music for ${use === 'ad' ? 'a short ad' : 'a short clip in which somebody talks'}. ${about} Starts at once without an intro, leaves room for a voice, ends cleanly.`,
    params: { mood, seconds: Math.max(10, Math.min(120, Math.ceil(seconds))) },
  };
}
