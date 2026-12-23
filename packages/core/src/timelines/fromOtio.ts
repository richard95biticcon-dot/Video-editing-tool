/**
 * Reads OpenTimelineIO, the JSON that DaVinci Resolve and many tools of post production write. Clips lie one after the other on their tracks, with gaps
 * in between, and every time names the rate it is counted in. A transition reaches into the clips on both sides of it and takes no time itself.
 */
import { CommandError } from '../commands/define';
import { exactFps } from '../time';
import { clipEnd, trimTail } from '../timeline';
import type { Clip, Sequence, Track } from '../types';
import { fileNameOf, fpsNear, framesIn, kindOf, linkUp, partsOf, pathFrom, Reading, tidyName, transitionAround, type ForeignMedia, type ForeignTimelines } from './foreign';
import { ownOf, styled, takeOwn } from './own';
import { setSpeed } from './retime';

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const objectAt = (node: Json | undefined, key: string): Json | undefined => (isObject(node?.[key]) ? (node[key] as Json) : undefined);
const listAt = (node: Json | undefined, key: string): Json[] => (Array.isArray(node?.[key]) ? (node[key] as unknown[]).filter(isObject) : []);
const textAt = (node: Json | undefined, key: string): string => (typeof node?.[key] === 'string' ? (node[key] as string) : '');
/** "Clip.2" is a clip, whichever version of it. */
const kindIn = (node: Json | undefined): string => textAt(node, 'OTIO_SCHEMA').split('.')[0]!;

const rateIn = (time: Json | undefined): number | undefined => (typeof time?.rate === 'number' ? fpsNear(time.rate) : undefined);
function secondsAt(time: Json | undefined): number | undefined {
  if (typeof time?.value !== 'number' || typeof time.rate !== 'number' || !(time.rate > 0) || !Number.isFinite(time.value)) return undefined;
  // Sounds are counted in samples.
  return time.value / (time.rate > 1000 ? time.rate : exactFps(fpsNear(time.rate) ?? time.rate));
}
const rangeAt = (node: Json | undefined, key: string): { start: number; length: number } | undefined => {
  const range = objectAt(node, key);
  const [start, length] = [secondsAt(objectAt(range, 'start_time')), secondsAt(objectAt(range, 'duration'))];
  return start === undefined || length === undefined ? undefined : { start, length };
};

const COLORS: Record<string, string> = {
  red: '#ff5a5a', pink: '#ff7ab8', orange: '#ff9a3d', yellow: '#ffd23d', green: '#4cd07d', cyan: '#4cd3e0', blue: '#5aa9ff', purple: '#9b8cff', magenta: '#e05ad0', black: '#3a3a3a', white: '#f2f2f2',
};
export const markerColor = (name: string): string | undefined => COLORS[name.toLowerCase()];
/** The name of the one that comes closest to a colour. */
export function markerName(color: string): string {
  const far = (other: string): number => partsOf(color).reduce((sum, part, i) => sum + (part - partsOf(other)[i]!) ** 2, 0);
  return Object.entries(COLORS).reduce((best, next) => (far(next[1]) < far(best[1]) ? next : best))[0].toUpperCase();
}

/** Deeper than any program nests, and far from where a computer gives up. */
const DEEPEST = 60;

class OtioReader {
  private readonly reading = new Reading('otio');
  private readonly links = new Map<string, Clip>();
  private readonly pairs: [Clip, Clip][] = [];
  private depth = 0;

  constructor(private readonly root: Json) {}

  read(): ForeignTimelines {
    const visit = (node: Json): void => {
      const kind = kindIn(node);
      if (kind === 'Timeline') this.timeline(node);
      else if (kind === 'Stack' || kind === 'Track') this.sequence(node, textAt(node, 'name'), this.rateOf(node));
      else if (kind === 'SerializableCollection') listAt(node, 'children').forEach(visit);
    };
    visit(this.root);
    linkUp(this.reading, this.pairs);
    return this.reading.done();
  }

  private timeline(node: Json): void {
    const tracks = objectAt(node, 'tracks');
    if (!tracks) return;
    const start = objectAt(node, 'global_start_time');
    const seq = this.sequence(tracks, textAt(node, 'name') || textAt(tracks, 'name'), rateIn(start) ?? this.rateOf(tracks), secondsAt(start) ?? 0);
    const { inPoint, outPoint } = ownOf(node) ?? {};
    if (inPoint !== undefined && outPoint !== undefined && outPoint > inPoint) Object.assign(seq, { inPoint, outPoint });
    this.sized(seq, node);
  }

