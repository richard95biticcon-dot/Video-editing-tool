/**
 * Reads Final Cut Pro 7 XML ("xmeml"), which Premiere Pro, DaVinci Resolve and many others write.
 *
 * In it `start` and `end` are frames of the timeline. `in` and `out` are frames of the clip at the clip's own rate, counted from its first picture, and
 * with another speed from the first picture of the clip as it plays then. -1 stands for "where the transition beside it begins or ends".
 */
import { makeTrack } from '../defaults';
import { exactFps } from '../time';
import { clipEnd, transitionWindows, trimHead, trimTail } from '../timeline';
import type { Clip, Ease, Keyframe, Sequence, Track } from '../types';
import { colorOf, decibels, fileNameOf, fpsNear, kindOf, linkUp, pathFrom, Reading, setBlend, tidyName, transitionAround, type ForeignMedia, type ForeignTimelines } from './foreign';
import { retime, setSpeed, type Moment } from './retime';
import { childOf, childrenOf, flagOf, numberOf, textOf, type XmlNode } from './xml';

/** Premiere also writes the exact moment, for cuts in a sound that lie between two pictures. */
const TICKS = 254_016_000_000;
/** Lengths that differ by less come from rounding to whole frames. */
const NEARLY = 1.6;

const rateOf = (node: XmlNode | undefined): number | undefined => {
  const rate = childOf(node, 'rate');
  const timebase = numberOf(rate, 'timebase');
  return timebase === undefined ? undefined : fpsNear(flagOf(rate, 'ntsc') ? (timebase * 1000) / 1001 : timebase);
};

interface Item {
  node: XmlNode;
  /** Frames. For a transition the part it covers. */
  start: number;
  end: number;
  clips: Clip[];
  /** Which channel of its file a sound is, counted from 1. */
  channel?: number;
}

const isTransition = (item: Item | undefined): item is Item => item?.node.name === 'transitionitem';
const isOff = (node: XmlNode): boolean => flagOf(node, 'enabled') === false;

const easeOf = (key: XmlNode): Ease => {
  const name = textOf(key, 'interpolation', 'name')?.toLowerCase() ?? textOf(key, 'interpolation')?.toLowerCase();
  return !name || name.includes('linear') ? 'linear' : name.includes('hold') ? 'hold' : 'inOut';
};

class XmemlReader {
  private readonly reading = new Reading('xmeml');
  private readonly files = new Map<string, XmlNode>();
  private readonly nested = new Map<string, XmlNode>();
  private readonly made = new Map<XmlNode, Sequence>();
  private readonly byId = new Map<string, Clip[]>();
  private readonly links: [string, Clip[]][] = [];
  private readonly oneChannel = new Set<string>();

  constructor(private readonly root: XmlNode) {}

  read(): ForeignTimelines {
    this.collect();
    for (const seq of this.timelines()) this.sequence(seq);
    const pairs = this.links.flatMap(([id, clips]) => {
      const others = this.byId.get(id) ?? [];
      return clips.length === others.length ? clips.map((clip, i) => [clip, others[i]!] as const) : [];
    });
    linkUp(this.reading, pairs.filter(([a, b]) => a !== b));
    return this.reading.done();
  }

  /** A file or a timeline is written down once and only named by its id from then on. */
  private collect(): void {
    const open = [this.root];
    for (let node = open.pop(); node; node = open.pop()) {
      const { id } = node.attrs;
      const known = node.name === 'file' ? this.files : node.name === 'sequence' ? this.nested : null;
      if (known && id && node.children.length && !known.has(id)) known.set(id, node);
      open.push(...node.children.toReversed());
    }
  }

  /** Those that stand for themselves, in bins as well. */
  private timelines(): XmlNode[] {
    const out: XmlNode[] = [];
    const visit = (node: XmlNode): void => {
      if (node.name === 'sequence') out.push(node);
      else if (['xmeml', 'project', 'children', 'bin'].includes(node.name)) node.children.forEach(visit);
    };
    visit(this.root);
    return out;
  }

