/**
 * Writes FCPXML, the format of Final Cut Pro, which DaVinci Resolve opens as well.
 *
 * A project there is one row of clips and gaps without holes, on which everything else hangs: pictures in lanes above it, sounds in lanes below. Every
 * element has a clock of its own that shows `start` at its first picture, and what hangs on it says by that clock where it begins. Times are fractions of
 * seconds, positions percent of the height of the frame with y going up, and turns go against the clock.
 */
import { soundGroup } from '../sounds';
import { exactFps, fpsRational } from '../time';
import { clipEnd, sequenceDuration, sourceSpan } from '../timeline';
import { SILENCE_DB, type Asset, type Clip, type Keyframe, type Marker, type Project, type Sequence, type Track, type Transition } from '../types';
import { partsOf } from './foreign';
import { BLEND_NUMBERS } from './fromFcpxml';
import { blendsSound, moments, nameOf, Plain, within, wordsOf, type PathOf, type Written } from './plain';
import { element, printXml, type XmlNode } from './xml';

/** Seconds as a fraction. */
type Moment = readonly [over: number, under: number];

const common = (a: number, b: number): number => (b ? common(b, a % b) : a);
const simple = ([over, under]: Moment): Moment => {
  const by = common(Math.abs(over), under) || 1;
  return [over / by, under / by];
};
const plus = ([a, b]: Moment, [c, d]: Moment): Moment => simple(b === d ? [a + c, b] : [a * d + c * b, b * d]);
const say = (moment: Moment): string => {
  const [over, under] = simple(moment);
  return under === 1 ? `${over}s` : `${over}/${under}s`;
};
/** Where something begins and ends lies on whole pictures. */
const frames = (count: number, fps: number): Moment => {
  const [rate, by] = fpsRational(fps);
  return simple([count * by, rate]);
};
const SAMPLES = 48000;
const finely = (seconds: number): Moment => simple([Math.round(seconds * SAMPLES), SAMPLES]);
/** A moment of a film, on one of its pictures wherever it is meant to be one. */
const picture = (seconds: number, fps: number): Moment => {
  const near = Math.round(seconds * exactFps(fps));
  return Math.abs(near / exactFps(fps) - seconds) < 0.001 ? frames(near, fps) : finely(seconds);
};

const START: Moment = [0, 1];
const round = (value: number, digits = 4): number => Math.round(value * 10 ** digits) / 10 ** digits + 0;
const level = (db: number): string => `${db <= SILENCE_DB ? -96 : round(db, 2)}dB`;
const shade = (color: string | undefined): string => partsOf(color).map((part) => round(part)).join(' ');

const EFFECTS = {
  dissolve: ['Cross Dissolve', 'FxPlug:4731E73A-8DAC-4113-9A30-AE85B1761265'],
  crossfade: ['Audio Crossfade', 'FFAudioTransition'],
  title: ['Basic Title', '.../Titles.localized/Bumper:Opener.localized/Basic Title.localized/Basic Title.moti'],
  solid: ['Custom', '.../Generators.localized/Solids.localized/Custom.localized/Custom.motn'],
} as const;
const ROLES = { voice: 'dialogue', music: 'music', effects: 'effects' } as const;
/** The rates that the format has words for. */
const RATES: Readonly<Record<string, string>> = { 23.976: '23.98', 24: '24', 25: '25', 29.97: '29.97', 30: '30', 47.952: '47.95', 48: '48', 50: '50', 59.94: '59.94', 60: '60' };
const FACES = ['Thin', 'ExtraLight', 'Light', 'Regular', 'Medium', 'SemiBold', 'Bold', 'ExtraBold', 'Black'];

/** One place in the row that everything hangs on. */
interface Cell {
  start: number;
  end: number;
  clip: Clip | null;
  clock: Moment;
  hanging: XmlNode[];
  markers: XmlNode[];
}

type Place = Record<string, string | number | undefined>;

class FcpxmlWriter {
  private readonly plain: Plain;
  private readonly resources = new Map<string, XmlNode>();
  private readonly names = new Map<string, string>();
  private titles = 0;