  private sized(seq: Sequence, node: Json): void {
    const { width, height } = ownOf(node) ?? {};
    if (!width || !height) return;
    Object.assign(seq, { width, height });
    this.reading.unsized.delete(seq.id);
  }

  /** The rate most things on the tracks are counted in, for files that do not say it. */
  private rateOf(node: Json): number {
    const counts = new Map<number, number>();
    const open = [...listAt(node, 'children')];
    for (let item = open.pop(), left = 5000; item && left; item = open.pop(), left--) {
      open.push(...listAt(item, 'children'));
      const rate = rateIn(objectAt(objectAt(item, 'source_range'), 'duration'));
      if (rate) counts.set(rate, (counts.get(rate) ?? 0) + 1);
    }
    const [most] = [...counts].sort((a, b) => b[1] - a[1]);
    if (!most) this.reading.lose('The frame rate of the timeline, which the file does not name', '30 pictures a second');
    return most?.[0] ?? 30;
  }

  private sequence(stack: Json, name: string, fps: number, begins = 0): Sequence {
    if (++this.depth > DEEPEST) throw new CommandError('Timelines lie deeper in each other in this file than any program puts them, so it was not read.', 'Export it again from the program it comes from.');
    const seq = this.reading.sequence({ id: this.reading.id('seq'), name, width: 1920, height: 1080, fps });
    this.reading.unsized.add(seq.id);
    const tracks = kindIn(stack) === 'Track' ? [stack] : listAt(stack, 'children');
    for (const node of tracks) {
      const kind = kindIn(node);
      // A stack can also hold clips by themselves.
      const lane = kind === 'Track' ? node : { OTIO_SCHEMA: 'Track.1', kind: 'Video', children: [node] };
      const what = textAt(lane, 'kind') || 'Video';
      if (what !== 'Video' && what !== 'Audio') this.reading.lose(`A track for "${tidyName(what)}"`, 'left out');
      else this.track(seq, lane, what === 'Audio' ? 'audio' : 'video');
    }
    if (kindIn(stack) === 'Stack') {
      for (const marker of listAt(stack, 'markers')) {
        const range = rangeAt(marker, 'marked_range');
        // Some programs count from the timecode of the timeline, others from its first picture.
        if (range) this.marker(seq, marker, begins && range.start >= begins ? range.start - begins : range.start, range.length);
      }
    }
    if (begins && begins !== 3600) this.reading.lose('A timecode that does not begin at zero', 'begins at zero');
    this.depth--;
    return seq;
  }

  private marker(seq: Sequence, node: Json, at: number, length: number): void {
    const words = [textAt(node, 'name'), textAt(node, 'comment')].filter((text, i, all) => text && all.indexOf(text) === i).join(': ');
    const frames = framesIn(length, seq);
    this.reading.marker(seq, framesIn(at, seq), frames > 1 ? frames : 0, words, markerColor(textAt(node, 'color')));
  }

  private track(seq: Sequence, node: Json, kind: Track['kind']): void {
    const { reading } = this;
    const window = rangeAt(node, 'source_range');
    let at = window ? -window.start : 0;
    let before: Clip | undefined;
    let waiting: Json | undefined;
    const clips: Clip[] = [];
    const blend = (after: Clip | undefined): void => {
      const node = waiting;
      waiting = undefined;
      if (!node) return;
      const [into, out] = [secondsAt(objectAt(node, 'in_offset')) ?? 0, secondsAt(objectAt(node, 'out_offset')) ?? 0];
      const name = textAt(node, 'transition_type') === 'Custom_Transition' || !textAt(node, 'transition_type') ? textAt(node, 'name') || 'dissolve' : textAt(node, 'transition_type').replace(/^SMPTE_/, '');
      const cut = framesIn(at, seq);
      const [start, end] = [framesIn(at - into, seq), framesIn(at + out, seq)];
      if (end <= start) return;
      if (after && before && clipEnd(before) === after.start) after.transitionIn = transitionAround(reading, name, cut, start, end, after, seq.fps);
      else if (after && kind === 'audio') after.audio.fadeIn = Math.min(after.duration, end - start);
      else if (before && kind === 'audio') before.audio.fadeOut = Math.min(before.duration, end - start);
      else if (after) after.transitionIn = transitionAround(reading, name, after.start, after.start, after.start + end - start, after, seq.fps);
      else if (before) before.transitionOut = transitionAround(reading, name, clipEnd(before), clipEnd(before) - (end - start), clipEnd(before), before, seq.fps);
    };
    for (const child of listAt(node, 'children')) {
      const what = kindIn(child);
      if (what === 'Transition') {
        blend(undefined);
        waiting = child;
        continue;
      }
      const length = this.lengthOf(child);
      const [start, end] = [framesIn(at, seq), framesIn(at + length, seq)];
      if (what !== 'Gap' && end <= start) reading.lose('A clip without any length', 'left out', { name: tidyName(textAt(child, 'name'), 'Clip'), start }, seq.fps);
      const clip = what === 'Gap' || end <= start ? undefined : this.item(seq, child, kind, start, end - start);
      blend(clip);
      if (clip) clips.push(clip);
      before = clip;
      at += length;
    }
    blend(undefined);
    if (window) for (const clip of clips) if (clipEnd(clip) > framesIn(window.length, seq)) {
      if (clip.start < framesIn(window.length, seq)) trimTail(clip, framesIn(window.length, seq) - clipEnd(clip), seq.fps);
      else clip.duration = 0;
    }
    for (const effect of listAt(node, 'effects')) reading.lose(`Effect "${this.effectName(effect)}" of a whole track`, 'left out');
    const off = node.enabled === false;
    const { track } = ownOf(node) ?? {};
    reading.lay(seq, reading.track(kind, { name: tidyName(textAt(node, 'name')), hidden: off && kind === 'video', muted: off && kind === 'audio', ...track }), clips.filter((c) => c.duration > 0));
  }

