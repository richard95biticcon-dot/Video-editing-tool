/** Everything the rules ask about a sequence, worked out once. */
import {
  DEFAULT_CAPTION_PRESET, SILENCE_DB, areaFor, areaOn, captionPreset, cardPictures, clipEnd, exactFps, frameOfSourceTime, fromMoment, gainOf, heardTracks, isWithin, lessonsOf, platformsFor, playedLoudness, positionOfSourceTime, runsAsAd, sequenceDuration, surelyTalks, talks, timelineWords,
  visibleTracks,
  type Asset, type CaptionStyle, type Clip, type Lesson, type Project, type SafeArea, type Sequence, type TimelineWord, type Track, type Transcripts,
} from '@cutroom/core';
import { PLATFORMS, type Platform } from '@cutroom/core/marketing';
import type { Edit } from '../state/project';
import type { Finding } from './finding';

export interface Placed {
  clip: Clip;
  track: Track;
}

/** One clip as it is really used, also when it sits inside a nested sequence. */
export interface Use extends Placed {
  /** The clip on the checked sequence that brings it in: itself, or the nested sequence. */
  outer: Clip;
  /** Frame on the checked sequence. */
  at: number;
  /** The file it needs, also when that is no longer in the project. */
  assetId: string | undefined;
  asset: Asset | undefined;
  /** Decibels that its track and the sound group of that add. */
  gain: number;
  seen: boolean;
  heard: boolean;
}

export interface Context {
  project: Project;
  seq: Sequence;
  transcripts: Transcripts;
  now: number;
  /** What the brand has learned, also what is kept with the client. */
  lessons: readonly Lesson[];
  /** Frames per second, exact. */
  rate: number;
  /** Length in frames, which is what gets exported. */
  end: number;
  uses: Use[];
  /** Clips people see, bottom to top. Nested sequences count as one. */
  shown: Placed[];
  /** Clips people hear. `loudness` is that of the recording as the clip plays it, before its volume. */
  heard: (Placed & { asset: Asset; gain: number; loudness: number | undefined })[];
  /** Everything that is said, where the words are known. */
  words: TimelineWord[];
  /** Somebody pays for showing it. Everything else is a normal post. */
  ad: boolean;
  /** Platform ids this video is for. */
  platforms: string[];
  /** Where the apps draw their own buttons, and the names of those apps. */
  area: SafeArea | null;
  apps: string[];
  /** Made to be swiped past: ads, clips of a longer recording and anything upright. A wide cut of a conversation is something people choose to watch, and follows gentler rules. */
  short: boolean;
  seconds: (frames: number) => number;
  /** Where a clip shows a moment of its source, or null when that is trimmed away. */
  frameOf: (clip: Clip, sourceSeconds: number) => number | null;
  /** Leaves the fix out when a track it touches is locked. */
  fix: (label: string, edits: Edit[], tracks?: Track[]) => Pick<Finding, 'fix'>;
}

export type Rule = (context: Context) => Finding[];

/** "Meta ads" and "Instagram organic" are the same apps to the person who looks at the picture. */
export const appName = ({ name }: Pick<Platform, 'name'>): string => name.replace(/ (ads|organic)$/, '');

export function usesOf(project: Project, seq: Sequence, depth = 0): Use[] {
  const visible = new Set(visibleTracks(seq));
  const gains = new Map(heardTracks(seq, project.assets).map((t) => [t, gainOf(seq, t, project.assets)]));
  return seq.tracks.flatMap((track) => track.clips.flatMap((clip): Use[] => {
    const gain = gains.get(track) ?? -Infinity;
    const asset = clip.assetId ? project.assets[clip.assetId] : undefined;
    const seen = clip.enabled && visible.has(track) && clip.kind !== 'audio' && (clip.opacity > 0 || !!clip.keyframes.opacity);
    const heard = clip.enabled && gain > SILENCE_DB && !clip.audio.muted && (clip.audio.volume > SILENCE_DB || !!clip.keyframes['audio.volume']) && (clip.kind === 'audio' || clip.kind === 'sequence' || !!asset?.hasAudio);
    const own: Use = { clip, track, outer: clip, at: clip.start, assetId: clip.assetId, asset, gain, seen, heard };
    if (clip.card) return [own, ...cardPictures(clip.card).map((id): Use => ({ ...own, assetId: id, asset: project.assets[id] }))];
    const nested = clip.sequenceId ? project.sequences[clip.sequenceId] : undefined;
    if (!nested || depth > 6) return [own];
    const inside = usesOf(project, nested, depth + 1).flatMap((use): Use[] => {
      const place = (frame: number) => Math.round(positionOfSourceTime(clip, frame / exactFps(nested.fps), seq.fps));
      const at = place(use.at);
      if (at >= clipEnd(clip) || place(use.at + use.outer.duration) <= clip.start) return [];
      return [{ ...use, outer: clip, at, seen: seen && use.seen, heard: heard && use.heard }];
    });
    return [own, ...inside];
  }));
}

