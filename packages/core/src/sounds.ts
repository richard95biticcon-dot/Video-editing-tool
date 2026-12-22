import type { Asset } from './types';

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