  /** Seconds that something takes on its track. */
  private lengthOf(node: Json): number {
    const own = rangeAt(node, 'source_range');
    if (own) return Math.max(0, own.length);
    const kind = kindIn(node);
    if (kind === 'Clip') return Math.max(0, rangeAt(this.reference(node), 'available_range')?.length ?? 0);
    const inner = listAt(node, 'children').filter((c) => kindIn(c) !== 'Transition').map((c) => this.lengthOf(c));
    return kind === 'Stack' ? Math.max(0, ...inner) : inner.reduce((a, b) => a + b, 0);
  }

  private item(seq: Sequence, node: Json, kind: Track['kind'], start: number, duration: number): Clip | undefined {
    const what = kindIn(node);
    const base = { name: textAt(node, 'name'), start, duration, enabled: node.enabled !== false };
    const { reading } = this;
    const clip = what === 'Clip' ? this.clip(node, kind, base) : what === 'Stack' || what === 'Track' ? this.nested(node, kind, base, seq.fps) : undefined;
    if (!clip) {
      if (what !== 'Clip' && what !== 'Stack' && what !== 'Track') reading.lose(`"${tidyName(textAt(node, 'OTIO_SCHEMA'), 'Something without a name')}"`, 'left out', base, seq.fps);
      return undefined;
    }
    const own = rangeAt(node, 'source_range');
    this.effects(seq, node, clip);
    for (const marker of listAt(node, 'markers')) {
      const range = rangeAt(marker, 'marked_range');
      const at = range && (range.start - (own?.start ?? rangeAt(this.reference(node), 'available_range')?.start ?? 0)) + start / exactFps(seq.fps);
      if (range && at !== undefined && at >= 0 && framesIn(at, seq) < start + duration) this.marker(seq, marker, at, range.length);
    }
    const link = objectAt(objectAt(node, 'metadata'), 'Resolve_OTIO')?.['Link Group ID'];
    if (typeof link === 'number' || typeof link === 'string') {
      const other = this.links.get(`${seq.id}/${link}`);
      if (other) this.pairs.push([other, clip]);
      else this.links.set(`${seq.id}/${link}`, clip);
    }
    const mine = ownOf(node)?.clip;
    if (mine) takeOwn(clip, mine);
    return clip;
  }

  private nested(node: Json, kind: Track['kind'], base: Pick<Clip, 'name' | 'start' | 'duration' | 'enabled'>, fps: number): Clip | undefined {
    if (kind === 'audio') {
      this.reading.lose('A nested timeline on a track for sound', 'left out', base, fps);
      return undefined;
    }
    const inner = this.sequence(node, base.name || 'Nested timeline', fpsNear(ownOf(node)?.fps) ?? fps);
    this.sized(inner, node);
    this.reading.inside.add(inner.id);
    return this.reading.clip('sequence', { ...base, sequenceId: inner.id, sourceIn: Math.max(0, rangeAt(node, 'source_range')?.start ?? 0) });
  }

  private reference(node: Json): Json | undefined {
    const all = objectAt(node, 'media_references');
    return objectAt(all, textAt(node, 'active_media_reference_key') || 'DEFAULT_MEDIA') ?? (all && Object.values(all).find(isObject)) ?? objectAt(node, 'media_reference');
  }

