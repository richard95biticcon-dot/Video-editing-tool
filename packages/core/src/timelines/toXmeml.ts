/**
 * Writes Final Cut Pro 7 XML ("xmeml"), the one that both Premiere Pro and DaVinci Resolve open.
 *
 * In it `start` and `end` are frames of the timeline, `in` and `out` frames of the clip as it plays, so with another speed they count the frames after the
 * change. -1 stands for the beginning or the end of the transition beside it, and `in` and `out` then hold what is seen below that as well. A stereo sound
 * is two clips on two tracks that know of each other.
 */
import { clipSize, refScale } from '../layout';
import { exactFps, timecode } from '../time';
import { clipEnd, sequenceDuration, sourceSpan, type TransitionWindow } from '../timeline';
import { SILENCE_DB, type Asset, type BlendMode, type Clip, type Keyframe, type Marker, type Project, type Sequence, type Track, type Transition } from '../types';
import { partsOf } from './foreign';
import { corners, isUsual, moments, Plain, within, wordsOf, type PathOf, type Written } from './plain';
import { element, printXml, type Content, type XmlNode } from './xml';

/** Premiere also reads the exact moment, for cuts in a sound that lie between two pictures. */
const TICKS = 254_016_000_000;

/** What the format calls the blends that it has. `texturize` is the word in its files for the one that is shown as Overlay. */
const BLENDS: Partial<Record<BlendMode, string>> = {
  add: 'add', subtract: 'subtract', difference: 'difference', multiply: 'multiply', screen: 'screen', overlay: 'texturize', 'hard-light': 'hardlight', 'soft-light': 'softlight', darken: 'darken', lighten: 'lighten',
};
const TRANSITIONS: Readonly<Record<string, readonly [name: string, category: string]>> = {
  luma: ['Gradient Wipe', 'Wipe'], wipe: ['Edge Wipe', 'Wipe'], clock: ['Clock Wipe', 'Wipe'], iris: ['Oval Iris', 'Iris'], doors: ['Center Split Slide', 'Slide'], push: ['Push Slide', 'Slide'], slide: ['Slide', 'Slide'], zoom: ['Cross Zoom', 'Stretch'], spin: ['Spinback 3D', '3D Simulation'],
};

interface Item {
  id: string;
  clip: Clip;
  kind: 'video' | 'audio';
  /** Which channel of its file a sound plays, and whether it is one half of a stereo sound. */
  channel: 1 | 2;
  paired: boolean;
  /** Both counted from 1. */
  track: number;
  index: number;
}

interface Lane {
  track: Track;
  kind: Item['kind'];
  items: Item[];
  /** Which half of a stereo track it is, if it is one. */
  half?: 0 | 1;
}

const flag = (on: boolean): string => (on ? 'TRUE' : 'FALSE');
const round = (value: number, digits = 4): number => Math.round(value * 10 ** digits) / 10 ** digits + 0;
const gain = (db: number): number => (db <= SILENCE_DB ? 0 : round(10 ** (db / 20), 5));
const leaf = (name: string, content: string | number): XmlNode => element(name, {}, content);

/** Files can have any rate, but the format only has whole ones and those of American television. */
function rateOf(fps: number): { node: XmlNode; exact: number } {
  const timebase = Math.max(1, Math.round(fps));
  const slower = (timebase * 1000) / 1001;
  const ntsc = Math.abs(slower - exactFps(fps)) < Math.abs(timebase - exactFps(fps));
  return { node: element('rate', {}, leaf('timebase', timebase), leaf('ntsc', flag(ntsc))), exact: ntsc ? slower : timebase };
}

function codeAt(seconds: number, fps: number): XmlNode {
  const { node, exact } = rateOf(fps);
  const frame = Math.round(seconds * exact);
  return element('timecode', {}, node, leaf('string', timecode(frame, fps)), leaf('frame', frame), leaf('displayformat', 'NDF'));
}

const parameter = (id: string, name: string, value: Content, keys: readonly (readonly [when: number, value: Content])[] = []): XmlNode =>
  element('parameter', {}, leaf('parameterid', id), leaf('name', name), element('value', {}, value), keys.map(([when, v]) => element('keyframe', {}, leaf('when', when), element('value', {}, v))));
const effect = (name: string, id: string, category: string, type: string, media: Item['kind'], ...content: Content[]): XmlNode =>
  element('effect', {}, leaf('name', name), leaf('effectid', id), leaf('effectcategory', category), leaf('effecttype', type), leaf('mediatype', media), content);