  private sequence(node: XmlNode): Sequence {
    const known = this.made.get(node);
    if (known) return known;
    const video = childOf(childOf(node, 'media'), 'video');
    const audio = childOf(childOf(node, 'media'), 'audio');
    const format = childOf(childOf(video, 'format'), 'samplecharacteristics');
    const rate = rateOf(node) ?? rateOf(format) ?? rateOf(childOf(node, 'timecode'));
    if (!rate) this.reading.lose('The frame rate of the timeline, which the file does not name', '30 pictures a second');
    const size = (name: string, usual: number): number => {
      const value = numberOf(format, name) ?? usual;
      return value >= 16 && value <= 8192 ? Math.round(value) : usual;
    };
    const seq = this.reading.sequence({ id: this.reading.id('seq'), name: textOf(node, 'name') ?? '', width: size('width', 1920), height: size('height', 1080), fps: rate ?? 30 });
    this.made.set(node, seq);

    const first = numberOf(node, 'timecode', 'frame');
    if (first && Math.round(first / exactFps(seq.fps)) !== 3600) this.reading.lose(`A timecode that begins at ${textOf(node, 'timecode', 'string') ?? first}`, 'begins at zero');
    const [from, to] = [numberOf(node, 'in') ?? -1, numberOf(node, 'out') ?? -1];
    if (from >= 0 && to > from) Object.assign(seq, { inPoint: Math.round(from), outPoint: Math.round(to) });
    for (const marker of childrenOf(node, 'marker')) this.marker(seq, marker, 0);

    const pictures = childrenOf(video, 'track').map((track) => [track, this.items(seq, track, 'video')] as const);
    const sounds = childrenOf(audio, 'track').map((track) => [track, this.items(seq, track, 'audio')] as const);
    this.pairUp(seq, sounds.map(([, items]) => items));
    for (const [, items] of [...pictures, ...sounds]) this.blendCuts(seq, items);
    this.nestedSound(seq, pictures.map(([, items]) => items.flatMap(({ clips }) => clips)), sounds);
    for (const [track, items] of pictures) this.lay(seq, track, items, 'video');
    for (const [track, items] of sounds) this.lay(seq, track, items, 'audio');
    return seq;
  }

  private lay(seq: Sequence, node: XmlNode, items: Item[], kind: Track['kind']): void {
    this.reading.lay(seq, this.reading.track(kind, { locked: flagOf(node, 'locked') ?? false, hidden: isOff(node) && kind === 'video', muted: isOff(node) && kind === 'audio' }), items.flatMap((i) => i.clips));
  }

  private marker(seq: Sequence, node: XmlNode, moved: number, rate = seq.fps, range?: Clip): void {
    const [from, to] = [numberOf(node, 'in') ?? 0, numberOf(node, 'out') ?? -1].map((frame) => Math.round((frame / exactFps(rate)) * exactFps(seq.fps))) as [number, number];
    const at = from + moved;
    if (range && (at < range.start || at >= clipEnd(range))) return;
    const words = [textOf(node, 'name'), textOf(node, 'comment')].filter((text, i, all) => text && all.indexOf(text) === i).join(': ');
    this.reading.marker(seq, at, to > from ? to - from : 0, words);
  }

  // -------------------------------------------------------------------------------------------------------------------
  // Clips

  private items(seq: Sequence, track: XmlNode, kind: 'video' | 'audio'): Item[] {
    const nodes = childrenOf(track, 'clipitem', 'generatoritem', 'transitionitem');
    const covers = (node: XmlNode | undefined) => (node?.name === 'transitionitem' ? { start: numberOf(node, 'start') ?? 0, end: numberOf(node, 'end') ?? 0 } : undefined);
    let last = 0;
    return nodes.map((node, i) => {
      const window = covers(node);
      if (window) return { node, ...window, clips: [] };
      const rate = rateOf(node) ?? seq.fps;
      const [from, to] = [numberOf(node, 'in') ?? -1, numberOf(node, 'out') ?? -1];
      const length = Math.round(((to > from ? to - Math.max(0, from) : numberOf(node, 'duration') ?? 0) / exactFps(rate)) * exactFps(seq.fps));
      let [start, end] = [numberOf(node, 'start') ?? -1, numberOf(node, 'end') ?? -1];
      if (start < 0) start = covers(nodes[i - 1])?.start ?? (end >= 0 ? end - length : last);
      if (end < 0) end = covers(nodes[i + 1])?.end ?? start + length;
      [start, end] = [Math.round(start), Math.round(end)];
      last = end;
      const clip = this.clip(seq, node, kind, start, end - start, rate);
      if (!clip) return { node, start, end, clips: [] };
      const { id } = node.attrs;
      const clips = this.speed(seq, node, clip, rate);
      for (const m of childrenOf(node, 'marker')) this.marker(seq, m, start - Math.round((Math.max(0, from) / exactFps(rate)) * exactFps(seq.fps)), rate, { ...clip, start, duration: end - start });
      if (id) this.byId.set(id, clips);
      for (const link of childrenOf(node, 'link')) {
        const other = textOf(link, 'linkclipref');
        if (other) this.links.push([other, clips]);
      }
      const channel = kind === 'audio' ? numberOf(node, 'sourcetrack', 'trackindex') : undefined;
      return { node, start, end, clips, ...(channel ? { channel } : {}) };
    });
  }

