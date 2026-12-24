/** Cuts at which somebody is heard a moment before they are seen (J cuts): what is heard with a shot, how far the two are apart, and where a new voice begins. */
import { linkedTo, recordingOf, soundsOf, soundWithin } from './alternates';
import type { Transcripts } from './commands/define';
import { exactFps } from './time';
import { allClips, clipEnd, positionOfSourceTime, sourceSpan, sourceTimeAt, type ClipLocation } from './timeline';
import { ranWith } from './together';
import { timelineWords, type TimelineWord } from './transcripts';
import type { Clip, Project, Sequence, Track } from './types';
import { firstAbove } from './util';

type Known = Pick<Project, 'assets' | 'together'>;

/** Seconds from the first word to the picture of whoever says it, where nobody has chosen anything else. */
export const FOLLOWS = 0.2;

/** What is heard with a shot: the sound that was taken off it, or what a recorder beside the camera took down. Both are linked to it. */
export function heardWith(project: Known, seq: Sequence, shot: Clip, linked = linkedTo(seq, shot)): ClipLocation[] {
  const own = soundsOf(seq, project.assets, shot, linked);
  if (own.length || !shot.linkId || !shot.assetId) return own;
  const ran = new Set(ranWith(project, shot.assetId).map((r) => r.assetId));
  return linked.filter(({ clip }) => clip.kind === 'audio' && ran.has(recordingOf(project.assets, clip) ?? ''));
}

/** How many frames the sound changes before the picture does where two shots meet. Below 0 it changes after it. */
export function soundLead(project: Known, seq: Sequence, before: Clip | null, after: Clip | null): number {
  const [next] = after ? heardWith(project, seq, after).filter(({ clip }) => clip.start < clipEnd(after)).sort((a, b) => a.clip.start - b.clip.start) : [];
  if (after && next) return after.start - next.clip.start;
  const last = before && heardWith(project, seq, before).filter(({ clip }) => clipEnd(clip) > before.start).sort((a, b) => clipEnd(b.clip) - clipEnd(a.clip))[0];
  return before && last ? clipEnd(before) - clipEnd(last.clip) : 0;
}

/** A cut from one recording to another where somebody begins to speak. */
export interface Entrance {
  track: Track;
  before: Clip;
  after: Clip;
  /** Frames on the timeline: where the sound of the shot begins, and where the voice does. */
  sound: number;
  voice: number;
}

/** Seconds. Whoever begins later than this after the cut is seen before they speak on purpose. */
const SOON = 1;
/** Seconds without a word after which somebody begins anew. */
const PAUSE = 0.3;
/** Seconds by which a cut can lie in a word that is beside it. */
const TOUCH = 0.15;

/** Whether a sound goes on over its beginning, because the recording was only cut there and nothing was taken out. */
function goesOn({ clip, track, index }: ClipLocation, fps: number): boolean {
  const before = track.clips[index - 1];
  return !!before && before.assetId === clip.assetId && clipEnd(before) === clip.start && !clip.reversed && !before.reversed && Math.abs(before.sourceIn + sourceSpan(before, fps) - clip.sourceIn) < 0.05;
}

export function entrances(project: Known & Pick<Project, 'fixes' | 'brand' | 'people' | 'voices'>, seq: Sequence, transcripts: Transcripts): Entrance[] {
  const { assets } = project;
  const rate = exactFps(seq.fps);
  const linked = new Map<string, ClipLocation[]>();
  for (const place of allClips(seq)) {
    const { linkId } = place.clip;
    if (linkId) linked.set(linkId, [...(linked.get(linkId) ?? []), place]);
  }
  let said: { words: TimelineWord[]; starts: number[] } | undefined;

  /** The frame at which a voice begins in a shot. Null where nobody begins, or the one who spoke before goes on. */
  const voiceIn = (sounds: readonly ClipLocation[], on: boolean): number | null => {
    const edge = Math.min(...sounds.map(({ clip }) => clip.start));
    if (sounds.some(({ clip }) => transcripts[clip.assetId!])) {
      if (!said) {
        const words = timelineWords(project, seq, transcripts);
        said = { words, starts: words.map((w) => w.start) };
      }
      const next = firstAbove(said.starts, edge / rate - TOUCH);
      const [last, first] = [said.words[next - 1], said.words[next]];
      if (!first || !sounds.some(({ clip }) => clip.id === first.clipId)) return null;
      const who = (word: TimelineWord): string | undefined => word.speaker ?? (sounds.length > 1 ? word.assetId : undefined);
      if (on && last && (who(last) && who(first) ? who(last) === who(first) : first.start - last.end < PAUSE)) return null;
      return Math.max(edge, Math.round(first.start * rate));
    }
    const ends = sounds.flatMap(({ clip }) => {
      const at = sourceTimeAt(clip, edge - clip.start, seq.fps);
      const quiet = assets[clip.assetId!]?.silences?.find(([from, to]) => from <= at + TOUCH && to >= at - TOUCH);
      return quiet ? [Math.max(edge, Math.round(positionOfSourceTime(clip, quiet[1], seq.fps)))] : [];
    });
    return ends.length ? Math.min(...ends) : on ? null : edge;
  };

  return seq.tracks.flatMap((track) => (track.kind !== 'video' || track.hidden ? [] : track.clips.flatMap((after, index): Entrance[] => {
    const before = track.clips[index - 1];
    if (!before || clipEnd(before) !== after.start || after.kind !== 'video' || (before.kind !== 'video' && before.kind !== 'image')) return [];
    // Where the same camera goes on, the lips would say something else than what is heard.
    if (recordingOf(assets, before) === recordingOf(assets, after)) return [];
    const group = linked.get(after.linkId ?? '') ?? [];
    // Pictures that are shown together change together.
    if (group.some(({ clip }) => clip.kind !== 'audio' && clip.id !== after.id && clip.start < clipEnd(after) && clipEnd(clip) > after.start)) return [];
    const beside = heardWith(project, seq, after, group);
    const sounds = (soundWithin(after, assets) ? [{ clip: after, track, index }] : beside).filter(({ clip }) => clip.enabled && !clip.audio.muted && clip.start < clipEnd(after));
    if (!sounds.length) return [];
    const sound = Math.min(...sounds.map(({ clip }) => clip.start));
    const voice = voiceIn(sounds, sounds.some((place) => goesOn(place, seq.fps)));
    return voice === null || voice - sound > SOON * rate ? [] : [{ track, before, after, sound, voice }];
  })));
}