const colour = (color: string | undefined): XmlNode[] => {
  const [r, g, b, a] = partsOf(color).map((part) => Math.round(part * 255)) as [number, number, number, number];
  // A see-through colour of zero is how programs write one that has no such thing.
  return [leaf('alpha', a === 255 ? 0 : a), leaf('red', r), leaf('green', g), leaf('blue', b)];
};

/** Loudness is counted in decibels here and in a factor there, so the way between two points must not be long. */
const close = (keys: readonly Keyframe[]): Keyframe[] =>
  keys.flatMap((key, i) => {
    const next = keys[i + 1];
    const parts = next ? Math.min(next.t - key.t, Math.ceil(Math.abs(next.v - key.v) / 6)) : 1;
    return next && parts > 1 ? Array.from({ length: parts }, (_, n) => key.t + Math.round((n * (next.t - key.t)) / parts)).map((t): Keyframe => ({ ...key, t, v: key.v + ((next.v - key.v) * (t - key.t)) / (next.t - key.t) })) : [key];
  });

class XmemlWriter {
  private readonly plain: Plain;
  private readonly written = new Set<string>();
  private ids = 0;

  constructor(project: Project, private readonly pathOf: PathOf) {
    this.plain = new Plain(project);
  }

  write(seq: Sequence): Written {
    const root = element('xmeml', { version: 5 }, this.sequence(this.plain.whole(seq)));
    return { text: printXml(root, 'xmeml'), lost: [...this.plain.lost] };
  }

  /** The first time that something is needed it is written down, and from then on it is only called by its id. */
  private once(name: 'file' | 'sequence', id: string, content: () => Content): XmlNode {
    if (this.written.has(id)) return element(name, { id });
    this.written.add(id);
    return element(name, { id }, content());
  }

  private lose(when: boolean, what: string): void {
    if (when) this.plain.lost.add(what);
  }

  private sequence(seq: Sequence): XmlNode {
    return this.once('sequence', seq.id, () => {
      const { node: rate } = rateOf(seq.fps);
      const lanes = this.lanes(seq);
      const together = new Map<string, Item[]>();
      for (const item of lanes.flatMap(({ items }) => items)) {
        const key = item.clip.linkId ?? item.clip.id;
        const known = together.get(key);
        if (known) known.push(item);
        else together.set(key, [item]);
      }
      const tracks = (kind: Item['kind']): XmlNode[] => lanes.filter((lane) => lane.kind === kind).map((lane) => this.track(seq, lane, together));
      return [
        leaf('name', seq.name), leaf('duration', sequenceDuration(seq)), rate, codeAt(0, seq.fps), seq.inPoint !== null && leaf('in', seq.inPoint), seq.outPoint !== null && leaf('out', seq.outPoint),
        element('media', {},
          element('video', {}, element('format', {}, element('samplecharacteristics', {}, rate, leaf('width', seq.width), leaf('height', seq.height), leaf('anamorphic', 'FALSE'), leaf('pixelaspectratio', 'square'), leaf('fielddominance', 'none'))), tracks('video')),
          element('audio', {}, leaf('numOutputChannels', 2), element('format', {}, element('samplecharacteristics', {}, leaf('depth', 16), leaf('samplerate', 48000))),
            element('outputs', {}, [1, 2].map((side) => element('group', {}, leaf('index', side), leaf('numchannels', 1), leaf('downmix', 0), element('channel', {}, leaf('index', side))))), tracks('audio'))),
        seq.markers.map(({ name, at, duration }: Marker) => element('marker', {}, leaf('name', name), leaf('in', at), leaf('out', duration ? at + duration : -1))),
      ];
    });
  }

  /** Which clips lie on which tracks there, so that they can name each other. */
  private lanes(seq: Sequence): Lane[] {
    const lanes: Lane[] = [];
    const lay = (kind: Item['kind'], track: Track, half: 0 | 1 | undefined, channel: (clip: Clip) => 1 | 2): void => {
      if (!track.clips.length) return;
      const at = lanes.filter((lane) => lane.kind === kind).length + 1;
      lanes.push({ track, kind, ...(half === undefined ? {} : { half }), items: track.clips.map((clip, i) => ({ id: `clipitem-${++this.ids}`, clip, kind, channel: channel(clip), paired: half !== undefined, track: at, index: i + 1 })) });
    };
    for (const track of seq.tracks) if (track.kind === 'video') lay('video', track, undefined, () => 1);
    for (const track of seq.tracks) {
      const pairs = this.plain.sounds(track, seq.fps, { counts: (clip) => !this.single(clip) });
      lay('audio', pairs, 0, () => 1);
      lay('audio', pairs, 1, () => 2);
      lay('audio', this.plain.sounds(track, seq.fps, { counts: this.single }), undefined, (clip) => (clip.audio.channels === 'right' && this.plain.asset(clip)?.channels !== 1 ? 2 : 1));
    }
    return lanes;
  }