  private clip(seq: Sequence, node: XmlNode, kind: 'video' | 'audio', start: number, duration: number, rate: number): Clip | null {
    const name = textOf(node, 'name') ?? '';
    const base = { name, start, duration, enabled: flagOf(node, 'enabled') ?? true };
    const inner = childOf(node, 'sequence');
    const clip = node.name === 'generatoritem' ? this.generator(seq, node, base)
      : inner ? this.timeline(inner, kind, base)
      : this.footage(seq, node, kind, base);
    if (!clip) return null;
    for (const filter of childrenOf(node, 'filter')) this.effect(seq, filter, clip, node, rate);
    if (kind === 'video') setBlend(this.reading, clip, textOf(node, 'compositemode'), seq.fps);
    return clip;
  }

  private timeline(node: XmlNode, kind: 'video' | 'audio', base: Pick<Clip, 'name' | 'start' | 'duration' | 'enabled'>): Clip | null {
    const content = node.children.length ? node : this.nested.get(node.attrs.id ?? '');
    if (!content || !childOf(content, 'media')) return this.gone('A nested timeline that is not in the file', base);
    const inner = this.sequence(this.nested.get(content.attrs.id ?? '') ?? content);
    this.reading.inside.add(inner.id);
    // Its sound lies on tracks of its own in the file, see `nestedSound`.
    return this.reading.clip(kind === 'audio' ? 'audio' : 'sequence', { ...base, sequenceId: inner.id, fit: 'none' });
  }

  private gone(what: string, base: Pick<Clip, 'name' | 'start'>): null {
    this.reading.lose(what, 'left out', base);
    return null;
  }

  private footage(seq: Sequence, node: XmlNode, kind: 'video' | 'audio', base: Pick<Clip, 'name' | 'start' | 'duration' | 'enabled'>): Clip | null {
    const named = childOf(node, 'file');
    const file = named?.children.length ? named : this.files.get(named?.attrs.id ?? '');
    const source = `${textOf(file, 'mediaSource') ?? ''} ${childrenOf(node, 'filter').map((f) => textOf(f, 'effect', 'effectid')).join(' ')}`.toLowerCase();
    if (kind === 'video' && !textOf(file, 'pathurl')) {
      if (/graphic|title/.test(source)) return this.graphic(node, base);
      if (/adjust/.test(`${source} ${base.name.toLowerCase()}`)) return this.reading.clip('adjustment', base);
      if (/black|slug/.test(source)) return this.reading.clip('solid', { ...base, fill: '#000000' });
      if (/colou?r|matte/.test(source)) {
        this.reading.lose('The colour of a colour clip', 'black', base, seq.fps);
        return this.reading.clip('solid', { ...base, fill: '#000000' });
      }
    }
    const media = this.media(file, named?.attrs.id, base.name, kind);
    return this.reading.clip(kind === 'audio' ? 'audio' : media.kind === 'image' ? 'image' : 'video', { ...base, name: base.name || media.name, assetId: media.key, fit: 'none' });
  }

