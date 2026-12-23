/**
 * Cuts a timeline into short sections whose picture can be drawn beforehand. Each has a key made of everything that its picture is drawn from: after
 * a change exactly the sections that show it have a new one, and what has only moved along, or is only cut somewhere else, keeps its own.
 */
import { gainOf } from './buses';
import { isSpoken } from './cards/heard';
import { nestedFrame, visibleTracks } from './evaluate';
import { trackAbove } from './inside';
import { motionPreset } from './motion';
import { exactFps } from './time';
import { clipEnd, heardTracks, sourceTimeAt, transitionWindows, type TransitionWindow } from './timeline';
import type { Asset, Clip, Keyframe, Project, Sequence, Track } from './types';

export interface Section {
  /** Frames of the timeline, the end exclusive. */
  from: number;
  to: number;
  /** The same key, the same picture. */
  key: string;
  /** More than one picture with words over it. Only then drawing it can take longer than showing it. */
  rich: boolean;
}

/** Seconds. Short, so that a change makes little of it old, but every section is a film that has to be opened. */
const LONGEST = 2;
const SHORTEST = 0.5;
/** Seconds before and after, of which a sound wave shows something as well. */
const HEARD_AROUND = 10;

/** 128 bits of a text: enough to tell all sections apart that a person will ever make. */
function digest(text: string): string {
  let [a, b, c, d] = [0xdeadbeef, 0x41c6ce57, 0x9e3779b9, 0x85ebca6b];
  for (let i = 0; i < text.length; i++) {
    const char = text.charCodeAt(i);
    a = Math.imul(a ^ char, 2654435761);
    b = Math.imul(b ^ char, 1597334677);
    c = Math.imul(c ^ char, 2246822519);
    d = Math.imul(d ^ char, 3266489917);
  }
  // Every bit of one part has to matter for the others.
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(c ^ (c >>> 13), 3266489909);
  c = Math.imul(c ^ (c >>> 16), 2246822507) ^ Math.imul(d ^ (d >>> 13), 3266489909);
  d = Math.imul(d ^ (d >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return [a, b, c, d].map((part) => (part >>> 0).toString(36).padStart(7, '0')).join('');
}

/** Everything that changes gets a new identity, so what is known about one object is worked out once. */
function once<K extends object, V>(work: (of: K) => V): (of: K) => V {
  const known = new WeakMap<K, V>();
  return (of) => {
    let found = known.get(of);
    if (found === undefined) known.set(of, (found = work(of)));
    return found;
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// What is seen of a clip

/** What a clip carries that nobody sees, and what is told for each stretch of it. A field that is not in this list counts as seen all over it. */
const UNSEEN = ['id', 'name', 'audio', 'preservePitch', 'linkId', 'groupId', 'pendingJobId', 'timed', 'takes', 'line', 'beat', 'column', 'behind', 'origin', 'note'] as const;
const BY_STRETCH = ['start', 'duration', 'sourceIn', 'sequenceId', 'effects', 'keyframes', 'motionIn', 'motionOut', 'transitionIn', 'transitionOut'] as const;

/** Effects that treat every frame the same. One that is not in this list counts as changing with the time a clip has been running. */
const STILL = new Set([
  'blur', 'motion-blur', 'zoom-blur', 'tilt-shift', 'spot', 'sharpen', 'denoise', 'skin', 'lens', 'local-color', 'glow', 'vignette', 'mono', 'duotone', 'posterize',
  'halftone', 'invert', 'pixelate', 'rgb-split', 'bulge', 'mirror', 'kaleidoscope', 'letterbox', 'rounded',
]);
/** Whether all of it looks different when it ends at another moment. */
const showsEnd = (clip: Clip): boolean => !!clip.ramp?.length || motionPreset(clip.motionLoop?.id ?? '')?.kind === 'camera' || clip.shape?.shape === 'progress';
/** Whether it shows how long it has been running. */
const showsStart = (clip: Clip): boolean => showsEnd(clip) || !!(clip.motionLoop || clip.front || clip.caption || clip.shape?.alive) || clip.effects.some((e) => e.enabled && !STILL.has(e.type));

interface Look {
  text: string;
  /** Media and nested sequences in it. */
  refs: string[];
}

const lookOf = (value: unknown): Look => {
  const json = JSON.stringify(value);
  return { text: digest(json), refs: [...new Set(json.match(/\b(?:ast|seq)_[0-9a-z]+/g))] };
};
const clipLook = once((clip: Clip): Look => {
  const seen: Partial<Clip> = { ...clip };
  for (const field of [...UNSEEN, ...BY_STRETCH]) delete seen[field];
  return lookOf([seen, clip.effects.map(({ type, enabled, params }) => [type, enabled, params])]);
});
const clipSound = once(({ duration, sourceIn, speed, ramp, reversed, loop, audio, keyframes, assetId, sequenceId }: Clip): Look => lookOf([duration, sourceIn, speed, ramp, reversed, loop, audio, keyframes['audio.volume'], assetId, sequenceId]));
const nestedLook = once(({ width, height, fps, background, scene, tracks, buses }: Sequence): Look => lookOf([width, height, fps, background, !!scene, tracks, buses]));
/** What of a file is seen, and what is heard. What else is found out about it, and copies of it for other uses, change no picture. */
const fileLook = once(({ id, status, files: { original, proxy, mezzanine, matte }, width, height, duration, loops, hasAlpha }: Asset): string => digest(JSON.stringify([id, status, original, proxy, mezzanine, matte, width, height, duration, loops, hasAlpha])));
const fileSound = once(({ id, files: { peaks }, duration, loops, hasAudio, role, hasTranscript }: Asset): string => digest(JSON.stringify([id, peaks, duration, loops, hasAudio, role, hasTranscript])));
const styleLook = once((style: object): string => digest(JSON.stringify(style)));
/** Words name their font, not the file that has it. */
const fontLook = once((assets: Project['assets']): string => digest(Object.values(assets).filter((asset) => asset.kind === 'font').map(fileLook).join()));

/** A look with those of all that is in it. */
function complete(project: Project, { text, refs }: Look, ofFile: (asset: Asset) => string, open: readonly string[] = []): string {
  return text + refs.map((id) => {
    const [asset, nested] = [project.assets[id], project.sequences[id]];
    if (asset) return ofFile(asset);
    return nested && !open.includes(id) ? complete(project, nestedLook(nested), ofFile, [...open, id]) : '';
  }).join('');
}

/** What moves in the picture of a clip. A copy of a clip has other names for the same effects. */
const movesOf = once((clip: Clip): [what: string, keys: Keyframe[]][] => Object.entries(clip.keyframes).flatMap(([path, keys]): [string, Keyframe[]][] => {
  const [group, id, param] = path.split('.');
  return group === 'audio' ? [] : [[group === 'effects' ? `${clip.effects.findIndex((e) => e.id === id)}.${param}` : path, keys]];
}).sort(([a], [b]) => (a < b ? -1 : 1)));

/** The part of a movement that is seen between two frames of its clip, told from the first of them on. */
function stretchOf(keys: Keyframe[], from: number, to: number): unknown[] {
  const after = keys.findIndex((key) => key.t >= to - 1);
  return keys.slice(Math.max(0, keys.findLastIndex((key) => key.t <= from)), after < 0 ? undefined : after + 1).map(({ t, v, ease }) => [t - from, v, ease]);
}

// ---------------------------------------------------------------------------------------------------------------------
// What is seen of a timeline

interface Row {
  track: Track;
  clips: Clip[];
  windows: TransitionWindow[];
}

const shownOn = once((track: Track): Clip[] => track.clips.filter((c) => c.enabled));
const windowsOf = once((track: Track): TransitionWindow[] => transitionWindows(track).filter((w) => w.from?.enabled !== false && w.to?.enabled !== false));

/** What lies between two frames in a list that is in order of time. */
function between<T>(list: readonly T[], start: (of: T) => number, end: (of: T) => number, from: number, to: number): T[] {
  let [first, last] = [0, list.length];
  while (first < last) {
    const middle = (first + last) >> 1;
    if (end(list[middle]!) <= from) first = middle + 1;
    else last = middle;
  }
  while (last < list.length && start(list[last]!) < to) last++;
  return list.slice(first, last);
}
const rowsBetween = (seq: Sequence, from: number, to: number): Row[] => visibleTracks(seq)
  .map((track) => ({ track, clips: between(shownOn(track), (c) => c.start, clipEnd, from, to), windows: between(windowsOf(track), (w) => w.start, (w) => w.end, from, to) }))
  .filter((row) => row.clips.length || row.windows.length);

const showsSound = (clip: Clip): boolean => clip.card?.template === 'wave';
/** Takes more than one go to draw. */
const isRich = (clip: Clip): boolean =>
  clip.kind === 'sequence' || clip.kind === 'adjustment' || !!clip.card || clip.effects.some((e) => e.enabled) || clip.key.enabled || clip.backdrop.type === 'blur' || !!clip.inside || !!clip.surface || clip.blend !== 'normal';

/** Everything that a sound wave between two frames is drawn from. */
function heardAround(project: Project, seq: Sequence, from: number, to: number): unknown[] {
  const { assets, bleep } = project;
  const around = Math.round(HEARD_AROUND * exactFps(seq.fps));
  const isNear = (clip: Clip) => clip.enabled && clip.start < to + around && clipEnd(clip) > from - around && (clip.kind === 'sequence' || !!assets[clip.assetId ?? '']?.hasAudio);
  const rows = heardTracks(seq, assets).flatMap((track) => {
    const near = track.clips.filter(isNear);
    return near.length ? [[track.role, track.duck, gainOf(seq, track, assets), near.map((c) => [c.start - from, complete(project, clipSound(c), fileSound)])]] : [];
  });
  return [rows, isSpoken(seq, assets), bleep];
}

/** Everything that the picture between two frames is drawn from, told from the first of them on. */
function pictureOf(project: Project, seq: Sequence, from: number, to: number, outside: readonly string[] = []): unknown[] {
  const { sequences, assets, people, bleep } = project;
  const rows = rowsBetween(seq, from, to);
  const open = [...outside, seq.id];

  /** A clip that is seen from frame `a` on and before frame `b`. */
  const look = (clip: Clip | null, a: number, b: number): unknown[] => {
    if (!clip) return [];
    const { start, motionIn, motionOut, front, caption } = clip;
    const [end, nested] = [clipEnd(clip), open.includes(clip.sequenceId ?? '') ? undefined : sequences[clip.sequenceId ?? '']];
    const seconds = (frame: number) => sourceTimeAt(clip, frame - start, seq.fps);
    // Played backwards, the last frame shows what comes first.
    const inside = nested ? [a, b - 1].map((frame) => nestedFrame({ sourceTime: seconds(frame) }, nested)) : [];
    return [
      a - from, b - from, complete(project, clipLook(clip), fileLook), seconds(a).toFixed(5), showsStart(clip) ? start - from : '', showsEnd(clip) ? end - from : '',
      motionIn && (front || a < start + motionIn.duration) ? [start - from, motionIn] : '',
      motionOut && (front || b > end - motionOut.duration) ? [end - from, motionOut] : '',
      movesOf(clip).map(([what, keys]) => [what, stretchOf(keys, a - start, b - start)]),
      clip.text || caption || clip.card ? fontLook(assets) : '',
      caption ? [bleep?.on, bleep?.mask, people?.[caption.speaker ?? '']?.color] : '',
      nested ? [inside, pictureOf(project, nested, Math.min(...inside), Math.max(...inside) + 1, open)] : '',
    ];
  };

  return [
    seq.width, seq.height, seq.fps, seq.background,
    rows.map(({ track, clips, windows }) => [
      clips.some((c) => c.caption) && track.captionStyle ? styleLook(track.captionStyle) : '',
      // What a clip is seen through lies on the track right above it.
      clips.some((c) => c.inside) ? rows.findIndex((row) => row.track.id === trackAbove(seq, track)?.id) : '',
      clips.map((c) => look(c, Math.max(from, c.start), Math.min(to, clipEnd(c)))),
      windows.map((w) => [w.start - from, w.end - from, w.transition, ...[w.from, w.to].map((c) => look(c, Math.max(from, w.start), Math.min(to, w.end)))]),
    ]),
    rows.some((row) => row.clips.some(showsSound)) ? heardAround(project, seq, from, to) : '',
  ];
}

// ---------------------------------------------------------------------------------------------------------------------
// Where it is cut

/**
 * Frames until the next line on what a clip shows. There is one every so many frames of it, counted from the beginning of its file, so that they stay
 * where they are when something is cut out or laid over it.
 */
function toLine(clip: Clip, frame: number, fps: number, every: number): number {
  if (!clip.speed || clip.ramp?.length) return every - ((frame - clip.start) % every);
  // Not rounded where a file begins between two frames: the same number has to come out for both sides of a cut.
  const passed = Math.floor((sourceTimeAt(clip, frame - clip.start, fps) * exactFps(fps)) / clip.speed + 0.37) % every;
  return clip.reversed ? passed || every : every - passed;
}

/** Cuts where pictures begin and end, so that a change stays between them, and long shots into pieces. Nothing is drawn where nothing is seen. */
function spansOf(seq: Sequence): [from: number, to: number][] {
  const { fps } = seq;
  const [longest, shortest] = [Math.round(LONGEST * exactFps(fps)), Math.round(SHORTEST * exactFps(fps))];
  const clips = visibleTracks(seq).flatMap(shownOn).sort((a, b) => a.start - b.start);
  const filled: [from: number, to: number][] = [];
  for (const clip of clips) {
    const last = filled.at(-1);
    if (last && clip.start <= last[1]) last[1] = Math.max(last[1], clipEnd(clip));
    else filled.push([clip.start, clipEnd(clip)]);
  }
  const edges = clips.flatMap((clip) => (clip.kind === 'text' || clip.kind === 'caption' ? [] : [clip.start, clipEnd(clip)])).sort((a, b) => a - b);
  return filled.flatMap(([start, end]) => {
    const cuts = [start];
    for (const edge of edges) if (edge - cuts.at(-1)! >= shortest && end - edge >= shortest) cuts.push(edge);
    return cuts.flatMap((from, i) => {
      const [to, spans] = [cuts[i + 1] ?? end, [] as [from: number, to: number][]];
      const [lowest] = rowsBetween(seq, from, from + 1).flatMap((row) => row.clips);
      let at = from;
      for (let line = from + toLine(lowest!, from, fps, longest); line < to; line += longest) {
        if (line - at < shortest || to - line < shortest) continue;
        spans.push([at, line]);
        at = line;
      }
      return [...spans, [at, to]];
    });
  });
}

/** All sections in which something is seen, in order. `by` says who draws, because the next version of the app may draw the same thing differently. */
export const sectionsOf = (project: Project, seq: Sequence, by = ''): Section[] => spansOf(seq).map(([from, to]) => {
  const rows = rowsBetween(seq, from, to);
  const films = rows.filter((row) => row.clips.some((c) => c.kind === 'video')).length;
  return {
    from, to, key: digest(JSON.stringify([by, to - from, pictureOf(project, seq, from, to)])),
    rich: rows.length > 2 || films > 1 || rows.some((row) => row.windows.length > 0 || row.clips.some(isRich)),
  };
});