  /** One channel by itself: a recording that has no other, or one side of a stereo sound. */
  private readonly single = (clip: Clip): boolean => !clip.sequenceId && (this.plain.asset(clip)?.channels === 1 || clip.audio.channels === 'left' || clip.audio.channels === 'right');

  private track(seq: Sequence, { track, kind, items, half }: Lane, together: ReadonlyMap<string, readonly Item[]>): XmlNode {
    const windows = this.plain.windows(track);
    const content = items.flatMap((item, i): XmlNode[] => {
      const { clip } = item;
      const [into, out] = [windows.find((w) => w.to === clip), windows.find((w) => w.from === clip)];
      const [before, after] = [items[i - 1]?.clip, items[i + 1]?.clip];
      const fades = kind === 'audio' ? [
        !into && clip.audio.fadeIn && !(before && clipEnd(before) === clip.start) ? { start: clip.start, end: clip.start + clip.audio.fadeIn } : null,
        !out && clip.audio.fadeOut && !(after && after.start === clipEnd(clip)) ? { start: clipEnd(clip) - clip.audio.fadeOut, end: clipEnd(clip) } : null,
      ] : [];
      const [fadeIn, fadeOut] = fades;
      return [
        into ? this.transition(seq, kind, into, into.from ? 'center' : 'start-black', into.transition) : fadeIn ? this.transition(seq, kind, fadeIn, 'start-black') : null,
        this.item(seq, item, into, out, [!!fadeIn, !!fadeOut], together.get(clip.linkId ?? clip.id) ?? []),
        out && !out.to ? this.transition(seq, kind, out, 'end-black', out.transition) : fadeOut ? this.transition(seq, kind, fadeOut, 'end-black') : null,
      ].filter((node) => node !== null);
    });
    const type = kind === 'video' ? {} : half === undefined ? { currentExplodedTrackIndex: 0, totalExplodedTrackCount: 1, premiereTrackType: 'Mono' } : { currentExplodedTrackIndex: half, totalExplodedTrackCount: 2, premiereTrackType: 'Stereo' };
    return element('track', type, content, leaf('enabled', flag(!(kind === 'video' ? track.hidden : track.muted))), leaf('locked', flag(track.locked)), kind === 'audio' && leaf('outputchannelindex', (half ?? 0) + 1));
  }

  private transition(seq: Sequence, kind: Item['kind'], { start, end }: Pick<TransitionWindow, 'start' | 'end'>, alignment: string, look?: Transition): XmlNode {
    const rest = [leaf('wipecode', 0), leaf('wipeaccuracy', 100), leaf('startratio', 0), leaf('endratio', 1), leaf('reverse', 'FALSE')];
    const made = (): XmlNode => {
      // Constant power keeps two sounds as loud as they are, constant gain two that are the same wave.
      const [fade, id] = (look?.same ?? 0) > 0.5 ? ['Cross Fade ( 0dB)', 'KGAudioTransCrossFade0dB'] : ['Cross Fade (+3dB)', 'KGAudioTransCrossFade3dB'];
      if (kind === 'audio' || !look) return element('effect', {}, leaf('name', fade), leaf('effectid', id), leaf('effecttype', 'transition'), leaf('mediatype', 'audio'), rest);
      this.lose(!isUsual(look), 'the look of some transitions (each is the nearest one there, or a dissolve)');
      const color = String(look.params.color ?? '').toLowerCase();
      const [name, category] = look.type === 'dip' ? [color === '#ffffff' ? 'Dip to White' : color === '#000000' ? 'Dip to Black' : 'Dip to Color Dissolve', 'Dissolve'] : TRANSITIONS[look.type] ?? ['Cross Dissolve', 'Dissolve'];
      return effect(name, name, category, 'transition', 'video', rest, look.type === 'dip' && parameter('color', 'Color', colour(color)));
    };
    return element('transitionitem', {}, rateOf(seq.fps).node, leaf('start', start), leaf('end', end), leaf('alignment', alignment), made());
  }