  private media(file: XmlNode | undefined, id: string | undefined, name: string, kind: 'video' | 'audio'): ForeignMedia {
    const key = id ?? textOf(file, 'pathurl') ?? `name:${name}`;
    const known = this.reading.media.get(key);
    if (known) {
      if (kind === 'audio') known.hasAudio = true;
      else Object.assign(known, { hasVideo: true, kind: kindOf(known.name, true) });
      return known;
    }
    const path = textOf(file, 'pathurl');
    const place = path && pathFrom(path);
    const own = tidyName((place && fileNameOf(place)) || textOf(file, 'name') || name, 'Clip');
    const [picture, sound] = [childOf(childOf(file, 'media'), 'video'), childOf(childOf(file, 'media'), 'audio')];
    const format = childOf(picture, 'samplecharacteristics');
    const fps = rateOf(file) ?? rateOf(format);
    const frames = numberOf(file, 'duration');
    const code = childOf(file, 'timecode');
    const first = numberOf(code, 'frame');
    const [width, height] = [numberOf(format, 'width'), numberOf(format, 'height')];
    const media: ForeignMedia = {
      key, name: own, ...(place && place !== own ? { path: place } : {}), kind: kindOf(own, !!picture || kind === 'video'), hasVideo: !!picture || kind === 'video', hasAudio: !!sound || kind === 'audio',
      ...(fps ? { fps } : {}), ...(frames && frames > 0 && fps ? { duration: frames / exactFps(fps) } : {}), ...(width && height && width > 0 && height > 0 ? { width, height } : {}),
      ...(first !== undefined && first >= 0 && (rateOf(code) ?? fps) ? { startsAt: first / exactFps(rateOf(code) ?? fps!) } : {}),
    };
    this.reading.media.set(key, media);
    if (childrenOf(childOf(file, 'media'), 'audio').length === 1 && numberOf(sound, 'channelcount') === 1) this.oneChannel.add(key);
    return media;
  }

  // -------------------------------------------------------------------------------------------------------------------
  // Titles

  /** A title made in Premiere. Its words are the name of the effect; how they look is not written down in a way that others could read. */
  private graphic(node: XmlNode, base: Pick<Clip, 'name' | 'start' | 'duration' | 'enabled'>): Clip | null {
    const layers = childrenOf(node, 'filter').map((f) => childOf(f, 'effect')).filter((e) => /graphic|text/i.test(textOf(e, 'effectid') ?? ''));
    const words = layers.map((e) => textOf(e, 'name')).filter((name): name is string => !!name && !/^(graphic|shape|text|clip|vector motion|motion)$/i.test(name));
    if (!words.length) return this.gone('A graphic from Premiere', base);
    this.reading.lose('How a title from Premiere looks', 'only its words came along, in a plain style', base);
    return this.reading.title(words.join('\n'), {}, base);
  }

  private generator(seq: Sequence, node: XmlNode, base: Pick<Clip, 'name' | 'start' | 'duration' | 'enabled'>): Clip | null {
    const effect = childOf(node, 'effect');
    const kind = `${textOf(effect, 'effectid') ?? ''} ${textOf(effect, 'name') ?? base.name}`.toLowerCase();
    const words = ['str', 'text', 'text1', 'text2'].map((id) => textOf(this.parameter(effect, id), 'value')).filter((text) => text !== undefined);
    if (words.length) {
      const number = (id: string): number | undefined => numberOf(this.parameter(effect, id), 'value');
      const color = childOf(this.parameter(effect, 'fontcolor') ?? this.parameter(effect, 'color'), 'value');
      const place = childOf(this.parameter(effect, 'origin'), 'value');
      const style = number('fontstyle') ?? 1;
      const font = tidyName(textOf(this.parameter(effect, 'fontname'), 'value'));
      const size = number('fontsize');
      const clip = this.reading.title(words.join('\n'), {
        ...(font ? { font } : {}), ...(size && size > 0 ? { size: Math.min(1000, Math.max(4, Math.round((size * 1080) / Math.min(seq.width, seq.height)))) } : {}),
        align: ({ 1: 'left', 3: 'right' } as const)[number('fontalign') ?? 2] ?? 'center', weight: style === 2 || style === 4 ? 700 : 400, italic: style === 3 || style === 4, ...(color?.children.length ? { fill: this.color(color) } : {}),
      }, base);
      Object.assign(clip.transform, { x: Math.min(1, Math.max(-1, numberOf(place, 'horiz') ?? 0)), y: Math.min(1, Math.max(-1, numberOf(place, 'vert') ?? 0)) });
      return clip;
    }
    if (/slug|black/.test(kind)) return this.reading.clip('solid', { ...base, fill: '#000000' });
    const color = childOf(this.parameter(effect, 'color') ?? this.parameter(effect, 'fillcolor'), 'value');
    if (/colou?r|matte|solid/.test(kind) && color?.children.length) return this.reading.clip('solid', { ...base, fill: this.color(color) });
    return this.gone(`Generator "${tidyName(textOf(effect, 'name') ?? base.name)}"`, base);
  }

