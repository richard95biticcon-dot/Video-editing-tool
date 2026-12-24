import type { Asset, Track } from './types';

/** `Asset.voicedMost` of what has no voice in it stays below this: noise of every kind has nothing of it, and music hardly anything. */
const NOBODY = 0.05;

/** Whether a file was listened to for its words, also when nobody says any. */
export const wasHeard = ({ hasTranscript }: Pick<Asset, 'hasTranscript'>): boolean => hasTranscript !== undefined;

/** Whether somebody speaks in a file: by its words, else by what it sounds like. Undefined while nobody has listened to it. */
export const speaksIn = ({ hasTranscript, voiced, voicedMost = voiced }: Pick<Asset, 'hasTranscript' | 'voiced' | 'voicedMost'>): boolean | undefined =>
  hasTranscript ?? (voicedMost === undefined ? undefined : voicedMost >= NOBODY);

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
  const long = asset.duration > 25;
  // People pause for breath. A longer sound that never goes quiet is music.
  if (long && asset.silences && asset.silences.length < asset.duration / 60) return 'music';
  if (speaksIn(asset) === false) return long ? 'music' : 'sfx';
  return 'voiceover';
}

const SPEECH: ReadonlySet<string> = new Set(['voiceover', 'talking-head', 'testimonial']);
const NOT_SPEECH: ReadonlySet<string> = new Set(['broll', 'product', 'cutout', 'logo', 'music', 'sfx']);

/** What a file is for says that somebody speaks in it, or that nobody does. Undefined when it says neither. */
const meantToSpeak = ({ role, hasTranscript }: Asset): boolean | undefined => (!role ? undefined : SPEECH.has(role) ? true : NOT_SPEECH.has(role) && !hasTranscript ? false : undefined);

/** Whether somebody may speak in a file, wherever it lies. */
export const mayTalk = (asset: Asset): boolean => (asset.kind === 'video' || asset.kind === 'audio') && asset.hasAudio && (meantToSpeak(asset) ?? speaksIn(asset) ?? true);

/**
 * Whether somebody speaks in this media, so that music makes way for it. What it is for decides. Without that everything on the track for voices is
 * one, and so is the sound of a shot, unless somebody has listened and heard only wind or a street.
 */
export function talks(track: Pick<Track, 'role'>, asset: Asset | undefined): boolean {
  const meant = asset && meantToSpeak(asset);
  return meant ?? (track.role === 'voice' || (track.role === 'main' && (!asset || speaksIn(asset) !== false)));
}

/** Whether that is known, and not only likely because of where it lies. Nothing else is turned up like a voice. */
export function surelyTalks(track: Pick<Track, 'role'>, asset: Asset | undefined): boolean {
  if (!talks(track, asset)) return false;
  return !asset || (meantToSpeak(asset) ?? speaksIn(asset) ?? track.role === 'voice');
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