  private item(seq: Sequence, item: Item, into: TransitionWindow | undefined, out: TransitionWindow | undefined, faded: readonly [boolean, boolean], group: readonly Item[]): XmlNode {
    const { clip, kind } = item;
    // What of it is seen below the transitions at its ends, before its own first frame and after its last.
    const [head, tail] = [into ? clip.start - into.start : 0, out ? out.end - clipEnd(clip) : 0];
    const length = head + clip.duration + tail;
    const rate = exactFps(seq.fps);
    const { speed, sourceIn, reversed, ramp } = clip;
    const [span, whole] = [sourceSpan(clip, seq.fps), this.plain.secondsOf(clip)];
    const footage = !!(clip.assetId ?? clip.sequenceId) && whole !== undefined;
    const steady = footage && !ramp && speed > 0;
    const begins = steady ? ((reversed ? whole - sourceIn - span : sourceIn) / speed) * rate - head : 0;
    const from = Math.max(0, Math.round(begins));
    const start = [leaf('start', into ? -1 : clip.start), leaf('end', out ? -1 : clipEnd(clip)), leaf('in', from), leaf('out', from + length)];
    const exact = steady && speed === 1 && !reversed ? [leaf('pproTicksIn', Math.round((Math.max(0, begins) / rate) * TICKS)), leaf('pproTicksOut', Math.round(((Math.max(0, begins) + length) / rate) * TICKS))] : [];
    const duration = Math.max(from + length, steady ? Math.round((whole / speed) * rate) : 0);
    const { node: slate } = rateOf(seq.fps);
    /** Points of a setting, counted the way `in` is. */
    const row = (path: string, value: (v: number) => Content, keys = clip.keyframes[path]): [number, Content][] => (keys?.length ? within(keys, -head, clip.duration + tail).map(({ t, v }) => [from + head + t, value(v)]) : []);

    if (kind === 'video' && (clip.kind === 'text' || clip.kind === 'solid')) {
      return element('generatoritem', { id: item.id }, leaf('name', clip.name), leaf('enabled', flag(clip.enabled)), leaf('duration', duration), slate, start, leaf('anamorphic', 'FALSE'), leaf('alphatype', 'none'),
        clip.kind === 'text' ? this.title(seq, clip) : effect('Color', 'Color', 'Matte', 'generator', 'video', parameter('fillcolor', 'Color', colour(clip.fill))),
        this.look(seq, clip, row), this.blend(clip));
    }
    const inner = this.plain.inner(clip);
    const asset = this.plain.asset(clip);
    this.lose(kind === 'audio' && footage && clip.preservePitch && (!!ramp || speed !== 1), 'the pitch of voices and music at another speed (it changes with the speed there)');
    this.lose(kind === 'audio' && (asset?.channels ?? 0) > 2, 'the channels of recordings beyond the first two');
    const links = group.length > 1 && group.length <= 64 ? group.map((other) => element('link', {}, leaf('linkclipref', other.id), leaf('mediatype', other.kind), leaf('trackindex', other.track), leaf('clipindex', other.index), other.kind === 'audio' && leaf('groupindex', this.pairOf(group, other)))) : [];
    return element('clipitem', { id: item.id, ...(kind === 'audio' ? { premiereChannelType: item.paired ? 'stereo' : 'mono' } : {}) },
      leaf('name', clip.name), leaf('enabled', flag(clip.enabled)), leaf('duration', duration), slate, start, exact, clip.kind === 'image' && leaf('stillframe', 'TRUE'),
      inner ? this.sequence(inner) : asset && this.file(asset, seq),
      kind === 'video' ? [this.blend(clip), this.look(seq, clip, row)] : this.loudness(clip, row, faded),
      footage && this.pace(clip, head, tail, seq.fps),
      element('sourcetrack', {}, leaf('mediatype', kind), leaf('trackindex', item.channel)), links);
  }

  /** Both halves of a stereo sound have the same number among those that are linked, and nobody else. */
  private pairOf(group: readonly Item[], item: Item): number {
    const sounds = [...new Set(group.filter(({ kind }) => kind === 'audio').map(({ clip }) => clip.id))];
    return sounds.indexOf(item.clip.id) + 1;
  }