  constructor(project: Project, private readonly pathOf: PathOf) {
    this.plain = new Plain(project);
  }

  write(seq: Sequence): Written {
    const project = element('project', { name: seq.name }, this.sequence(this.plain.whole(seq)));
    const root = element('fcpxml', { version: '1.9' }, element('resources', {}, [...this.resources.values()]), element('event', { name: seq.name }, project));
    return { text: printXml(root, 'fcpxml'), lost: [...this.plain.lost] };
  }

  private lose(when: unknown, what: string): void {
    if (when) this.plain.lost.add(what);
  }

  /** Files, formats, effects and nested timelines are written down once, and everything else calls them by an id. */
  private resource(key: string, make: (id: string) => XmlNode): string {
    const known = this.names.get(key);
    if (known) return known;
    const id = `r${this.names.size + 1}`;
    this.names.set(key, id);
    this.resources.set(key, make(id));
    return id;
  }

  private readonly format = (width: number, height: number, fps: number): string =>
    this.resource(`format ${width} ${height} ${fps}`, (id) => element('format', { id, ...(fps ? { frameDuration: say(frames(1, fps)) } : { name: 'FFVideoFormatRateUndefined' }), width, height }));
  private readonly effect = (kind: keyof typeof EFFECTS): string => this.resource(`effect ${kind}`, (id) => element('effect', { id, name: EFFECTS[kind][0], uid: EFFECTS[kind][1] }));

  private asset(asset: Asset): string {
    return this.resource(`asset ${asset.id}`, (id) => {
      const [still, seen] = [asset.kind === 'image', asset.kind !== 'audio'];
      return element('asset', {
        id, name: asset.name, start: say(this.within(asset, 0)), duration: still ? '0s' : say(finely(asset.duration)),
        ...(seen ? { hasVideo: 1, videoSources: 1, ...(asset.width ? { format: this.format(asset.width, asset.height, still ? 0 : asset.fps) } : {}) } : {}), ...(asset.hasAudio ? { hasAudio: 1, audioSources: 1, audioChannels: asset.channels ?? 2, audioRate: SAMPLES } : {}),
      }, element('media-rep', { kind: 'original-media', src: this.pathOf(asset) }));
    });
  }

  /** A second of a file on the clock of its camera. */
  private within(asset: Asset, seconds: number): Moment {
    const at = (asset.startsAt ?? 0) + seconds;
    return asset.kind === 'video' && asset.fps ? picture(at, asset.fps) : finely(at);
  }

  // -------------------------------------------------------------------------------------------------------------------
  // Timelines

  private sequence(seq: Sequence): XmlNode {
    const { fps } = seq;
    const length = Math.max(1, sequenceDuration(seq));
    this.lose(seq.inPoint !== null || seq.outPoint !== null, 'the in and out point of the timeline');
    const [main, ...above] = seq.tracks.filter(({ kind, clips }) => kind === 'video' && clips.length);
    const cells = this.row(main, length, fps);
    /** Hangs something on what lies in the row at a frame. */
    const hang = (at: number, make: (offset: Moment) => XmlNode, on: 'hanging' | 'markers' = 'hanging'): void => {
      const cell = cells.find(({ end }) => at < end) ?? cells.at(-1)!;
      cell[on].push(make(plus(cell.clock, frames(at - cell.start, fps))));
    };
    above.forEach((track, i) => {
      for (const run of runsOf(track)) hang(run[0]!.start, (offset) => this.run(seq, track, run, { lane: i + 1, offset: say(offset) }));
    });
    let lane = 0;
    for (const track of seq.tracks) {
      // The sound of a picture goes along with it, unless the picture is switched off and the sound is not.
      if (track.kind === 'video' && (!track.hidden || track.muted)) continue;
      const rows: Clip[][] = [];
      for (const clip of this.plain.sounds(track, fps, { apart: true }).clips) {
        const row = rows.find((r) => clipEnd(r.at(-1)!) <= clip.start);
        if (row) row.push(clip);
        else rows.push([clip]);
      }
      for (const row of rows) {
        lane--;
        for (const clip of row) hang(clip.start, (offset) => this.element(seq, track, clip, { lane, offset: say(offset) }));
      }
    }
    for (const marker of seq.markers) {
      if (marker.at < length) hang(marker.at, (start) => this.marker(marker, start, fps), 'markers');
      else this.lose(true, 'markers after the end of the timeline');
    }
    const spine = cells.flatMap((cell): XmlNode[] => {
      const place = { offset: say(frames(cell.start, fps)) };
      const { clip } = cell;
      if (!clip) return [element('gap', { name: 'Gap', ...place, start: say(cell.clock), duration: say(frames(cell.end - cell.start, fps)) }, cell.hanging, cell.markers)];
      const [into, out] = this.blends(main!, clip, 0, fps);
      return [into, this.element(seq, main!, clip, place, cell.hanging, cell.markers), out].filter((node) => node !== null);
    });
    return element('sequence', { format: this.format(seq.width, seq.height, fps), duration: say(frames(length, fps)), tcStart: '0s', tcFormat: 'NDF', audioLayout: 'stereo', audioRate: '48k' }, element('spine', {}, spine));
  }

