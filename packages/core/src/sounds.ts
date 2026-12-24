import type { Asset, Track } from './types';

const NAMES: [RegExp, 'voiceover' | 'music' | 'sfx'][] = [
  [/\b(voice ?over|vo|voice|narrat\w*|interview|podcast|speech|talk)\b/, 'voiceover'],
  [/\b(sfx|fx|whoosh|swoosh|click|pop|ding|riser|impact|boom|hit|bell|beep|sound effects?)\b/, 'sfx'],
  [/\b(music|song|track|beats?|instrumental|bgm|soundtrack|lo-?fi|\d{2,3} ?bpm|theme|jingle|melody)\b/, 'music'],
];

/** What a sound most likely is when nobody said so: by its name, then by how it sounds. Undefined for anything with a picture. */
export function soundRole(asset: Asset): 'voiceover' | 'music' | 'sfx' | undefined {
  if (asset.kind !== 'audio') return undefined;
  const name = asset.name.toLowerCase().replace(/\.\w+$/, '').replace(/[_.\-]+/g, ' ');
  const named = NAMES.find(([words]) => words.test(name));
  if (named) return named[1];
  if (asset.hasTranscript) return 'voiceover';
  if (asset.duration < 4) return 'sfx';
  // People pause for breath. A longer sound that never goes quiet is music.
  return asset.duration > 25 && asset.silences && asset.silences.length < asset.duration / 60 ? 'music' : 'voiceover';
}

const SPEECH: ReadonlySet<string> = new Set(['voiceover', 'talking-head', 'testimonial']);
const NOT_SPEECH: ReadonlySet<string> = new Set(['broll', 'product', 'cutout', 'logo', 'music', 'sfx']);

/** Whether somebody speaks in this media, so that music makes way for it. What it is for decides; without that, its track does. */
export function talks(track: Pick<Track, 'role'>, asset: Asset | undefined): boolean {
  if (asset?.role && SPEECH.has(asset.role)) return true;
  if (asset?.role && NOT_SPEECH.has(asset.role) && !asset.hasTranscript) return false;
  return track.role === 'voice' || track.role === 'main';
}

/** Music or an effect, and nobody has found words in it: nothing that could be worth listening through. */
export const isBacking = ({ role, hasTranscript }: Pick<Asset, 'role' | 'hasTranscript'>): boolean => (role === 'music' || role === 'sfx') && !hasTranscript;

export const SOUND_GROUPS = ['voice', 'music', 'effects'] as const;
export type SoundGroup = (typeof SOUND_GROUPS)[number];

/** Whether a sound is somebody speaking, music, or anything else that can be heard. */
export function soundGroup(track: Pick<Track, 'role'>, asset: Asset | undefined): SoundGroup {
  if (talks(track, asset)) return 'voice';
  const role = asset?.role ?? (asset && soundRole(asset));
  return role === 'music' || (track.role === 'music' && role !== 'sfx') ? 'music' : 'effects';
}