  private file(asset: Asset, seq: Sequence): XmlNode {
    return this.once('file', asset.id, () => {
      const { node: rate, exact } = rateOf(asset.fps || seq.fps);
      return [
        leaf('name', asset.name), leaf('pathurl', this.pathOf(asset)), rate, asset.duration > 0 && asset.kind !== 'image' && leaf('duration', Math.max(1, Math.round(asset.duration * exact))), asset.startsAt !== undefined && codeAt(asset.startsAt, asset.fps || seq.fps),
        element('media', {},
          asset.kind !== 'audio' && element('video', {}, element('samplecharacteristics', {}, rate, leaf('width', asset.width), leaf('height', asset.height), leaf('anamorphic', 'FALSE'), leaf('pixelaspectratio', 'square'), leaf('fielddominance', 'none'))),
          asset.hasAudio && element('audio', {}, element('samplecharacteristics', {}, leaf('depth', 16), leaf('samplerate', 48000)), leaf('channelcount', asset.channels ?? 2))),
      ];
    });
  }

  private title(seq: Sequence, { text, transform, keyframes }: Clip): XmlNode {
    const { style } = text!;
    const [bold, still] = [style.weight >= 600, !keyframes['transform.scale']];
    return effect('Text', 'Text', 'Text', 'generator', 'video',
      parameter('str', 'Text', wordsOf(text!).replace(/\n/g, '\r')), parameter('fontname', 'Font', style.font), parameter('fontsize', 'Size', round(style.size * refScale(seq) * (still ? transform.scale * Math.max(transform.scaleX, transform.scaleY) : 1), 1)),
      parameter('fontstyle', 'Style', bold ? (style.italic ? 4 : 2) : style.italic ? 3 : 1), parameter('fontalign', 'Alignment', { left: 1, center: 2, right: 3 }[style.align]), parameter('fontcolor', 'Font Color', colour(style.fill)),
      parameter('origin', 'Origin', [leaf('horiz', round(transform.x)), leaf('vert', round(transform.y))]));
  }

  /** Position, size, turn, crop and opacity. */
  private look(seq: Sequence, clip: Clip, row: (path: string, value: (v: number) => Content, keys?: Keyframe[]) => [number, Content][]): XmlNode[] {
    const { transform: t, crop, keyframes, text } = clip;
    const inner = this.plain.inner(clip);
    const asset = this.plain.asset(clip);
    const natural = inner ?? (asset?.width ? asset : null);
    const own = clip.kind === 'text' ? null : natural;
    const shown = own ? clipSize(clip, own, seq).width / own.width : 1;
    const moving = (...paths: string[]): boolean => paths.some((path) => keyframes[path]?.length);
    this.lose(t.flipX || t.flipY, 'mirrored pictures (they are the right way round there)');
    this.lose(Math.abs(t.scaleX - t.scaleY) > 0.005 || moving('transform.scaleX', 'transform.scaleY'), 'stretched pictures (they keep their shape there)');
    const stretch = Math.max(t.scaleX, t.scaleY);
    // A title that stands still has its place and its size in itself.
    const still = !!text && !moving('transform.x', 'transform.y', 'transform.scale', 'transform.rotation') && !t.rotation;
    const [wide, high] = own ? [seq.width / own.width, seq.height / own.height] : [1, 1];
    const size = (v: number): number => round(shown * stretch * v * 100);
    const place = (x: number, y: number): XmlNode[] => [leaf('horiz', round(x * wide, 5)), leaf('vert', round(y * high, 5))];
    // The two halves of a place are one value there, so both need all points.
    const at = (path: 'transform.x' | 'transform.y', fallback: number, when: number): number => within(keyframes[path] ?? [{ t: when, v: fallback, ease: 'linear' }], when, when)[0]!.v;
    const times = [...new Set(['transform.x', 'transform.y'].flatMap((path) => keyframes[path] ?? []).map(({ t: when }) => when))].sort((a, b) => a - b);
    const places = row('', (when) => place(at('transform.x', t.x, when), at('transform.y', t.y, when)), times.map((when) => ({ t: when, v: when, ease: 'linear' })));
    const moved = [t.x, t.y, t.rotation].some(Boolean) || own || moving('transform.x', 'transform.y', 'transform.scale', 'transform.rotation') || (!text && t.scale * stretch !== 1);
    const sides = (['left', 'right', 'top', 'bottom'] as const).map((side) => parameter(side, side, round(crop[side] * 100), row(`crop.${side}`, (v) => round(v * 100))));
    return [
      ...(moved && !still ? [effect('Basic Motion', 'basic', 'motion', 'motion', 'video',
        parameter('scale', 'Scale', text && !moving('transform.scale') ? 100 : size(t.scale), row('transform.scale', size)), parameter('rotation', 'Rotation', round(t.rotation, 2), row('transform.rotation', (v) => round(v, 2))),
        parameter('center', 'Center', place(t.x, t.y), places), parameter('centerOffset', 'Anchor Point', [leaf('horiz', 0), leaf('vert', 0)]))] : []),
      ...(Object.values(crop).some(Boolean) || moving('crop.left', 'crop.right', 'crop.top', 'crop.bottom') ? [effect('Crop', 'crop', 'motion', 'motion', 'video', sides, parameter('edgefeather', 'Edge Feather', 0))] : []),
      ...(clip.opacity !== 1 || moving('opacity') ? [effect('Opacity', 'opacity', 'motion', 'motion', 'video', parameter('opacity', 'opacity', round(clip.opacity * 100, 2), row('opacity', (v) => round(v * 100, 2))))] : []),
    ].map((made) => element('filter', {}, made));
  }