  private readonly color = (value: XmlNode): string => {
    const [r, g, b, a] = ['red', 'green', 'blue', 'alpha'].map((name) => numberOf(value, name)) as (number | undefined)[];
    // A see-through colour of zero is how programs write one that has no such thing.
    return colorOf((r ?? 0) / 255, (g ?? 0) / 255, (b ?? 0) / 255, a ? a / 255 : 1);
  };

  // -------------------------------------------------------------------------------------------------------------------
  // Effects

  private parameter(effect: XmlNode | undefined, id: string): XmlNode | undefined {
    return childrenOf(effect, 'parameter').find((p) => textOf(p, 'parameterid')?.toLowerCase() === id);
  }

  private effect(seq: Sequence, filter: XmlNode, clip: Clip, node: XmlNode, rate: number): void {
    const effect = childOf(filter, 'effect');
    const id = textOf(effect, 'effectid')?.toLowerCase() ?? '';
    const name = tidyName(textOf(effect, 'name') ?? id, 'without a name');
    if (id === 'timeremap' || (clip.kind === 'text' && /graphic|text/.test(id))) return;
    if (flagOf(filter, 'enabled') === false) return this.reading.lose(`Effect "${name}", switched off`, 'left out', clip, seq.fps);

    const param = (key: string): XmlNode | undefined => this.parameter(effect, key);
    const from = Math.max(0, numberOf(node, 'in') ?? 0);
    /** Sets a number of the clip, with its keyframes when there are any. */
    const set = (key: string, path: string, turn: (value: number) => number, put: (value: number) => void, axis?: 'horiz' | 'vert'): void => {
      const at = param(key);
      const read = (holder: XmlNode | undefined) => (axis ? numberOf(holder, 'value', axis) : numberOf(holder, 'value'));
      const keys = childrenOf(at, 'keyframe').flatMap((k): Keyframe[] => {
        const [when, value] = [numberOf(k, 'when'), read(k)];
        return when === undefined || value === undefined ? [] : [{ t: Math.round(((when - from) / exactFps(rate)) * exactFps(seq.fps)), v: turn(value), ease: easeOf(k) }];
      }).sort((a, b) => a.t - b.t).filter((k, i, all) => k.t !== all[i + 1]?.t);
      const value = keys[0]?.v ?? (read(at) === undefined ? undefined : turn(read(at)!));
      if (value === undefined) return;
      put(value);
      if (keys.length > 1) clip.keyframes[path] = keys;
    };

    const { transform, crop, audio } = clip;
    if (id === 'basic') {
      const size = this.sizeOf(seq, clip);
      set('scale', 'transform.scale', (v) => Math.max(0, v / 100), (v) => (transform.scale = v));
      set('rotation', 'transform.rotation', (v) => v, (v) => (transform.rotation = v));
      set('center', 'transform.x', (v) => (v * size.width) / seq.width, (v) => (transform.x = v), 'horiz');
      set('center', 'transform.y', (v) => (v * size.height) / seq.height, (v) => (transform.y = v), 'vert');
      const pivot = childOf(param('centeroffset'), 'value');
      const [px, py] = [numberOf(pivot, 'horiz') ?? 0, numberOf(pivot, 'vert') ?? 0];
      if (px || py) {
        const [ax, ay] = [Math.min(1.5, Math.max(-0.5, 0.5 + px)), Math.min(1.5, Math.max(-0.5, 0.5 + py))];
        Object.assign(transform, { anchorX: ax, anchorY: ay });
        // There the position is that of the pivot, here it is that of the middle.
        this.shift(clip, 'x', ((0.5 - ax) * size.width) / seq.width);
        this.shift(clip, 'y', ((0.5 - ay) * size.height) / seq.height);
      }
    } else if (id === 'crop') {
      for (const side of ['left', 'top', 'right', 'bottom'] as const) set(side, `crop.${side}`, (v) => Math.min(0.99, Math.max(0, v / 100)), (v) => (crop[side] = v));
      if (numberOf(param('edgefeather'), 'value')) this.reading.lose('The soft edge of a crop', 'a sharp edge', clip, seq.fps);
    } else if (id === 'opacity') set('opacity', 'opacity', (v) => Math.min(1, Math.max(0, v / 100)), (v) => (clip.opacity = v));
    else if (id === 'audiolevels') set('level', 'audio.volume', decibels, (v) => (audio.volume = v));
    else if (id === 'audiopan') set('pan', 'audio.pan', (v) => Math.min(1, Math.max(-1, v)), (v) => (audio.pan = v));
    else if (id !== 'deformation' || this.isBent(effect)) this.reading.lose(`Effect "${name}"`, 'left out', clip, seq.fps);
  }

