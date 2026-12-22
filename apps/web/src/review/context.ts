/** Everything the rules ask about a sequence, worked out once. */
import {
  DEFAULT_CAPTION_PRESET, SILENCE_DB, captionPreset, cardPictures, clipEnd, exactFps, frameOfSourceTime, positionOfSourceTime, safeArea, sequenceDuration, targetPlatforms, timelineWords, visibleTracks,
  type Asset, type CaptionStyle, type Clip, type Project, type SafeArea, type Sequence, type TimelineWord, type Track, type Transcripts,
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
  seen: boolean;
  heard: boolean;
}

export interface Context {
  project: Project;
  seq: Sequence;
  transcripts: Transcripts;
  now: number;
  /** Frames per second, exact. */
  rate: number;
  /** Length in frames, which is what gets exported. */
  end: number;
  uses: Use[];
  /** Clips people see, bottom to top. Nested sequences count as one. */
  shown: Placed[];
  /** Clips people hear. */
  heard: (Placed & { asset: Asset })[];
  /** Everything that is said, where the words are known. */
  words: TimelineWord[];
  /** Platform ids this video is for. */
  platforms: string[];
  /** Where the apps draw their own buttons, and the names of those apps. */
  area: SafeArea | null;
  apps: string[];
  /** Made to be swiped past: ads, clips and anything upright. Long landscape videos follow gentler rules. */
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

/** A soloed sound track silences everything else, a soloed picture track only the other pictures. The mixer does the same. */
function audibleTracks(seq: Sequence): Set<Track> {
  const sound = seq.tracks.some((t) => t.solo && t.kind === 'audio');
  const picture = seq.tracks.some((t) => t.solo && t.kind === 'video');
  return new Set(seq.tracks.filter((t) => !t.muted && t.volume > SILENCE_DB && (t.solo || !(sound || (picture && t.kind === 'video')))));
}

export function usesOf(project: Project, seq: Sequence, depth = 0): Use[] {
  const visible = new Set(visibleTracks(seq));
  const audible = audibleTracks(seq);
  return seq.tracks.flatMap((track) => track.clips.flatMap((clip): Use[] => {
    const asset = clip.assetId ? project.assets[clip.assetId] : undefined;
    const seen = clip.enabled && visible.has(track) && clip.kind !== 'audio' && (clip.opacity > 0 || !!clip.keyframes.opacity);
    const heard = clip.enabled && audible.has(track) && !clip.audio.muted && (clip.audio.volume > SILENCE_DB || !!clip.keyframes['audio.volume']) && (clip.kind === 'audio' || clip.kind === 'sequence' || !!asset?.hasAudio);
    const own: Use = { clip, track, outer: clip, at: clip.start, assetId: clip.assetId, asset, seen, heard };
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

export function readContext(project: Project, seq: Sequence, transcripts: Transcripts, now: number): Context {
  const rate = exactFps(seq.fps);
  const uses = usesOf(project, seq);
  const own = uses.filter((use) => use.outer === use.clip && use.assetId === use.clip.assetId);
  const platforms = targetPlatforms(project);
  const area = safeArea(seq, platforms);
  return {
    project, seq, transcripts, now, rate, uses, platforms,
    end: sequenceDuration(seq),
    shown: own.filter((use) => use.seen),
    heard: own.filter((use): use is Use & { asset: Asset } => use.heard && !!use.asset),
    words: timelineWords(project, seq, transcripts),
    area,
    apps: PLATFORMS.filter((p) => area?.placements.some((placement) => p.placements.includes(placement))).map(appName),
    short: project.kind !== 'edit' || seq.height >= seq.width,
    seconds: (frames) => Math.round((frames / rate) * 1000) / 1000,
    frameOf: (clip, sourceSeconds) => frameOfSourceTime(clip, sourceSeconds, seq.fps),
    fix: (label, edits, tracks = []) => {
      if (!edits.length || tracks.some((t) => t.locked)) return {};
      return { fix: { label, edits: seq.id === project.activeSequenceId ? edits : [{ name: 'activate_sequence', input: { sequenceId: seq.id } }, ...edits] } };
    },
  };
}

/** The clips that overlap a stretch of frames. */
export const during = <T extends Placed>(list: T[], start: number, end: number): T[] => list.filter(({ clip }) => clip.start < end && clipEnd(clip) > start);

export const tracksOf = (list: Placed[]): Track[] => [...new Set(list.map((p) => p.track))];

const SPEECH: ReadonlySet<string> = new Set(['voiceover', 'talking-head', 'testimonial']);
const NOT_SPEECH: ReadonlySet<string> = new Set(['broll', 'product', 'cutout', 'logo', 'music', 'sfx']);

/** Somebody certainly speaks here. */
export const isSpeech = ({ track, asset }: { track: Track; asset: Asset }): boolean => SPEECH.has(asset.role ?? '') || !!asset.hasTranscript || (track.role === 'voice' && !NOT_SPEECH.has(asset.role ?? ''));
/** Somebody may speak here. Goes by the same signs as the mixer, which turns the music down for these clips. */
export const isVoice = (p: { track: Track; asset: Asset }): boolean => isSpeech(p) || (p.track.role === 'main' && !NOT_SPEECH.has(p.asset.role ?? ''));

/** Whether a voice can be heard in a stretch of frames: by its words where they are known, else by the clip being there. */
export const speaks = (c: Context, start: number, end: number): boolean =>
  during(c.heard, start, end).some((p) => isVoice(p) && (!c.transcripts[p.asset.id] || c.words.some((w) => w.clipId === p.clip.id && w.start * c.rate < end && w.end * c.rate > start)));

/** How a caption really looks: the style of its track with its own changes on top. */
export const captionStyleOf = ({ clip, track }: Placed): CaptionStyle => ({ ...(track.captionStyle ?? captionPreset(DEFAULT_CAPTION_PRESET)), ...clip.caption?.style });
