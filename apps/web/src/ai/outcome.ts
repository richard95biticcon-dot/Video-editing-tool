/** What each kind of generation gives: a sound, a picture or a video, what it is for, and how long it can be. */
import type { Asset, AssetKind, AssetRole, Capability, ModelParam, TrackRole } from '@cutroom/core';

export type Params = Record<string, string | number | boolean>;

const SOUND = new Set<Capability>(['voiceover', 'music', 'sound-effect', 'clean-voice', 'change-voice', 'split-sound']);
const STILL = new Set<Capability>(['text-to-image', 'edit-image', 'remove-background', 'upscale-image']);
const HEARS = new Set<Capability>(['clean-voice', 'change-voice', 'split-sound']);
/** Whether this works on what is heard, also when that belongs to a film. */
export const hears = (c: Capability): boolean => HEARS.has(c);
/** Whether the sound of a file has something in it for this. Nobody talks in music, and an effect has no parts. */
export const isInSound = (c: Capability, { hasAudio, role }: Pick<Asset, 'hasAudio' | 'role'>): boolean => !!hasAudio && role !== 'sfx' && (c === 'split-sound' || role !== 'music');
/** What a file goes in as. */
export const slotFor = (c: Capability, kind: AssetKind): 'image' | 'audio' | 'video' => (kind === 'image' ? 'image' : kind === 'audio' || hears(c) ? 'audio' : 'video');
/** What comes out. */
export const resultKind = (c: Capability): 'audio' | 'image' | 'video' => (SOUND.has(c) ? 'audio' : STILL.has(c) ? 'image' : 'video');

/** What the result is for, unless somebody says otherwise. */
export const ROLES: Partial<Record<Capability, AssetRole>> = {
  voiceover: 'voiceover', 'change-voice': 'voiceover', music: 'music', 'sound-effect': 'sfx', 'remove-background': 'cutout', 'remove-video-background': 'cutout', avatar: 'talking-head', 'text-to-video': 'broll', 'image-to-video': 'broll',
};
/** Which kind of track it belongs on, where that is not the one for pictures. */
export const LANES: Partial<Record<Capability, TrackRole>> = { voiceover: 'voice', 'clean-voice': 'voice', 'change-voice': 'voice', music: 'music', 'sound-effect': 'sfx' };

/** The shortest length on offer that still covers what is wanted. */
export function lengthFor(param: ModelParam, wanted: number): string | number {
  if (param.type === 'select') {
    const lengths = (param.options ?? []).filter((o) => Number.isFinite(parseFloat(String(o.value)))).sort((a, b) => parseFloat(String(a.value)) - parseFloat(String(b.value)));
    return (lengths.find((o) => parseFloat(String(o.value)) >= wanted - 0.01) ?? lengths.at(-1))?.value ?? (param.default as number);
  }
  const step = param.step ?? 1;
  const steps = Math.ceil(wanted / step - 0.001);
  return Math.min(param.max ?? Infinity, Math.max(param.min ?? 0, Number((steps * step).toFixed(4))));
}
