/**
 * Writes OpenTimelineIO, the JSON that DaVinci Resolve and many tools of post production open. It has words for cuts, tracks, speeds, transitions and markers.
 * For everything else it has a place where every program may keep what only itself understands, see own.ts.
 */
import { CommandError } from '../commands/define';
import { makeClip } from '../defaults';
import { exactFps } from '../time';
import { clipEnd, sourceSpan } from '../timeline';
import { makeTransition } from '../transitions';
import type { Clip, Marker, Project, Sequence, Track, Transition } from '../types';
import { markerName } from './fromOtio';
import { isUsual, nameOf, Plain, wordsOf, type PathOf, type Written } from './plain';

type Json = Record<string, unknown>;

/** Timelines in timelines are written out every time they are shown, and that can grow without end. */
const MOST = 100_000;
/** Sounds are counted in these. */
const SAMPLES = 48000;

const exactly = (value: number): number => (Math.abs(value - Math.round(value)) < 1e-4 ? Math.round(value) : Math.round(value * 1e5) / 1e5);
const time = (value: number, rate: number): Json => ({ OTIO_SCHEMA: 'RationalTime.1', rate, value: exactly(value) });
const range = (start: Json, duration: Json): Json => ({ OTIO_SCHEMA: 'TimeRange.1', start_time: start, duration });

/** The parts of something that are not as they usually are, or nothing. */
function unusual<T extends object>(now: T, usual: T): Partial<T> | undefined {
  const parts = Object.entries(now).filter(([key, value]) => value !== undefined && JSON.stringify(value) !== JSON.stringify(usual[key as keyof T]));
  return parts.length ? (Object.fromEntries(parts.map(([key, value]) => [key, typeof value === 'number' ? exactly(value) : value])) as Partial<T>) : undefined;
}

class OtioWriter {
  private readonly plain: Plain;
  private count = 0;
  /** Numbers of the groups that belong together, each counted once. */
  private readonly links = new Map<string, number>();

  constructor(project: Project, private readonly pathOf: PathOf) {
    this.plain = new Plain(project);
  }

  write(seq: Sequence): Written {
    const whole = this.plain.whole(seq);
    const { width, height, inPoint, outPoint } = whole;
    const root = {
      OTIO_SCHEMA: 'Timeline.1', name: seq.name, global_start_time: time(0, exactFps(seq.fps)), tracks: this.stack(whole),
      metadata: { cutroom: { width, height, ...(inPoint !== null && outPoint !== null ? { inPoint, outPoint } : {}) } },
    };
    return { text: `${JSON.stringify(root, null, 1)}\n`, lost: [...this.plain.lost] };
  }

  private stack(seq: Sequence, more: Json = {}, silent = false): Json {
    const shown = seq.tracks.filter(({ kind }) => kind === 'video').map((track) => this.track(seq, track));
    // The sound of a nested timeline stays inside of it, wherever that lies.
    const heard = seq.tracks.map((track) => this.plain.sounds(track, seq.fps, { counts: (clip) => !clip.sequenceId })).filter(({ clips }) => clips.length).map((track) => this.track(seq, silent ? { ...track, muted: true } : track));
    return { OTIO_SCHEMA: 'Stack.1', name: seq.name, children: [...shown, ...heard], markers: seq.markers.map((marker) => this.marker(marker, seq)), effects: [], enabled: true, source_range: null, metadata: {}, ...more };
  }

  private marker({ at, duration, name, color }: Marker, { fps }: Sequence): Json {
    return { OTIO_SCHEMA: 'Marker.2', name, color: markerName(color), marked_range: range(time(at, exactFps(fps)), time(duration || 1, exactFps(fps))), metadata: {} };
  }

  private track(seq: Sequence, track: Track): Json {
    const rate = exactFps(seq.fps);
    const children: Json[] = [];
    let at = 0;
    track.clips.forEach((clip, i) => {
      if (clip.start > at) children.push({ OTIO_SCHEMA: 'Gap.1', name: '', source_range: range(time(0, rate), time(clip.start - at, rate)), effects: [], markers: [], enabled: true, metadata: {} });
      const before = track.clips[i - 1];
      const [joins, goesOn] = [!!before && clipEnd(before) === clip.start, track.clips[i + 1]?.start === clipEnd(clip)];
      const { fadeIn, fadeOut } = clip.audio;
      // A sound that comes out of nothing or goes there does so by a transition as well.
      const [comes, goes] = track.kind === 'audio' ? [joins ? 0 : fadeIn, goesOn ? 0 : fadeOut] : [0, 0];
      const [into, out] = [clip.transitionIn ?? (comes && makeTransition('dissolve', comes)), goesOn ? undefined : clip.transitionOut ?? (goes && makeTransition('dissolve', goes))];
      const half = into ? Math.floor(into.duration / 2) : 0;
      if (into) children.push(this.transition(into, joins ? half : 0, joins ? into.duration - half : into.duration, rate));
      children.push(this.item(seq, { ...clip, audio: { ...clip.audio, fadeIn: fadeIn - comes, fadeOut: fadeOut - goes } }, track));
      if (out) children.push(this.transition(out, out.duration, 0, rate));
      at = clipEnd(clip);
    });
    return { OTIO_SCHEMA: 'Track.1', kind: track.kind === 'video' ? 'Video' : 'Audio', name: track.name, children, enabled: !(track.kind === 'video' ? track.hidden : track.muted), source_range: null, effects: [], markers: [], metadata: {} };
  }

