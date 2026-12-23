/**
 * Sound groups: every track plays into one of them, and they play into the whole. People and the AI call them groups. The code says bus, because clips
 * have groups as well. Voice, music and effects are always there, and a sequence only stores what somebody set.
 */
import { SOUND_GROUPS, soundGroup, type SoundGroup } from './sounds';
import { SILENCE_DB, type Bus, type Project, type Sequence, type Track, type TrackRole } from './types';
import { clone } from './util';

type Assets = Project['assets'];
type Buses = Pick<Sequence, 'buses'>;

const NAMES: Record<SoundGroup, string> = { voice: 'Voice', music: 'Music', effects: 'Effects' };
/** Tracks that are made for one kind of sound. Where any other one plays depends on what lies on it. */
const MADE_FOR: Partial<Record<TrackRole, SoundGroup>> = { voice: 'voice', music: 'music', sfx: 'effects' };

/** What is done to the sound of a group, apart from its level and its balance. */
export const TREATMENT = ['highpass', 'deHum', 'deNoise', 'deReverb', 'deEss', 'eqLow', 'eqMid', 'eqHigh', 'compress'] as const satisfies readonly (keyof Bus)[];

export const makeBus = (fields: Pick<Bus, 'id' | 'name'> & Partial<Bus>): Bus => ({
  volume: 0, pan: 0, muted: false, solo: false, highpass: 0, deHum: 0, humHz: 50, deNoise: 0, deReverb: 0, deEss: 0, eqLow: 0, eqMid: 0, eqHigh: 0, compress: 0, ...fields,
});

/** Whether it is one of the three that are always there. */
export const isStanding = (id: string): id is SoundGroup => (SOUND_GROUPS as readonly string[]).includes(id);

/** The groups of a sequence: the three that are always there, then those somebody made. */
export const busesOf = ({ buses = [] }: Buses): Bus[] => [
  ...SOUND_GROUPS.map((id) => buses.find((b) => b.id === id) ?? makeBus({ id, name: NAMES[id] })),
  ...buses.filter((b) => !isStanding(b.id)),
];

/** Where a track plays as long as nobody chose: what it is made for, or else what most of the time on it is. */
export function usualBus(track: Pick<Track, 'role' | 'clips'>, assets: Assets): SoundGroup {
  const made = track.role && MADE_FOR[track.role];
  if (made) return made;
  const frames: Record<SoundGroup, number> = { voice: 0, music: 0, effects: 0 };
  for (const { assetId = '', kind, duration } of track.clips) if (kind === 'sequence' || assets[assetId]?.hasAudio) frames[soundGroup(track, assets[assetId])] += duration;
  const most = SOUND_GROUPS.reduce((a, b) => (frames[b] > frames[a] ? b : a));
  return frames[most] ? most : track.role === 'main' ? 'voice' : 'effects';
}

/** The group a track plays into. One that was chosen and is not there any more does not count. */
export function busOf(seq: Buses, track: Pick<Track, 'role' | 'clips' | 'bus'>, assets: Assets): Bus {
  const buses = busesOf(seq);
  return (track.bus && buses.find((b) => b.id === track.bus)) || buses.find((b) => b.id === usualBus(track, assets))!;
}

/** Tracks with something to hear on them: those for pictures whose clips bring a sound, and all that are made for sound. */
export function soundTracks({ tracks }: Pick<Sequence, 'tracks'>, assets: Assets): Track[] {
  const sounds = (track: Track) => track.clips.some((c) => c.kind === 'sequence' || (assets[c.assetId ?? '']?.hasAudio && !c.audio.muted));
  return [...tracks.filter((t) => t.kind === 'video' && sounds(t)), ...tracks.filter((t) => t.kind === 'audio')];
}

/** Whether a group leaves what plays into it as it is. */
export const isIdle = (bus: Bus): boolean => !bus.volume && !bus.pan && !isTreated(bus);
export const isTreated = (bus: Bus): boolean => TREATMENT.some((key) => bus[key] !== 0);

/** What a track and its group add to the level of everything on it, in dB. */
export function gainOf(seq: Buses, track: Track, assets: Assets): number {
  const { volume } = busOf(seq, track, assets);
  return Math.min(track.volume, volume) <= SILENCE_DB ? -Infinity : track.volume + volume;
}

/** Gives a sequence the groups of another one. */
export function takeBuses(to: Buses, { buses }: Buses): void {
  if (buses) to.buses = clone(buses);
  else delete to.buses;
}
