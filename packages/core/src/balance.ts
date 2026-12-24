/** A mix in which every word is understood: how far each sound has to go up or down, worked out from what was measured. */
import { busOf, gainOf } from './buses';
import { heardFrom, playedLoudness, spokenLevels } from './levels';
import { soundGroup, type SoundGroup } from './sounds';
import { heardTracks, type ClipLocation } from './timeline';
import { SILENCE_DB, type Asset, type Clip, type Project, type Sequence, type Track } from './types';

/** LUFS that every voice is brought to. The whole mix is brought to its own loudness afterwards, so a lower level does as well when one is too quiet for this. */
const VOICE = -16;
const LOWEST_VOICE = -32;
/** The most a clip can be turned up. */
const MOST = 12;
/** Decibels that music stays below the voice while nobody speaks, and while somebody does. */
const MUSIC_ALONE = 6;
const MUSIC_UNDER = 18;
/** What sounds for longer than this many seconds is a background and not an accent. */
const ACCENT = 4;
/** Decibels a background has to be below the voice, and how far below it is put when it is not. */
const BACKGROUND = { least: 14, wanted: 18 };
/** Smaller steps than this nobody hears. */
const HEARD = 0.5;

/** Clips that sound alike, such as all pieces of one recording, measured with everything but their volume. */
export interface Level {
  clipIds: string[];
  /** LUFS. */
  loudness: number;
  /** LUFS of the loudest 0.4 seconds. */
  loudest: number;
}

export interface Change {
  clip: Clip;
  track: Track;
  asset: Asset | undefined;
  group: SoundGroup;
  /** Decibels to add to its volume. */
  by: number;
}

export interface Balance {
  changes: Change[];
  /** Every clip with a voice, also those that were right. */
  spoken: Pick<Change, 'clip' | 'track'>[];
  /** Tracks with music that has to learn to make way. */
  duck: Track[];
  /** Recordings, or people, whose voices were compared. */
  voices: number;
  /** Those that stay quieter than the rest, because they cannot be turned up any further. */
  faint: Clip[];
}

/** Makes the voices of a new video equally loud, as balancing would. `by` is what each is turned up or down, and `loudness` what it has then. */
export function levelVoices(voices: readonly Pick<Asset, 'loudness'>[]): { by: number; loudness?: number }[] {
  const to = Math.max(LOWEST_VOICE, Math.min(VOICE, ...voices.flatMap((v) => (v.loudness === undefined ? [] : v.loudness + MOST))));
  return voices.map(({ loudness }) => {
    if (loudness === undefined) return { by: 0 };
    const by = Math.abs(to - loudness) < HEARD ? 0 : Math.round((to - loudness) * 10) / 10;
    return { by, loudness: loudness + by };
  });
}

/** Decibels for music that starts out beside these voices: as far below them as after balancing. The lower one while somebody speaks is up to its track. */
export function musicBeside(music: Pick<Asset, 'loudness'>, voices: readonly Pick<Asset, 'loudness'>[]): number {
  if (!voices.length) return 0;
  const known = voices.flatMap((v) => v.loudness ?? []);
  if (music.loudness === undefined || !known.length) return -MUSIC_ALONE - 2;
  const voice = 10 * Math.log10(known.reduce((sum, l) => sum + 10 ** (l / 10), 0) / known.length);
  return Math.round(Math.min(MOST, Math.max(-30, voice - MUSIC_ALONE - music.loudness)) * 10) / 10;
}

const yields = ({ duck }: Track): boolean => duck.enabled && duck.amount >= MUSIC_ALONE;
/** Decibels that music goes down by while somebody speaks, once it has been told to. */
export const duckBy = (track: Track): number => (yields(track) ? track.duck.amount : Math.max(track.duck.amount, MUSIC_UNDER - MUSIC_ALONE + 2));

/** What the volume is set to, at its highest when it is animated. */
export function volumeOf({ audio, keyframes }: Clip): number {
  const keys = keyframes['audio.volume'];
  return keys?.length ? Math.max(...keys.map((k) => k.v)) : audio.volume;
}