  private transition(look: Transition, before: number, after: number, rate: number): Json {
    if (!isUsual(look)) this.plain.lost.add('the look of some transitions (only their names are in the file)');
    return { OTIO_SCHEMA: 'Transition.1', name: nameOf(look), transition_type: look.type === 'dissolve' ? 'SMPTE_Dissolve' : 'Custom_Transition', in_offset: time(before, rate), out_offset: time(after, rate), metadata: {} };
  }

  private item(seq: Sequence, clip: Clip, { kind, muted }: Track): Json {
    if (++this.count > MOST) throw new CommandError('Written down for OpenTimelineIO, this timeline would have more than 100,000 clips, because there every nested timeline is written out each time it is shown.', 'Export the nested timelines by themselves, or choose the XML.');
    const asset = this.plain.asset(clip);
    const inner = kind === 'video' ? this.plain.inner(clip) : undefined;
    const rate = exactFps(seq.fps);
    const still = !inner && (!asset || asset.kind === 'image');
    const counted = still ? rate : inner ? exactFps(inner.fps) : kind === 'audio' || !asset!.fps ? SAMPLES : exactFps(asset!.fps);
    const { speed, reversed, ramp } = clip;
    const span = sourceSpan(clip, seq.fps);
    const pace = ramp ? (span * rate) / clip.duration : speed;
    // Backwards it begins with the last picture of the part that is shown.
    const from = still ? 0 : (asset?.startsAt ?? 0) + clip.sourceIn + (reversed ? span : 0);
    const effects = still || (pace === 1 && !reversed) ? [] : pace === 0 ? [{ OTIO_SCHEMA: 'FreezeFrame.1', name: '', effect_name: 'FreezeFrame', time_scalar: 0, metadata: {} }] : [{ OTIO_SCHEMA: 'LinearTimeWarp.1', name: '', effect_name: 'LinearTimeWarp', time_scalar: exactly(reversed ? -pace : pace), metadata: {} }];
    const silent = kind === 'video' && !!inner && (muted || clip.audio.muted);
    const own = this.own(seq, silent ? { ...clip, audio: { ...clip.audio, muted: true } } : clip, kind);
    const link = this.linkOf(clip);
    const item = {
      name: clip.name, source_range: range(time(from * counted, counted), time(clip.duration, rate)), effects, enabled: clip.enabled,
      metadata: { ...(own ? { cutroom: { clip: own, ...(inner ? { width: inner.width, height: inner.height, fps: inner.fps } : {}) } } : inner ? { cutroom: { width: inner.width, height: inner.height, fps: inner.fps } } : {}), ...(link ? { Resolve_OTIO: { 'Link Group ID': link } } : {}) },
    };
    if (inner) return this.stack(inner, item, silent);
    const reference = !asset ? { OTIO_SCHEMA: 'GeneratorReference.1', name: '', generator_kind: clip.text ? 'Text' : 'SolidColor', parameters: clip.text ? { text: wordsOf(clip.text) } : { color: clip.fill ?? '#000000' }, available_range: null, metadata: {} }
      : { OTIO_SCHEMA: 'ExternalReference.1', name: asset.name, target_url: this.pathOf(asset), available_range: range(time((asset.startsAt ?? 0) * counted, counted), time(still ? 1 : asset.duration * counted, counted)), metadata: {} };
    return { OTIO_SCHEMA: 'Clip.1', ...item, markers: [], media_reference: reference };
  }

  /** Clips that belong together, a picture and its sound among them. */
  private linkOf(clip: Clip): number | undefined {
    if (!clip.linkId && !this.plain.asset(clip)?.hasAudio) return undefined;
    const key = clip.linkId ?? clip.id;
    const known = this.links.get(key) ?? this.links.size + 1;
    this.links.set(key, known);
    return known;
  }

  /** What the format has no words for. */
  private own(seq: Sequence, clip: Clip, kind: Track['kind']): Json | undefined {
    const usual = makeClip(clip.kind, { id: clip.id, start: 0, duration: 1 });
    const natural = kind === 'video' ? this.plain.inner(clip) ?? this.plain.asset(clip) : undefined;
    const framed = !!natural?.width && Math.abs((natural.width / natural.height) * (seq.height / seq.width) - 1) > 0.01;
    const { fit, opacity, blend, preservePitch, transform, crop, audio, ramp, text, fill } = clip;
    const [seen, heard] = [kind === 'video', kind === 'audio' || !!clip.sequenceId];
    const keyframes = Object.entries(clip.keyframes).filter(([path, row]) => row.length && (path.startsWith('audio.') ? heard : seen)).map(([path, row]) => [path, row.map(({ t, v, ease }) => ({ t, v: exactly(v), ease }))] as const);
    const parts = {
      ...unusual({ opacity, blend, preservePitch }, { opacity: usual.opacity, blend: usual.blend, preservePitch: usual.preservePitch }), ...(framed || fit === 'none' ? { fit } : {}), ramp,
      ...(seen ? { transform: unusual(transform, usual.transform), crop: unusual(crop, usual.crop), text: text && { text: text.text, width: text.width, style: text.style }, fill } : {}),
      ...(heard ? { audio: unusual(audio, usual.audio) } : {}), ...(keyframes.length ? { keyframes: Object.fromEntries(keyframes) } : {}),
    };
    const own = Object.fromEntries(Object.entries(parts).filter(([, value]) => value !== undefined));
    if (Object.keys(own).length) this.plain.lost.add('places, sizes, crops, levels and titles (they are in the file, but only Cutroom reads them there)');
    return Object.keys(own).length ? own : undefined;
  }
}

export const toOtio = (project: Project, seq: Sequence, pathOf: PathOf): Written => new OtioWriter(project, pathOf).write(seq);
