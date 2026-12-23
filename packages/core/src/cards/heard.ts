/** How loud the timeline is at a moment, read from the waveforms of its media, for drawing it. The mixer in packages/engine makes the real sound. */
import { gainOf } from '../buses';
import { sampleKeyframes } from '../ease';
import { evenedAt } from '../levels';
import { byteToPeak, type Peaks } from '../peaks';
import { talks } from '../sounds';
import { exactFps } from '../time';
import { clipAt, heardTracks, sourceTimeAt } from '../timeline';
import { SILENCE_DB, type Asset, type Clip, type Project, type Sequence, type Track } from '../types';

export interface Hearing {
  project: Project;
  /** Null while the waveform of a file is not there yet. */
  peaks: (asset: Asset) => Peaks | null;
}

const gain = (db: number): number => (db <= SILENCE_DB ? 0 : 10 ** (db / 20));
const MAX_DEPTH = 8;

/** As a byte of a waveform: below this is the noise of a room. */
const QUIET = 26;
const loudness = new WeakMap<Peaks, number>();
/** What loud means in one recording, so that a quiet one moves the bars as well. The loudest hundredths are knocks and clicks. */
function loudest(peaks: Peaks): number {
  let loud = loudness.get(peaks);
  if (loud === undefined) {
    const count = new Uint32Array(256);
    for (const byte of peaks.data) count[byte]!++;
    let byte = 255;
    for (let left = count.subarray(QUIET).reduce((a, b) => a + b, 0) * 0.03; byte > QUIET && (left -= count[byte]!) > 0; ) byte--;
    loudness.set(peaks, (loud = Math.max(0.05, byteToPeak(byte))));
  }
  return loud;
}

/** What a person hears of this clip at a timeline position, as a gain: its volume and its fades. */
function loudAt(clip: Clip, frame: number): number {
  const { audio, duration } = clip;
  const into = frame - clip.start;
  const edge = (frames: number, away: number) => (frames > 0 ? Math.sin((Math.min(1, Math.max(0, away / frames)) * Math.PI) / 2) : 1);
  return gain(sampleKeyframes(clip.keyframes['audio.volume'], into, audio.volume)) * edge(audio.fadeIn, into) * edge(audio.fadeOut, duration - into);
}

/** The loudest sample within `span` seconds around a moment of a file. */
function peakAt({ data, sampleRate, bucket }: Peaks, seconds: number, span: number): number {
  const rate = sampleRate / bucket;
  const from = Math.max(0, Math.floor((seconds - span / 2) * rate));
  const to = Math.min(data.length, Math.max(from + 1, Math.ceil((seconds + span / 2) * rate)));
  let byte = 0;
  for (let i = from; i < to; i++) byte = Math.max(byte, data[i]!);
  return byteToPeak(byte);
}

/** The tone over a word that is bleeped: steady, and softer than the voice around it. */
const TONE = 0.5;

const isHeard = (clip: Clip): boolean => clip.enabled && !clip.audio.muted && (clip.speed > 0 || Boolean(clip.ramp?.length));

/** `frame` may lie between two frames. 1 is as loud as the recording gets. */
function levelOf(hearing: Hearing, clip: Clip, frame: number, fps: number, span: number, only: Only, depth: number): number {
  const loud = loudAt(clip, frame);
  if (!loud) return 0;
  const seconds = sourceTimeAt(clip, frame - clip.start - 0.5, fps);
  if (clip.kind === 'sequence') {
    const inner = hearing.project.sequences[clip.sequenceId ?? ''];
    return inner && depth < MAX_DEPTH ? levelAt(hearing, inner, seconds * exactFps(inner.fps), span, only, depth + 1) * loud : 0;
  }
  const { assets, bleep } = hearing.project;
  if (bleep?.on && bleep.words.some((word) => word.assetId === clip.assetId && word.start <= seconds && seconds < word.end)) return bleep.sound === 'tone' ? TONE * loud : 0;
  const asset = assets[clip.assetId ?? ''];
  const peaks = asset?.hasAudio ? hearing.peaks(asset) : null;
  return peaks ? (peakAt(peaks, seconds, span) / loudest(peaks)) * loud * gain(evenedAt(assets, clip, seconds)) : 0;
}

type Only = (track: Track, clip: Clip) => boolean;
/** Seconds around a word in which music stays turned down. */
const HOLD = 0.6;

function levelAt(hearing: Hearing, seq: Sequence, frame: number, span: number, only: Only, depth = 0): number {
  const { assets } = hearing.project;
  const now = heardTracks(seq, assets).flatMap((track) => {
    const clip = clipAt(track, Math.floor(frame));
    return clip && isHeard(clip) ? [{ track, clip }] : [];
  });
  const voices = now.filter(({ track, clip }) => talks(track, assets[clip.assetId ?? '']));
  let level = 0;
  for (const { track, clip } of now) {
    if (!only(track, clip)) continue;
    const { duck } = track;
    const spoken = duck.enabled && duck.amount > 0 && voices.some((v) => v.track !== track && levelOf(hearing, v.clip, frame, seq.fps, HOLD, () => true, depth) > 0.05);
    level = Math.max(level, levelOf(hearing, clip, frame, seq.fps, span, only, depth) * gain(gainOf(seq, track, assets) - (spoken ? duck.amount : 0)));
  }
  return level;
}

/** Every file that can be heard on a sequence, nested ones included. */
export function heardMedia(project: Project, seq: Sequence, seen = new Set<string>()): Asset[] {
  if (seen.has(seq.id)) return [];
  seen.add(seq.id);
  const found = heardTracks(seq, project.assets).flatMap((track) => track.clips.filter(isHeard).flatMap((clip) => {
    const inner = clip.kind === 'sequence' ? project.sequences[clip.sequenceId ?? ''] : undefined;
    const asset = project.assets[clip.assetId ?? ''];
    return inner ? heardMedia(project, inner, seen) : asset?.hasAudio ? [asset] : [];
  }));
  return [...new Set(found)];
}

const isVoice = (assets: Project['assets'], track: Track, clip: Clip): boolean => clip.kind === 'sequence' || talks(track, assets[clip.assetId ?? '']);
/** Whether there is a voice anywhere on the sequence. */
export const isSpoken = (seq: Sequence, assets: Project['assets']): boolean =>
  heardTracks(seq, assets).some((track) => track.clips.some((clip) => isHeard(clip) && (clip.kind === 'sequence' || assets[clip.assetId ?? '']?.hasAudio) && isVoice(assets, track, clip)));

/**
 * The level at several timeline positions (frames, also between two of them), each over `span` seconds: 0 is silence, 1 as
 * loud as the recording gets. "voice" leaves music and effects out, unless there is nothing else on the sequence.
 */
export function heardLevels(hearing: Hearing, seq: Sequence, what: 'voice' | 'all', frames: readonly number[], span: number): number[] {
  const { assets } = hearing.project;
  const only: Only = what === 'voice' && isSpoken(seq, assets) ? (track, clip) => isVoice(assets, track, clip) : () => true;
  return frames.map((frame) => levelAt(hearing, seq, frame, span, only));
}