/** Turns a clip up or down, with every point of a volume that was animated. What is silent stays silent. */
export function turnBy({ audio, keyframes }: Clip, by: number): void {
  const moved = (db: number) => (db <= SILENCE_DB ? db : Math.min(MOST, Math.max(SILENCE_DB, db + by)));
  audio.volume = moved(audio.volume);
  for (const key of keyframes['audio.volume'] ?? []) key.v = moved(key.v);
}

/** The recording that a clip is heard with, whatever was done to its picture. */
const heardIn = (assets: Project['assets'], { assetId = '' }: Clip): string => (assets[assetId] ? heardFrom(assets, assets[assetId]).recording.id : assetId);

/** Remembers that the volume of a clip was set next to all the others. */
export const markBalanced = (assets: Project['assets'], clip: Clip): void => void (clip.audio.balanced = { assetId: heardIn(assets, clip), volume: volumeOf(clip) });

/** Whether a clip still has the volume that "Balance everything" gave it, for the recording it did that for. */
export const isBalanced = (assets: Project['assets'], clip: Clip): boolean =>
  clip.audio.balanced?.volume === volumeOf(clip) && clip.audio.balanced.assetId === heardIn(assets, clip);

/** An ad or a clip of the studios. Its voices are equally loud from the start. */
const madeByApp = ({ variant, built }: Sequence): boolean => Boolean(variant ?? built?.clip);

/** Whether the volumes of a timeline were set next to each other, by balancing or when the app made it. What comes later has to fit in. */
export const isMixed = (assets: Project['assets'], seq: Sequence): boolean => madeByApp(seq) || seq.tracks.some((t) => t.clips.some((c) => isBalanced(assets, c)));

/** Turns a clip by as much as its new recording is quieter or louder than the one before, which it played at `was`. Returns the decibels. */
export function keepLevel(assets: Project['assets'], clip: Clip, was: number | undefined, balanced: boolean): number {
  const now = playedLoudness(assets, clip);
  if (was === undefined || now === undefined) return 0;
  const by = Math.abs(was - now) < HEARD ? 0 : Math.round((was - now) * 10) / 10;
  turnBy(clip, by);
  if (balanced) markBalanced(assets, clip);
  return by;
}

/**
 * How a voice is set that joins others which were set next to each other, by balancing or when the app made the video: as loud as they are, and more of
 * one of them just like that one. Undefined where there are no such voices, or nobody has measured them.
 */
export function voiceAmong({ assets }: Pick<Project, 'assets'>, seq: Sequence, { clip, track }: Pick<ClipLocation, 'clip' | 'track'>): { volume: number; even: boolean } | undefined {
  const isVoice = (on: Track, c: Clip) => soundGroup(on, assets[c.assetId ?? '']) === 'voice';
  if (!isVoice(track, clip)) return undefined;
  const others = heardTracks(seq, assets).flatMap((on) => {
    const gain = gainOf(seq, on, assets);
    return on.clips.flatMap((c) => (c.id !== clip.id && c.enabled && !c.audio.muted && isVoice(on, c) && volumeOf(c) > SILENCE_DB && (madeByApp(seq) || isBalanced(assets, c)) ? [{ clip: c, level: volumeOf(c) + gain }] : []));
  }).filter((o) => o.level > SILENCE_DB);
  const own = gainOf(seq, track, assets);
  if (own <= SILENCE_DB) return undefined;
  const set = (level: number, even: boolean) => ({ volume: Math.round(Math.min(MOST, Math.max(SILENCE_DB + 1, level - own)) * 10) / 10, even });
  const twin = others.find((o) => heardIn(assets, o.clip) === heardIn(assets, clip));
  if (twin) return set(twin.level, Boolean(twin.clip.audio.even));
  const even = others.some((o) => o.clip.audio.even) && Boolean(spokenLevels(assets, assets[clip.assetId!]!)?.length);
  const loudness = playedLoudness(assets, { ...clip, audio: { ...clip.audio, even } });
  const known = others.flatMap((o) => {
    const played = playedLoudness(assets, o.clip);
    return played === undefined ? [] : [{ power: 10 ** ((played + o.level) / 10), frames: o.clip.duration }];
  });
  if (loudness === undefined || !known.length) return undefined;
  const frames = known.reduce((sum, k) => sum + k.frames, 0);
  return set(10 * Math.log10(known.reduce((sum, k) => sum + k.power * k.frames, 0) / frames) - loudness, even);
}

