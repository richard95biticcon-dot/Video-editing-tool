/** A recording of a voice the way a studio would hand it over: what to set because of what was measured in it, and how to say so. */
import { volumeOf } from './balance';
import { evenedLoudness } from './levels';
import { soundGroup, soundRole } from './sounds';
import { allClips } from './timeline';
import type { Asset, Clip, Project, Sequence, SpokenLevel, StudioSettings, VoiceSound } from './types';

/** LUFS of a voice at a normal level, so that recordings from different places sound equally loud. */
export const VOICE_LEVEL = -16;

/** Samples at 48 kHz in which a voice is taken apart into its pitches, both where its noise is measured and where it is taken out. */
export const VOICE_WINDOW = 1024;
const RATE = 48_000;
const BINS = VOICE_WINDOW / 2 + 1;
/** The first pitch of every band of noise. Bands are a sixth of an octave wide, and the lowest hold a single pitch. */
export const NOISE_BANDS: readonly number[] = (() => {
  const starts = [0];
  for (let at = 1; at < BINS; at = Math.max(at + 1, Math.round(at * 2 ** (1 / 6)))) starts.push(at);
  return starts;
})();

/** The strength of a noise at every pitch, both ears together, from what was measured of it. */
export function noisePower(noise: readonly number[]): Float64Array {
  const power = new Float64Array(BINS);
  NOISE_BANDS.forEach((from, i) => power.fill(10 ** ((noise[i] ?? -200) / 10) * VOICE_WINDOW, from, NOISE_BANDS[i + 1] ?? BINS));
  return power;
}

/** How much of a pitch an ear hears next to one of 1 kHz, in power: the A curve. */
export function heardAt(hz: number): number {
  const f = hz * hz;
  const a = (12_194 ** 2 * f * f) / ((f + 20.6 ** 2) * Math.sqrt((f + 107.7 ** 2) * (f + 737.9 ** 2)) * (f + 12_194 ** 2));
  return 1.585 * a * a;
}

/** Mains current is heard up to here, Hertz. */
const HUM_ENDS = 500;

/** How loud the noise is to an ear, next to the voice, dB. A hum has a filter of its own, so with one only what lies above it counts. */
export function noiseLevel({ noise, hum }: VoiceSound, loudness: number): number {
  const power = noisePower(noise).reduce((sum, p, bin) => {
    const hz = (bin * RATE) / VOICE_WINDOW;
    return hum && hz < HUM_ENDS ? sum : sum + p * heardAt(hz);
  }, 0);
  return 10 * Math.log10((2 * power) / (VOICE_WINDOW * (BINS - 1)) + 1e-12) - loudness;
}

/** Nothing below `least`, which nobody would hear, and no more than `most`, from where on a voice sounds processed. In steps of 5%. */
const amount = (wanted: number, least: number, most: number): number => (wanted < least ? 0 : Math.round(Math.min(most, wanted) * 20) / 20);

/** What this recording needs, each only as far as it does. `loudness` is that of the recording, LUFS, and `levels` that of its passages, if they are known. */
export function studioSettings(voice: VoiceSound, loudness: number, levels?: readonly SpokenLevel[]): StudioSettings {
  const { rumble, hum, sharp, room, quiet, loud } = voice;
  return {
    highpass: rumble > -15 ? 100 : rumble > -38 ? 80 : 0,
    // 40 dB at 1. What is 74 dB below the voice nobody hears.
    deHum: hum ? amount((hum.level + 74) / 40, 0.2, 1) : 0,
    humHz: hum?.hz ?? 50,
    deNoise: amount((noiseLevel(voice, loudness) + 62) / 24, 0.15, 0.7),
    deReverb: amount((room + 24) / 14, 0.2, 0.7),
    // An ordinary S stays 7 dB below the voice, and at 1 the filter takes 16 dB off a sharp one.
    deEss: amount((sharp + 7) / 16, 0.1, 0.7),
    // Words are 5 to 7 dB apart when somebody speaks evenly.
    compress: amount((loud - quiet - 4) / 13, 0.1, 0.7),
    volume: Math.round(Math.min(12, Math.max(-60, VOICE_LEVEL - evenedLoudness(loudness, levels))) * 10) / 10,
    ...(levels?.length && { even: true }),
  };
}

type Part = Exclude<keyof StudioSettings, 'humHz'>;