  private clip(node: Json, kind: Track['kind'], base: Pick<Clip, 'name' | 'start' | 'duration' | 'enabled'>): Clip | undefined {
    const reference = this.reference(node);
    const { reading } = this;
    const { text, fill } = ownOf(node)?.clip ?? {};
    if (kind === 'video' && text) return reading.clip('text', { ...base, text: { ...text, style: styled(text.style) } });
    if (kind === 'video' && fill) return reading.clip('solid', { ...base, fill });
    if (kindIn(reference) === 'GeneratorReference') {
      const what = textAt(reference, 'generator_kind') || textAt(reference, 'name');
      if (kind === 'video' && /black/i.test(what)) return reading.clip('solid', { ...base, fill: '#000000' });
      reading.lose(`Generator "${tidyName(what, 'without a name')}"`, 'left out', base);
      return undefined;
    }
    const media = this.media(reference, base.name, kind);
    const own = rangeAt(node, 'source_range');
    const from = (own?.start ?? media.startsAt ?? 0) - (media.startsAt ?? 0);
    const clip = reading.clip(kind === 'audio' ? 'audio' : media.kind === 'image' ? 'image' : 'video', { ...base, assetId: media.key, sourceIn: media.kind === 'image' ? 0 : Math.max(0, from) });
    if (kind === 'video') clip.audio.muted = true;
    return clip;
  }

  private media(reference: Json | undefined, name: string, kind: Track['kind']): ForeignMedia {
    const sequence = kindIn(reference) === 'ImageSequenceReference';
    const address = sequence ? `${textAt(reference, 'target_url_base')}/${textAt(reference, 'name_prefix')}${textAt(reference, 'name_suffix')}` : textAt(reference, 'target_url');
    const path = address && pathFrom(address);
    const own = tidyName((path && fileNameOf(path)) || textAt(reference, 'name') || name, 'Clip');
    const key = path || `name:${own}`;
    const known = this.reading.media.get(key);
    if (known) {
      if (kind === 'audio') known.hasAudio = true;
      else Object.assign(known, { hasVideo: true, kind: kindOf(known.name, true) });
      return known;
    }
    const range = rangeAt(reference, 'available_range');
    const fps = rateIn(objectAt(objectAt(reference, 'available_range'), 'start_time'));
    if (sequence) this.reading.lose('Footage that is a folder of numbered pictures', 'waits for a video file in its place', { name: own, start: 0 });
    const media: ForeignMedia = {
      key, name: own, ...(path && path !== own ? { path } : {}), kind: kindOf(own, kind === 'video'), hasVideo: kind === 'video', hasAudio: kind === 'audio',
      ...(range && range.length > 0 ? { duration: range.length } : {}), ...(fps && fps <= 120 ? { fps } : {}), ...(range ? { startsAt: range.start } : { byTimecode: true as const }),
    };
    this.reading.media.set(key, media);
    return media;
  }

  private readonly effectName = (effect: Json): string => tidyName(textAt(objectAt(objectAt(effect, 'metadata'), 'Resolve_OTIO'), 'Effect Name') || textAt(effect, 'name') || textAt(effect, 'effect_name'), 'without a name');

  private effects(seq: Sequence, node: Json, clip: Clip): void {
    for (const effect of listAt(node, 'effects')) {
      const kind = kindIn(effect);
      const scalar = kind === 'FreezeFrame' ? 0 : effect.time_scalar;
      if ((kind === 'FreezeFrame' || kind === 'LinearTimeWarp') && typeof scalar === 'number' && Number.isFinite(scalar)) {
        if (scalar === 1 || clip.kind === 'image') continue;
        setSpeed(this.reading, clip, scalar, seq.fps);
        // Its range begins with the picture that is seen first. Backwards that is the last one of the part it shows.
        const span = Math.abs(scalar) * (clip.duration / exactFps(seq.fps));
        if (scalar < 0 && clip.sourceIn >= span - 0.05) clip.sourceIn = Math.max(0, clip.sourceIn - span);
      } else this.reading.lose(`Effect "${this.effectName(effect)}"`, 'left out', clip, seq.fps);
    }
  }
}

export function readOtio(text: string): ForeignTimelines {
  let root: unknown;
  try {
    root = JSON.parse(text);
  } catch {
    throw new CommandError('This file is damaged: it is no complete OpenTimelineIO file.', 'Export it again from the program it comes from.');
  }
  if (!isObject(root) || !textAt(root, 'OTIO_SCHEMA')) throw new CommandError('This JSON file holds no timeline.', 'A timeline has the ending .otio. Export it again as OpenTimelineIO.');
  return new OtioReader(root).read();
}