  /** The lowest pictures with gaps wherever there are none. */
  private row(track: Track | undefined, length: number, fps: number): Cell[] {
    const cells: Cell[] = [];
    const add = (start: number, end: number, clip: Clip | null): void => {
      if (end > start) cells.push({ start, end, clip, clock: clip ? this.clock(track!, clip, fps) : START, hanging: [], markers: [] });
    };
    let at = 0;
    for (const clip of track?.clips ?? []) {
      add(at, clip.start, null);
      add(clip.start, (at = clipEnd(clip)), clip);
    }
    add(at, length, null);
    return cells;
  }

  /** Clips that blend into each other hang on the row together, as a row of their own. */
  private run(seq: Sequence, track: Track, run: readonly Clip[], place: Place): XmlNode {
    const [first] = run;
    const parts = run.flatMap((clip) => {
      const offset = clip.start - first!.start;
      const [into, out] = this.blends(track, clip, first!.start, seq.fps);
      return [into, this.element(seq, track, clip, { offset: say(frames(offset, seq.fps)) }), out].filter((node) => node !== null);
    });
    return parts.length > 1 ? element('spine', place, parts) : this.element(seq, track, first!, place);
  }

  /** What lies before and after a clip in its row. Both clips are seen below a transition, and it says itself where it begins. */
  private blends(track: Track, clip: Clip, origin: number, fps: number): [XmlNode | null, XmlNode | null] {
    const make = (look: Transition, start: number): XmlNode => {
      this.lose(look.type !== 'dissolve', 'the look of some transitions (they are dissolves there)');
      return element('transition', { name: nameOf(look), offset: say(frames(start - origin, fps)), duration: say(frames(look.duration, fps)) },
        element('filter-video', { ref: this.effect('dissolve'), name: EFFECTS.dissolve[0] }), blendsSound(look.type) && element('filter-audio', { ref: this.effect('crossfade'), name: EFFECTS.crossfade[0] }));
    };
    const at = track.clips.indexOf(clip);
    const [before, after] = [track.clips[at - 1], track.clips[at + 1]];
    const { transitionIn: into, transitionOut: out } = clip;
    const joins = !!before && clipEnd(before) === clip.start;
    return [into ? make(into, clip.start - (joins ? Math.floor(into.duration / 2) : 0)) : null, out && after?.start !== clipEnd(clip) ? make(out, clipEnd(clip) - out.duration) : null];
  }

  private marker({ at: _at, duration, name, kind }: Marker, start: Moment, fps: number): XmlNode {
    return element(kind === 'chapter' ? 'chapter-marker' : 'marker', { start: say(start), duration: say(frames(duration || 1, fps)), value: name, ...(kind === 'todo' ? { completed: 0 } : {}) });
  }

  // -------------------------------------------------------------------------------------------------------------------
  // Clips