/** What Studio voice sets, as the sliders for it are called and as it is called in a sentence. */
export const STUDIO_PARTS: readonly { key: Part; name: string; noun: string }[] = [
  { key: 'deNoise', name: 'Noise', noun: 'noise' }, { key: 'deHum', name: 'Hum', noun: 'hum' }, { key: 'highpass', name: 'Rumble', noun: 'rumble' }, { key: 'deReverb', name: 'Room', noun: 'room' },
  { key: 'deEss', name: 'S sounds', noun: 'S sounds' }, { key: 'even', name: 'Passages', noun: 'passages' }, { key: 'compress', name: 'Even out', noun: 'evenness of the words' },
  { key: 'volume', name: 'Volume', noun: 'volume' },
];

/** What was heard in a recording, for everything that can be set. */
export function studioFindings(voice: VoiceSound, loudness: number, levels?: readonly SpokenLevel[]): Record<Part, string> {
  const sharp = Math.round(voice.sharp);
  const under = -Math.round(noiseLevel(voice, loudness));
  const off = levels?.flatMap(({ by }) => (by ? Math.abs(by) : [])) ?? [];
  return {
    deNoise: under > 70 ? 'none' : `${under} dB under the voice`,
    deHum: voice.hum ? `a tone at ${Math.round(voice.hum.hz)} Hz` : 'none',
    highpass: voice.rumble > -38 ? 'steps, wind or traffic' : 'none',
    deReverb: voice.room > -24 ? 'words ring on' : 'none',
    deEss: sharp < -1 ? `${-sharp} dB under the voice` : sharp > 1 ? `${sharp} dB over the voice` : 'as loud as the voice',
    even: off.length ? `${off.length} up to ${Math.max(...off)} dB off` : levels ? 'equally loud' : 'not known yet',
    compress: `words ${Math.round(voice.loud - voice.quiet)} dB apart`,
    volume: `was ${loudness.toFixed(1)} LUFS`,
  };
}

/** A setting the way its slider shows it. */
export function studioValue(key: Part, value: StudioSettings[Part]): string {
  if (typeof value !== 'number') return value ? 'even' : 'as recorded';
  return key === 'volume' ? `${value > 0 ? '+' : ''}${Math.round(value * 10) / 10} dB` : key === 'highpass' ? `${Math.round(value)} Hz` : `${Math.round(value * 100)}%`;
}

/** What is set at the moment. Of a volume that moves it is the highest. */
export function studioNow(clip: Clip): StudioSettings {
  const { highpass, compress, even, deHum = 0, humHz = 50, deNoise = 0, deReverb = 0, deEss = 0 } = clip.audio;
  return { highpass, deHum, humHz, deNoise, deReverb, deEss, compress, volume: volumeOf(clip), ...(even && { even }) };
}

/** What was changed by hand after Studio voice had set it. */
export function changedSince(clip: Clip): Part[] {
  const set = clip.audio.studio?.set;
  const now = studioNow(clip);
  return set ? STUDIO_PARTS.map(({ key }) => key).filter((key) => now[key] !== set[key] || (key === 'deHum' && now.humHz !== set.humHz)) : [];
}

export interface VoiceClip {
  clip: Clip;
  asset: Asset;
}

/** Those of the clips in which somebody may speak: a sound of their own that is neither music nor an effect. */
export function voicesAmong(assets: Project['assets'], seq: Sequence, ids: readonly string[]): VoiceClip[] {
  return allClips(seq).flatMap(({ clip, track }) => {
    const asset = ids.includes(clip.id) ? assets[clip.assetId ?? ''] : undefined;
    return asset?.hasAudio && (asset.role ?? soundRole(asset)) !== 'sfx' && soundGroup(track, asset) !== 'music' ? [{ clip, asset }] : [];
  });
}

/** Other clips of these recordings where Studio voice is not switched as it is here, so that the voice would change at a cut. */
export function otherwiseSet(seq: Sequence, voices: readonly VoiceClip[], on: boolean): string[] {
  const files = new Set(voices.map(({ asset }) => asset.id));
  const chosen = new Set(voices.map(({ clip }) => clip.id));
  return allClips(seq).filter(({ clip, track }) => !track.locked && !clip.audio.muted && files.has(clip.assetId ?? '') && !chosen.has(clip.id) && !clip.audio.studio === on).map(({ clip }) => clip.id);
}