  private blend({ blend }: Clip): XmlNode {
    this.lose(blend !== 'normal' && !BLENDS[blend], 'some blend modes (those clips cover what is below them there)');
    return leaf('compositemode', BLENDS[blend] ?? 'normal');
  }

  private loudness(clip: Clip, row: (path: string, value: (v: number) => Content, keys?: Keyframe[]) => [number, Content][], [fadesIn, fadesOut]: readonly [boolean, boolean]): XmlNode[] {
    const { audio: { volume, pan, fadeIn, fadeOut }, duration, keyframes } = clip;
    const [first, last] = [fadesIn ? 0 : fadeIn, fadesOut ? 0 : fadeOut];
    let keys = keyframes['audio.volume'];
    if (first || last) {
      // Right beside another clip there is no room for a transition out of nothing, so the fade is drawn into the level.
      const levels = Array.from({ length: duration + 1 }, (_, t) => {
        const parts = [first && t < first ? t / first : 1, last && t > duration - last ? (duration - t) / last : 1].map((part) => Math.sin((part * Math.PI) / 2));
        return Math.max(SILENCE_DB, (keys ? within(keys, t, t)[0]!.v : volume) + 20 * Math.log10(Math.max(1e-6, parts[0]! * parts[1]!)));
      });
      keys = corners(levels, 0.5).map((t) => ({ t, v: levels[t]!, ease: 'linear' }));
    }
    const fine = keys?.length ? close(keys) : [];
    return [
      ...(volume || keys?.length ? [effect('Audio Levels', 'audiolevels', 'audiolevels', 'audiolevels', 'audio', parameter('level', 'Level', gain(keys?.[0]?.v ?? volume), row('audio.volume', gain, fine)))] : []),
      ...(pan || keyframes['audio.pan']?.length ? [effect('Audio Pan', 'audiopan', 'audiopan', 'audiopan', 'audio', parameter('pan', 'Pan', round(pan, 3), row('audio.pan', (v) => round(v, 3))))] : []),
    ].map((made) => element('filter', {}, made));
  }

  /** One speed is a number. Everything else is a graph: which frame of the file is seen at which frame of the clip. */
  private pace(clip: Clip, head: number, tail: number, fps: number): XmlNode | null {
    const { speed, reversed, ramp, duration } = clip;
    const steady = !ramp && speed > 0;
    if (steady && speed === 1 && !reversed) return null;
    const rate = exactFps(fps);
    const points = steady ? [] : moments(clip, -head, duration + tail, fps, this.plain.secondsOf(clip)).map(({ at, shows }): [number, number] => [at + head, speed || ramp ? Math.round(shows * rate) : Math.floor(shows * rate + 0.01)]);
    return element('filter', {}, effect('Time Remap', 'timeremap', 'motion', 'motion', 'video',
      parameter('variablespeed', 'variablespeed', steady ? 0 : 1), parameter('speed', 'speed', steady ? round(speed * 100) : 100), parameter('reverse', 'reverse', flag(steady && reversed)), parameter('frameblending', 'frameblending', 'FALSE'),
      !steady && parameter('graphdict', 'graphdict', points[0]![1], points)));
  }
}

export const toXmeml = (project: Project, seq: Sequence, pathOf: PathOf): Written => new XmemlWriter(project, pathOf).write(seq);