  private readonly steady = ({ speed, reversed, ramp }: Clip): boolean => speed === 1 && !reversed && !ramp;

  /** What the clock of a clip shows at its first picture. With another speed it runs at that speed, from where the file begins. */
  private clock(track: Track, clip: Clip, fps: number): Moment {
    const [asset, inner] = [this.plain.asset(clip), this.plain.inner(clip)];
    if (!inner && (!asset || asset.kind === 'image')) return START;
    if (!this.steady(clip)) return plus(asset ? this.within(asset, 0) : START, frames(this.lead(track, clip, fps), fps));
    return asset ? this.within(asset, clip.sourceIn) : picture(clip.sourceIn, inner!.fps);
  }

  /** Frames between the first moment of a clip with another speed and the first of them that is shown. */
  private lead(track: Track, clip: Clip, fps: number): number {
    const { speed, ramp, reversed, sourceIn } = clip;
    if (ramp || !speed) return this.plain.reach(track, clip).head;
    const before = reversed ? this.plain.secondsOf(clip)! - sourceIn - sourceSpan(clip, fps) : sourceIn;
    return Math.max(0, Math.ceil((before / speed) * exactFps(fps) - 1e-6));
  }

  private timeMap(track: Track, clip: Clip, fps: number): XmlNode | null {
    if (this.steady(clip)) return null;
    const { speed, reversed, ramp, sourceIn, duration } = clip;
    const [asset, lead, whole] = [this.plain.asset(clip), this.lead(track, clip, fps), this.plain.secondsOf(clip) ?? 0];
    const origin = asset ? (asset.startsAt ?? 0) : 0;
    const rate = exactFps(fps);
    const base = asset ? this.within(asset, 0) : START;
    let points: [time: number, value: number][];
    if (ramp || !speed) points = moments(clip, -lead, duration + this.plain.reach(track, clip).tail, fps, whole).map(({ at, shows }) => [(at + lead) / rate, shows]);
    else {
      // The whole file at that speed, so that both ends of the clip can still be pulled out.
      const first = lead / rate - (reversed ? whole - sourceIn - sourceSpan(clip, fps) : sourceIn) / speed;
      points = [[first, reversed ? whole : 0], [first + whole / speed, reversed ? 0 : whole]];
    }
    return element('timeMap', { preservesPitch: clip.preservePitch ? 1 : 0 }, points.map(([time, value]) => element('timept', { time: say(plus(base, finely(time))), value: say(finely(origin + value)), interp: 'linear' })));
  }

  private element(seq: Sequence, track: Track, clip: Clip, place: Place, hanging: readonly XmlNode[] = [], markers: readonly XmlNode[] = []): XmlNode {
    const { fps } = seq;
    const [asset, inner] = [this.plain.asset(clip), this.plain.inner(clip)];
    const sound = clip.kind === 'audio';
    const off = !clip.enabled || (sound ? track.muted : track.hidden);
    const base = { name: clip.name, ...place, start: say(this.clock(track, clip, fps)), duration: say(frames(clip.duration, fps)), ...(off ? { enabled: 0 } : {}) };
    const looks = sound ? [] : this.looks(seq, track, clip);
    const on = [...hanging, ...markers];
    if (clip.text) return this.title(clip, base, looks, on);
    if (!inner && !asset) return element('video', { ref: this.effect('solid'), ...base }, element('param', { name: 'Color', value: shade(clip.fill).split(' ').slice(0, 3).join(' ') }), looks, on);
    if (asset?.kind === 'image') return element('video', { ref: this.asset(asset), ...base }, looks, on);
    const heard = this.plain.hasSound(clip) && !track.muted && !(track.kind === 'video' && track.hidden && !sound);
    const only = sound && (inner || asset?.kind === 'video') ? { srcEnable: 'audio' } : !sound && !heard && (inner || asset?.hasAudio) ? { srcEnable: 'video' } : {};
    const levels = heard || sound ? this.levels(seq, track, clip) : [];
    if (inner) return element('ref-clip', { ref: this.nested(inner), ...base, ...only }, this.timeMap(track, clip, fps), looks, levels, on);
    this.lose((heard || sound) && (asset!.channels ?? 0) > 2, 'the channels of recordings beyond the first two');
    const side = clip.audio.channels === 'left' ? 1 : clip.audio.channels === 'right' && asset!.channels !== 1 ? 2 : 0;
    const role = ROLES[soundGroup(track, asset)];
    const conform = !sound && asset!.fps && exactFps(asset!.fps) !== exactFps(fps) ? element('conform-rate', { scaleEnabled: 0, srcFrameRate: RATES[asset!.fps] }) : null;
    return element('asset-clip', { ref: this.asset(asset!), ...base, ...only, ...(asset!.hasAudio ? { audioRole: role } : {}), ...(asset!.kind === 'video' && asset!.width ? { format: this.format(asset!.width, asset!.height, asset!.fps) } : {}), tcFormat: 'NDF' },
      conform, this.timeMap(track, clip, fps), looks, levels, on, (heard || sound) && side > 0 && element('audio-channel-source', { srcCh: side, outCh: 'L, R', role: `${role}.${role}-1` }));
  }