/**
 * LUFS at which a sound group comes in, before anything is done to the group: what its recordings measure at the volume they are set to, and the longer
 * one lasts, the more it counts. Undefined while none of them was measured. Listening to one track alone does not change it.
 */
export function busLoudness({ assets }: Pick<Project, 'assets'>, seq: Sequence, busId: string): number | undefined {
  let [power, frames] = [0, 0];
  for (const track of seq.tracks) {
    if (track.muted || track.volume <= SILENCE_DB || busOf(seq, track, assets).id !== busId) continue;
    for (const clip of track.clips) {
      const loudness = playedLoudness(assets, clip);
      const volume = volumeOf(clip);
      if (loudness === undefined || !clip.enabled || clip.audio.muted || volume <= SILENCE_DB) continue;
      power += clip.duration * 10 ** ((loudness + volume + track.volume) / 10);
      frames += clip.duration;
    }
  }
  return frames ? 10 * Math.log10(power / frames) : undefined;
}

/** `fps` is that of the sequence, exact. */
export function balance({ assets }: Pick<Project, 'assets'>, seq: Sequence, levels: readonly Level[], fps: number): Balance {
  const measured = new Map(levels.flatMap((level) => level.clipIds.map((id) => [id, level] as const)));
  const heard = heardTracks(seq, assets).flatMap((track) => {
    const gain = gainOf(seq, track, assets);
    return track.clips.flatMap((clip) => {
      const level = measured.get(clip.id);
      const volume = volumeOf(clip);
      if (!level || !clip.enabled || clip.audio.muted || volume <= SILENCE_DB || gain <= SILENCE_DB) return [];
      const asset = assets[clip.assetId ?? ''];
      return [{ clip, track, gain, asset, group: soundGroup(track, asset), level, volume }];
    });
  });
  const voices = heard.filter((h) => h.group === 'voice');
  const voice = Math.max(LOWEST_VOICE, Math.min(VOICE, ...voices.map((v) => v.level.loudness + v.gain + MOST)));
  const spoken = (clip: Clip) => voices.some((v) => v.clip.start < clip.start + clip.duration && v.clip.start + v.clip.duration > clip.start);
  const wanted = ({ clip, track, gain, group, level, volume }: (typeof heard)[number]): number => {
    if (group === 'voice') return voice - level.loudness - gain;
    // Without anyone speaking the music is what people came to hear.
    if (group === 'music') return voice - (voices.length ? Math.max(MUSIC_ALONE, MUSIC_UNDER - duckBy(track)) : 0) - level.loudness - gain;
    const background = clip.duration / fps > ACCENT && spoken(clip);
    const [now, most, to] = background ? [level.loudness, voice - BACKGROUND.least, voice - BACKGROUND.wanted] : [level.loudest, voice, voice - 1];
    return now + volume + gain > most ? to - now - gain : volume;
  };
  return {
    changes: heard.flatMap((h) => {
      const to = Math.round(Math.min(MOST, Math.max(SILENCE_DB + 1, wanted(h))) * 10) / 10;
      return Math.abs(to - h.volume) < HEARD ? [] : [{ clip: h.clip, track: h.track, asset: h.asset, group: h.group, by: to - h.volume }];
    }),
    spoken: voices.map(({ clip, track }) => ({ clip, track })),
    duck: voices.length ?[...new Set(heard.filter((h) => h.group === 'music' && !yields(h.track)).map((h) => h.track))] : [],
    voices: new Set(voices.map((v) => v.level)).size,
    faint: voices.filter((v) => wanted(v) > MOST + 1).map((v) => v.clip),
  };
}