  /** Whether a "Distort" does anything: some programs write one onto every clip. */
  private isBent(effect: XmlNode | undefined): boolean {
    const corners = childrenOf(effect, 'parameter').flatMap((p) => ['horiz', 'vert'].map((axis) => numberOf(p, 'value', axis))).filter((v) => v !== undefined);
    return !!numberOf(this.parameter(effect, 'aspect'), 'value') || corners.some((v) => Math.abs(Math.abs(v) - 0.5) > 0.001);
  }

  private shift(clip: Clip, axis: 'x' | 'y', by: number): void {
    clip.transform[axis] += by;
    for (const key of clip.keyframes[`transform.${axis}`] ?? []) key.v += by;
  }

  /** The size that positions of a clip are measured in: that of its file. */
  private sizeOf(seq: Sequence, clip: Clip): { width: number; height: number } {
    const media = this.reading.media.get(clip.assetId ?? '');
    const inner = this.reading.timeline(clip.sequenceId);
    return { width: media?.width ?? inner?.width ?? seq.width, height: media?.height ?? inner?.height ?? seq.height };
  }

  /** Where in its file a clip begins, and how fast it plays. */
  private speed(seq: Sequence, node: XmlNode, clip: Clip, own: number): Clip[] {
    if (!clip.assetId && !clip.sequenceId) return [clip];
    const rate = exactFps(own);
    const shown = clip.duration / exactFps(seq.fps);
    const [from, to] = [Math.max(0, numberOf(node, 'in') ?? 0), numberOf(node, 'out') ?? -1];
    const used = to > from ? (to - from) / rate : shown;
    const near = (a: number, b: number): boolean => Math.abs(a - b) <= NEARLY / Math.min(rate, exactFps(seq.fps));
    const extra = (numberOf(node, 'subclipinfo', 'startoffset') ?? 0) / rate;
    const effect = childrenOf(node, 'filter').filter((f) => flagOf(f, 'enabled') !== false).map((f) => childOf(f, 'effect')).find((e) => textOf(e, 'effectid')?.toLowerCase() === 'timeremap');

    const keys = childrenOf(this.parameter(effect, 'graphdict'), 'keyframe').flatMap((k): Moment[] => {
      const [when, value] = [numberOf(k, 'when'), numberOf(k, 'value')];
      return when === undefined || value === undefined ? [] : [[(when - from) / rate, value / rate + extra]];
    });
    if (keys.length > 1) return retime(this.reading, clip, keys, seq.fps);

    const pace = (numberOf(this.parameter(effect, 'speed'), 'value') ?? 100) / 100;
    const backwards = textOf(this.parameter(effect, 'reverse'), 'value')?.toLowerCase() === 'true' !== pace < 0;
    // Some programs count in frames of the timeline although the clip names another rate.
    const counted = !near(used, shown) && near((used * rate) / exactFps(seq.fps), shown) ? exactFps(seq.fps) : rate;
    // More of the file than there is time for, and no word about a speed: then this is the speed.
    const speed = effect || counted !== rate || near(used, shown) ? Math.abs(pace) : used / shown;
    if (speed !== 1 || backwards) setSpeed(this.reading, clip, backwards ? -speed : speed, seq.fps);
    if (!speed || (!near(used, shown) && near(used, shown * speed))) clip.sourceIn = from / rate + extra;
    else {
      const ticks = numberOf(node, 'pproTicksIn');
      const exact = ticks !== undefined && Math.abs(ticks / TICKS - from / counted) < 1.01 / counted ? ticks / TICKS : from / counted;
      const media = this.reading.media.get(clip.assetId ?? '');
      const whole = media?.duration ?? ((numberOf(node, 'duration') ?? 0) / counted) * speed;
      clip.sourceIn = backwards ? Math.max(0, whole - (exact + shown) * speed) : exact * speed + extra;
    }
    if (clip.kind === 'image') Object.assign(clip, { sourceIn: 0, speed: 1, reversed: false });
    return [clip];
  }