  private nested(inner: Sequence): string {
    return this.resource(`media ${inner.id}`, (id) => element('media', { id, name: inner.name }, this.sequence(inner)));
  }

  private title(clip: Clip, base: Place, looks: readonly XmlNode[], on: readonly XmlNode[]): XmlNode {
    const { style } = clip.text!;
    const id = `ts${++this.titles}`;
    const still = !clip.keyframes['transform.scale'];
    const face = FACES[Math.min(8, Math.max(0, Math.round(style.weight / 100) - 1))]!;
    const look = {
      font: style.font, fontSize: round(style.size * (still ? clip.transform.scale : 1), 1), fontFace: style.italic ? (face === 'Regular' ? 'Italic' : `${face} Italic`) : face, fontColor: shade(style.fill), ...(style.weight >= 600 ? { bold: 1 } : {}), ...(style.italic ? { italic: 1 } : {}), alignment: style.align,
      ...(style.stroke.width ? { strokeColor: shade(style.stroke.color), strokeWidth: round(style.stroke.width, 1) } : {}),
    };
    return element('title', { ref: this.effect('title'), ...base }, element('text', {}, element('text-style', { ref: id }, wordsOf(clip.text!))), element('text-style-def', { id }, element('text-style', look)), looks, on);
  }

  private param(name: string, clock: Moment, keys: readonly { t: number; v: string }[], fps: number, ...fades: (XmlNode | null)[]): XmlNode | null {
    if (!keys.length && !fades.some(Boolean)) return null;
    return element('param', { name }, fades, keys.length > 0 && element('keyframeAnimation', {}, keys.map(({ t, v }) => element('keyframe', { time: say(plus(clock, frames(t, fps))), value: v, curve: 'linear' }))));
  }