/** Edits that look for a place which the buttons of the apps leave free. */
const PLACING = new Set(['add_captions', 'place_captions', 'add_text', 'arrange_shot', 'fill_scene']);

export function readContext(whole: Project, seq: Sequence, transcripts: Transcripts, now: number, lessons: readonly Lesson[] = lessonsOf(whole.brand, null), runsOn?: string): Context {
  const project = runsOn ? { ...whole, ad: { ...whole.ad, platforms: [runsOn] } } : whole;
  const rate = exactFps(seq.fps);
  const uses = usesOf(project, seq);
  const own = uses.filter((use) => use.outer === use.clip && use.assetId === use.clip.assetId);
  // On Meta a file for ads is one, whatever it was made as.
  const ad = runsOn === 'meta' || runsAsAd(project, seq);
  const platforms = runsOn ? [runsOn] : platformsFor(project, seq);
  const area = runsOn ? areaOn(seq, runsOn, !ad) : areaFor(project, seq);
  // What is put somewhere from now on keeps clear of this platform too.
  const heading: Edit[] = runsOn && !isWithin(areaFor(whole, seq), area) ? [{ name: 'set_sequence', input: { clearOf: [...(seq.clearOf ?? []), runsOn] } }] : [];
  return {
    project, seq, transcripts, now, lessons, rate, uses, platforms, ad,
    end: sequenceDuration(seq),
    shown: own.filter((use) => use.seen),
    heard: own.flatMap((use) => (use.heard && use.asset ? { ...use, asset: use.asset, loudness: playedLoudness(project.assets, use.clip) } : [])),
    words: timelineWords(project, seq, transcripts),
    area,
    apps: PLATFORMS.filter((p) => area?.placements.some((placement) => p.placements.includes(placement))).map(appName),
    short: ad || seq.height >= seq.width || fromMoment(project, seq),
    seconds: (frames) => Math.round((frames / rate) * 1000) / 1000,
    frameOf: (clip, sourceSeconds) => frameOfSourceTime(clip, sourceSeconds, seq.fps),
    fix: (label, edits, tracks = []) => {
      if (!edits.length || tracks.some((t) => t.locked)) return {};
      const all = edits.some(({ name }) => PLACING.has(name)) ? [...heading, ...edits] : edits;
      return { fix: { label, edits: seq.id === project.activeSequenceId ? all : [{ name: 'activate_sequence', input: { sequenceId: seq.id } }, ...all] } };
    },
  };
}

/** The clips that overlap a stretch of frames. */
export const during = <T extends Placed>(list: T[], start: number, end: number): T[] => list.filter(({ clip }) => clip.start < end && clipEnd(clip) > start);

export const tracksOf = (list: Placed[]): Track[] => [...new Set(list.map((p) => p.track))];

/** Somebody certainly speaks here. */
export const isSpeech = ({ track, asset }: { track: Track; asset: Asset }): boolean => !!asset.hasTranscript || surelyTalks(track, asset);
/** Somebody may speak here. Goes by the same signs as the mixer, which turns the music down for these clips. */
export const isVoice = (p: { track: Track; asset: Asset }): boolean => isSpeech(p) || talks(p.track, p.asset);

/** Whether a voice can be heard in a stretch of frames: by its words where they are known, else by the clip being there. */
export const speaks = (c: Context, start: number, end: number): boolean =>
  during(c.heard, start, end).some((p) => isVoice(p) && (!c.transcripts[p.asset.id] || c.words.some((w) => w.clipId === p.clip.id && w.start * c.rate < end && w.end * c.rate > start)));

/** How a caption really looks: the style of its track with its own changes on top. */
export const captionStyleOf = ({ clip, track }: Placed): CaptionStyle => ({ ...(track.captionStyle ?? captionPreset(DEFAULT_CAPTION_PRESET)), ...clip.caption?.style });