  // -------------------------------------------------------------------------------------------------------------------
  // What lies beside each other

  /** Lets the clips on both sides of a transition meet where the cut is. */
  private blendCuts(seq: Sequence, items: Item[]): void {
    items.forEach((item, i) => {
      if (!isTransition(item)) return;
      const [before, after] = [items[i - 1]?.clips.at(-1), items[i + 1]?.clips[0]];
      const { start, end } = item;
      const name = textOf(item.node, 'effect', 'name') ?? textOf(item.node, 'effect', 'effectid');
      if (end <= start || (!before && !after)) return;
      const align = textOf(item.node, 'alignment')?.toLowerCase() ?? 'center';
      const joined = before && after && after.start <= clipEnd(before);
      if (joined) {
        const cut = after.start === clipEnd(before) ? after.start : align.startsWith('start') ? start : align.startsWith('end') ? end : start + Math.floor((end - start) / 2);
        if (cut <= before.start || cut >= clipEnd(after)) return this.reading.lose('A transition that is longer than its clips', 'a plain cut', after, seq.fps);
        if (clipEnd(before) > cut) trimTail(before, cut - clipEnd(before), seq.fps);
        if (after.start < cut) trimHead(after, cut - after.start, seq.fps);
        after.transitionIn = transitionAround(this.reading, name, cut, start, end, after, seq.fps);
        return;
      }
      const length = end - start;
      if (after && Math.abs(after.start - start) <= 1) {
        if (after.kind === 'audio') after.audio.fadeIn = Math.min(length, after.duration);
        else after.transitionIn = transitionAround(this.reading, name, start, start, end, after, seq.fps);
      } else if (before && Math.abs(clipEnd(before) - end) <= 1) {
        if (before.kind === 'audio') before.audio.fadeOut = Math.min(length, before.duration);
        else before.transitionOut = transitionAround(this.reading, name, end, start, end, before, seq.fps);
      } else this.reading.lose(`Transition "${tidyName(name)}" that touches no clip`, 'left out', { name: tidyName(name), start }, seq.fps);
    });
  }

  /**
   * Both sides of a stereo sound are clips on two tracks in the file. Here they are one again. Two microphones on the two sides of one recording are not
   * such a pair: they are marked as single sounds, or both sit in the middle.
   */
  private pairUp(seq: Sequence, tracks: Item[][]): void {
    const pan = ({ node }: Item): number | undefined => {
      const effect = childrenOf(node, 'filter').map((f) => childOf(f, 'effect')).find((e) => textOf(e, 'effectid')?.toLowerCase() === 'audiopan');
      return numberOf(this.parameter(effect, 'pan'), 'value');
    };
    const type = (item: Item): string | undefined => item.node.attrs.premiereChannelType?.toLowerCase();
    const single = (item: Item): boolean => type(item) === 'mono';
    const key = ({ node, start, end, clips: [clip] }: Item): string => [clip?.assetId ?? clip?.sequenceId, start, end, numberOf(node, 'in'), numberOf(node, 'out')].join('|');
    const hearOnly = (item: Item, side: 'left' | 'right'): void => {
      // A recording with one channel has the same on both sides.
      if (!this.oneChannel.has(item.clips[0]?.assetId ?? '')) for (const clip of item.clips) clip.audio.channels = side;
    };
    tracks.forEach((items, i) => {
      const partners = new Map((tracks[i + 1] ?? []).filter((item) => item.channel === 2).map((item) => [key(item), item]));
      for (const item of items) {
        const other = item.channel === 1 && item.clips.length ? partners.get(key(item)) : undefined;
        const [here, there] = [pan(item), other && pan(other)];
        // Two that say they are the sides of a stereo sound have the same balance.
        const pair = other && type(item) === 'stereo' && type(other) === 'stereo';
        const apart = single(item) || (other && (single(other) || (!pair && here !== undefined && here === there)));
        if (apart || (item.channel === 2 && here === 0)) hearOnly(item, item.channel === 2 ? 'right' : 'left');
        else if (other) {
          // Whoever is linked with the other side is linked with this clip from now on.
          other.clips.splice(0, other.clips.length, ...item.clips);
          other.clips = [];
          // Hard left and hard right together are the whole sound.
          if (Math.abs(here ?? 0) === 1 && here !== there) for (const clip of item.clips) clip.audio.pan = 0;
        }
        if ((item.channel ?? 0) > 2 && item.clips[0]) this.reading.lose(`Channel ${item.channel} of a recording by itself`, 'all of its channels together', item.clips[0], seq.fps);
      }
    });
  }