  /** Crop, fit, place, size, turn and opacity, in the order that the format asks for. */
  private looks(seq: Sequence, track: Track, clip: Clip): XmlNode[] {
    const { transform: t, crop, keyframes, blend, opacity, fit } = clip;
    const clock = this.clock(track, clip, seq.fps);
    const natural = this.plain.inner(clip) ?? this.plain.asset(clip);
    const row = (path: string): Keyframe[] => (keyframes[path]?.length ? within(keyframes[path], Math.min(0, keyframes[path][0]!.t), Math.max(clip.duration, keyframes[path].at(-1)!.t)) : []);
    /** Rows that are one value there, so both need all the points. */
    const together = (paths: readonly string[], usual: readonly number[], turn: (...values: number[]) => string): { t: number; v: string }[] => {
      const rows = paths.map(row);
      const times = [...new Set(rows.flat().map((key) => key.t))].sort((a, b) => a - b);
      return times.map((at) => ({ t: at, v: turn(...rows.map((keys, i) => (keys.length ? within(keys, at, at)[0]!.v : usual[i]!))) }));
    };
    const aspect = seq.width / seq.height;
    const place = (x: number, y: number): string => `${round(x * aspect * 100)} ${round(-y * 100)}`;
    const size = (scale: number, x: number, y: number): string => `${round(scale * x * (t.flipX ? -1 : 1))} ${round(scale * y * (t.flipY ? -1 : 1))}`;
    const letters = !!clip.text && !keyframes['transform.scale'];
    const moves = [
      this.param('position', clock, together(['transform.x', 'transform.y'], [t.x, t.y], place), seq.fps),
      this.param('rotation', clock, together(['transform.rotation'], [t.rotation], (v) => String(round(-v, 2))), seq.fps),
      this.param('scale', clock, together(['transform.scale', 'transform.scaleX', 'transform.scaleY'], [t.scale, t.scaleX, t.scaleY], size), seq.fps),
    ];
    const at = { position: place(t.x, t.y), scale: size(letters ? 1 : t.scale, t.scaleX, t.scaleY), rotation: String(round(-t.rotation, 2)) };
    const placed = at.position !== '0 0' || at.scale !== '1 1' || at.rotation !== '0' || moves.some(Boolean);
    const sides = natural?.width ? (natural.width / natural.height) * 100 : 100;
    const cropped = Object.values(crop).some(Boolean);
    this.lose(['left', 'top', 'right', 'bottom'].some((side) => keyframes[`crop.${side}`]?.length), 'crops that move (they stand still there)');
    const mode = Number(Object.entries(BLEND_NUMBERS).find(([, name]) => name.toLowerCase().replace(' ', '-') === blend)?.[0] ?? 0);
    this.lose(blend !== 'normal' && !mode, 'some blend modes (those clips cover what is below them there)');
    const fade = this.param('amount', clock, together(['opacity'], [opacity], (v) => String(round(v))), seq.fps);
    return [
      ...(cropped ? [element('adjust-crop', { mode: 'trim' }, element('trim-rect', { left: round(crop.left * sides), top: round(crop.top * 100), right: round(crop.right * sides), bottom: round(crop.bottom * 100) }))] : []),
      ...(natural ? [element('adjust-conform', { type: fit === 'contain' ? 'fit' : fit === 'none' ? 'none' : 'fill' })] : []),
      ...(placed ? [element('adjust-transform', at, moves)] : []),
      ...(opacity !== 1 || fade || mode ? [element('adjust-blend', { amount: round(opacity), ...(mode ? { mode } : {}) }, fade)] : []),
    ];
  }

  private levels({ fps }: Sequence, track: Track, clip: Clip): XmlNode[] {
    const { audio: { volume, pan, fadeIn, fadeOut }, keyframes } = clip;
    const clock = this.clock(track, clip, fps);
    const row = (path: string, turn: (v: number) => string): { t: number; v: string }[] => (keyframes[path] ?? []).map(({ t, v }) => ({ t, v: turn(v) }));
    const fade = (name: string, length: number, type: string): XmlNode | null => (length ? element(name, { type, duration: say(frames(length, fps)) }) : null);
    const amount = this.param('amount', clock, row('audio.volume', level), fps, fade('fadeIn', fadeIn, 'easeIn'), fade('fadeOut', fadeOut, 'easeOut'));
    const side = this.param('amount', clock, row('audio.pan', (v) => String(round(v * 100, 1))), fps);
    return [...(volume || amount ? [element('adjust-volume', { amount: level(volume) }, amount)] : []), ...(pan || side ? [element('adjust-panner', { mode: 1, amount: round(pan * 100, 1) }, side)] : [])];
  }
}

/** Clips that go over into each other, together. */
function runsOf(track: Track): Clip[][] {
  const runs: Clip[][] = [];
  for (const clip of track.clips) {
    const last = runs.at(-1)?.at(-1);
    if (last && clip.transitionIn && clipEnd(last) === clip.start) runs.at(-1)!.push(clip);
    else runs.push([clip]);
  }
  return runs;
}

export const toFcpxml = (project: Project, seq: Sequence, pathOf: PathOf): Written => new FcpxmlWriter(project, pathOf).write(seq);