  /** A nested timeline brings its sound along here, so what the file says about that goes to its picture. */
  private nestedSound(seq: Sequence, pictures: Clip[][], sounds: (readonly [track: XmlNode, items: Item[]])[]): void {
    const shown = pictures.flatMap((clips) => clips.flatMap((clip, i) => (clip.sequenceId ? [{ clip, blendsOut: !!clip.transitionOut || (clips[i + 1]?.start === clipEnd(clip) && !!clips[i + 1]!.transitionIn) }] : [])));
    const heard = new Set<Clip>();
    for (const [, items] of sounds) {
      // What blends into such a sound on its track fades by itself from now on.
      for (const { from, to, start, end } of transitionWindows(makeTrack('audio', { clips: items.flatMap(({ clips }) => clips) }))) {
        if (!from || !to || !from.sequenceId === !to.sequenceId) continue;
        if (to.sequenceId) trimTail(from, end - clipEnd(from), seq.fps);
        else trimHead(to, start - to.start, seq.fps);
        if (to.sequenceId) from.audio.fadeOut = end - start;
        else to.audio.fadeIn = end - start;
        if (from.sequenceId) delete to.transitionIn;
      }
    }
    for (const [track, items] of sounds) for (const item of items) {
      const [sound] = item.clips;
      if (!sound?.sequenceId) continue;
      item.clips = [];
      const shared = ({ clip }: { clip: Clip }): number => (clip.sequenceId === sound.sequenceId && !heard.has(clip) ? Math.min(clipEnd(clip), clipEnd(sound)) - Math.max(clip.start, sound.start) : 0);
      const picture = shown.reduce<(typeof shown)[number] | undefined>((best, next) => (shared(next) > (best ? shared(best) : 0) ? next : best), undefined);
      if (!picture) {
        this.reading.lose('The sound of a nested timeline without its picture', 'left out', sound, seq.fps);
        continue;
      }
      const { clip, blendsOut } = picture;
      heard.add(clip);
      // Beside another picture it reaches further, and here it goes along with the picture below that as well.
      const [before, after] = [clip.start - sound.start, clipEnd(sound) - clipEnd(clip)];
      if ((Math.abs(before) > 1 && !clip.transitionIn) || (Math.abs(after) > 1 && !blendsOut)) this.reading.lose('The sound of a nested timeline that is not as long as its picture', 'as long as the picture', clip, seq.fps);
      const { fadeIn, fadeOut, muted } = sound.audio;
      clip.audio = { ...sound.audio, fadeIn: clip.transitionIn ? 0 : Math.max(0, fadeIn - before), fadeOut: blendsOut ? 0 : Math.max(0, fadeOut - after), muted: muted || !sound.enabled || isOff(track) };
      for (const [path, keys] of Object.entries(sound.keyframes)) clip.keyframes[path] = keys.map((key) => ({ ...key, t: key.t - before }));
    }
    // The sound of footage lies on tracks of its own, or it was left away on purpose.
    for (const clip of pictures.flat()) if (!heard.has(clip)) clip.audio.muted = true;
  }
}

export const readXmeml = (root: XmlNode): ForeignTimelines => new XmemlReader(root).read();
