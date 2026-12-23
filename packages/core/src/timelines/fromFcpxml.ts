/**
 * Reads FCPXML, the format of Final Cut Pro, which DaVinci Resolve writes as well.
 *
 * Its times are fractions of seconds. Every element has a clock of its own that shows `start` at its first picture, and `offset` is a moment on the clock
 * of the element around it. What has a `lane` lies above or below the element it is anchored to and is not cut off where that one ends. Positions are
 * percent of the height of the frame, y goes up and turns go against the clock.
 */
import { CommandError } from '../commands/define';
import { exactFps } from '../time';
import { clipEnd, trimHead, trimTail } from '../timeline';
import type { Clip, Ease, Keyframe, Sequence, TrackRole } from '../types';
import { colorOf, fileNameOf, fpsNear, framesIn, heldLevel, kindOf, linkUp, pathFrom, Reading, setBlend, tidyName, transitionAround, type ForeignMedia, type ForeignTimelines } from './foreign';
import { retime, type Moment } from './retime';
import { childOf, childrenOf, type XmlNode } from './xml';

/** "1001/30000s" or "5s". */
export function secondsOf(text: string | undefined): number | undefined {
  const [, over, under = '1'] = /^\s*(-?\d+(?:\.\d+)?)(?:\/(\d+))?s?\s*$/.exec(text ?? '') ?? [];
  const value = over === undefined ? NaN : Number(over) / Number(under);
  return Number.isFinite(value) ? value : undefined;
}

const numbersIn = (text: string | undefined): number[] => (text ?? '').trim().split(/\s+/).map(Number).filter(Number.isFinite);
const levelIn = (text: string | undefined): number => Number(/-?\d+(\.\d+)?/.exec(text ?? '')?.[0] ?? (/inf/i.test(text ?? '') ? -60 : 0));

/** Something whose settings count for a clip. */
interface Holder {
  node: XmlNode;
  /** Second of the timeline at which its clock shows `clock`. */
  at: number;
  clock: number;
}

interface Spot {
  at: number;
  clock: number;
  /** The part of the timeline that can be seen, in seconds. */
  from: number;
  to: number;
  lane: number;
  /** What it lies in, the nearest first. Their settings count for everything in them. */
  holders: Holder[];
  sound?: 'off' | 'only';
}

interface Laid {
  clip: Clip;
  lane: number;
  role?: string;
}

/** Elements walked through. Recordings in recordings in recordings add up to more than any file could write down one by one. */
const MOST_STEPS = 1_000_000;

const ROLES: Record<string, TrackRole> = { dialogue: 'voice', music: 'music', effects: 'sfx' };

/** Blend modes have numbers, and their name behind it in brackets may be left out: "4 (Multiply)". */
export const BLEND_NUMBERS: Record<number, string> = {
  0: 'Normal', 2: 'Subtract', 3: 'Darken', 4: 'Multiply', 5: 'Color Burn', 6: 'Linear Burn', 8: 'Add', 9: 'Lighten', 10: 'Screen', 11: 'Color Dodge', 12: 'Linear Dodge', 14: 'Overlay', 15: 'Soft Light', 16: 'Hard Light',
  17: 'Vivid Light', 18: 'Linear Light', 19: 'Pin Light', 20: 'Hard Mix', 22: 'Difference', 23: 'Exclusion', 25: 'Stencil Alpha', 26: 'Stencil Luma', 27: 'Silhouette Alpha', 28: 'Silhouette Luma', 29: 'Behind', 31: 'Alpha Add', 32: 'Premultiplied Mix',
};
const blendIn = (mode: string | undefined): string | undefined => BLEND_NUMBERS[Number(/^\s*(\d+)/.exec(mode ?? '')?.[1])] ?? mode;

/** The part of a picture that fills the frame, as the size and place the whole picture has then. */
function framed([left = 0, top = 0, right = 0, bottom = 0]: number[], aspect: number): { scale: number; x: number; y: number } {
  const [l, r, t, b] = [left / 100 / aspect, right / 100 / aspect, top / 100, bottom / 100];
  const scale = 1 / Math.max(0.01, 1 - l - r, 1 - t - b);
  return { scale, x: (-(l - r) / 2) * scale, y: (-(t - b) / 2) * scale };
}

class FcpxmlReader {
  private readonly reading = new Reading('fcpxml');
  private readonly resources = new Map<string, XmlNode>();
  private readonly made = new Map<XmlNode, Sequence>();
  private readonly pairs: [Clip, Clip][] = [];
  /** The timeline that is being read. */
  private seq!: Sequence;
  private laid: Laid[] = [];
  private steps = 0;

  constructor(private readonly root: XmlNode) {
    for (const node of childOf(root, 'resources')?.children ?? []) if (node.attrs.id && !this.resources.has(node.attrs.id)) this.resources.set(node.attrs.id, node);
  }

  read(): ForeignTimelines {
    const visit = (node: XmlNode): void => {
      if (node.name === 'project') this.sequence(childOf(node, 'sequence'), node.attrs.name);
      else if (['fcpxml', 'library', 'event'].includes(node.name)) node.children.forEach(visit);
    };
    visit(this.root);
    linkUp(this.reading, this.pairs);
    return this.reading.done();
  }

  // -------------------------------------------------------------------------------------------------------------------
  // Timelines

  private formatOf(id: string | undefined): { width?: number; height?: number; fps?: number } {
    const { attrs } = this.resources.get(id ?? '') ?? {};
    if (!attrs) return {};
    const named = /(?:(\d{3,4})x)?(\d{3,4})[pi]/.exec(attrs.name ?? '');
    const height = Number(attrs.height ?? named?.[2]);
    const width = Number(attrs.width ?? named?.[1] ?? (height * 16) / 9);
    const frame = secondsOf(attrs.frameDuration);
    const fps = frame ? fpsNear(1 / frame) : undefined;
    return { ...(width >= 16 && height >= 16 && width <= 32768 && height <= 32768 ? { width: Math.round(width), height: Math.round(height) } : {}), ...(fps ? { fps } : {}) };
  }

  private sequence(node: XmlNode | undefined, name = ''): Sequence | null {
    if (!node) return null;
    const known = this.made.get(node);
    if (known) return known;
    const { width = 1920, height = 1080, fps } = this.formatOf(node.attrs.format);
    if (!fps) this.reading.lose('The frame rate of the timeline, which the file does not name', '30 pictures a second');
    const seq = this.reading.sequence({ id: this.reading.id('seq'), name, width: Math.min(8192, width), height: Math.min(8192, height), fps: fps ?? 30 });
    this.made.set(node, seq);
    const outer = [this.seq, this.laid] as const;
    [this.seq, this.laid] = [seq, []];
    const start = secondsOf(node.attrs.tcStart) ?? 0;
    if (start && start !== 3600) this.reading.lose('A timecode that does not begin at zero', 'begins at zero');
    for (const spine of childrenOf(node, 'spine')) this.storyline(spine, { at: 0, clock: start, from: 0, to: Infinity, lane: 0, holders: [] });
    this.build();
    [this.seq, this.laid] = outer;
    return seq;
  }

  /** Lanes become tracks. Sounds lie on tracks by what they are, as Final Cut Pro sorts them by their roles. */
  private build(): void {
    const { seq, laid, reading } = this;
    /** As few tracks as the clips fit on without lying over each other. */
    const rowsOf = (mine: Laid[]): Clip[][] => {
      const rows: Clip[][] = [];
      for (const { clip } of mine.toSorted((a, b) => a.clip.start - b.clip.start)) {
        const row = rows.find((r) => clipEnd(r.at(-1)!) <= clip.start);
        if (row) row.push(clip);
        else rows.push([clip]);
      }
      return rows;
    };
    const pictures = laid.filter(({ clip }) => clip.kind !== 'audio');
    for (const lane of [...new Set(pictures.map((l) => l.lane))].sort((a, b) => a - b)) {
      for (const row of rowsOf(pictures.filter((l) => l.lane === lane))) reading.lay(seq, reading.track('video'), row);
    }
    const sounds = laid.filter(({ clip }) => clip.kind === 'audio').map((l) => ({ ...l, role: l.role?.split('.')[0] || 'dialogue' }));
    const order = ['dialogue', '', 'music', 'effects'];
    const place = (role: string): number => order.indexOf(order.includes(role.toLowerCase()) ? role.toLowerCase() : '');
    for (const role of [...new Set(sounds.map((l) => l.role))].sort((a, b) => place(a) - place(b))) {
      const known = ROLES[role.toLowerCase()];
      for (const row of rowsOf(sounds.filter((l) => l.role === role))) reading.lay(seq, reading.track('audio', known ? { role: known } : { name: tidyName(role) }), row);
    }
  }

  // -------------------------------------------------------------------------------------------------------------------
  // What lies where

  private lengthOf(node: XmlNode): number {
    if (node.name === 'audition') return node.children[0] ? this.lengthOf(node.children[0]) : 0;
    const resource = this.resources.get(node.attrs.ref ?? '');
    return secondsOf(node.attrs.duration) ?? secondsOf(resource?.attrs.duration) ?? secondsOf(childOf(resource, 'sequence')?.attrs.duration) ?? 0;
  }

  /** One after the other, with the transitions between them. */
  private storyline(spine: XmlNode, spot: Spot): Clip[] {
    const out: Clip[] = [];
    let next = spot.clock;
    let before: Clip | undefined;
    let waiting: XmlNode | undefined;
    const frame = (moment: number): number => framesIn(spot.at + moment - spot.clock, this.seq);
    const blend = (after: Clip | undefined): void => {
      const node = waiting;
      waiting = undefined;
      if (!node) return;
      const from = secondsOf(node.attrs.offset) ?? next;
      const [start, end] = [frame(from), frame(from + (secondsOf(node.attrs.duration) ?? 0))];
      const name = node.attrs.name ?? childOf(node, 'filter-video')?.attrs.name;
      const { fps } = this.seq;
      if (end <= start) return;
      // Without places of their own both clips go on under it, and meet in the middle.
      const cut = start + Math.floor((end - start) / 2);
      if (before && after && after.start < clipEnd(before) && cut > before.start && cut < clipEnd(after)) {
        trimTail(before, cut - clipEnd(before), fps);
        trimHead(after, cut - after.start, fps);
      }
      const joined = before && after && clipEnd(before) === after.start;
      if (joined) after.transitionIn = transitionAround(this.reading, name, after.start, start, end, after, fps);
      else if (after) after.transitionIn = transitionAround(this.reading, name, after.start, after.start, after.start + end - start, after, fps);
      else if (before) before.transitionOut = transitionAround(this.reading, name, clipEnd(before), clipEnd(before) - (end - start), clipEnd(before), before, fps);
      else this.reading.lose(`Transition "${tidyName(name)}" that touches no clip`, 'left out', { name: tidyName(name), start }, fps);
    };
    for (const node of spine.children) {
      if (node.name === 'transition') {
        blend(undefined);
        waiting = node;
        if (node.attrs.offset === undefined && next > spot.clock) next -= secondsOf(node.attrs.duration) ?? 0;
        continue;
      }
      const offset = secondsOf(node.attrs.offset) ?? next;
      const clips = this.place(node, offset, spot);
      blend(clips[0]);
      before = clips.at(-1);
      out.push(...clips);
      next = offset + this.lengthOf(node);
    }
    blend(undefined);
    return out;
  }

  /** Puts an element and all that is anchored to it on the timeline. Returns the clips of the element itself. */
  private place(node: XmlNode, offset: number, around: Spot): Clip[] {
    if (++this.steps > MOST_STEPS) throw new CommandError('This file unfolds into more clips than any timeline has, so it was not read.', 'Export it again from the program it comes from.');
    if (node.name === 'audition') {
      const [shown, ...others] = node.children;
      if (others.length) this.reading.lose('The other takes of an audition', 'only the one that is seen came along', { name: tidyName(shown?.attrs.name), start: framesIn(around.at + offset - around.clock, this.seq) }, this.seq.fps);
      return shown ? this.place({ ...shown, attrs: { ...node.attrs, ...shown.attrs } }, offset, around) : [];
    }
    const at = around.at + offset - around.clock;
    const lane = around.lane + (Number(node.attrs.lane) || 0);
    if (node.name === 'spine') {
      this.storyline(node, { ...around, at, clock: 0, lane });
      return [];
    }
    const resource = this.resources.get(node.attrs.ref ?? '');
    const clock = secondsOf(node.attrs.start) ?? secondsOf(resource?.name === 'asset' ? resource.attrs.start : undefined) ?? 0;
    const length = this.lengthOf(node);
    const spot: Spot = { ...around, at, clock, from: Math.max(around.from, at), to: Math.min(around.to, at + length), lane, holders: [{ node, at, clock }, ...around.holders] };
    const seen = framesIn(spot.to, this.seq) - framesIn(spot.from, this.seq) >= 1;
    const own = seen ? this.own(node, resource, spot) : [];
    for (const child of node.children) {
      if (!Number(child.attrs.lane)) continue;
      const moment = secondsOf(child.attrs.offset) ?? clock;
      if (node.name === 'sync-clip' && this.isRecorded(child)) {
        const [sound] = this.place(child, moment, spot);
        if (own[0] && sound) this.pairs.push([own[0], sound]);
      // What is anchored reaches out over its clip, and is only cut off by what both lie in.
      } else this.place(child, moment, { ...around, at, clock, lane });
    }
    for (const marker of childrenOf(node, 'marker', 'chapter-marker')) {
      const moment = at + (secondsOf(marker.attrs.start) ?? clock) - clock;
      if (moment < spot.from - 1e-6 || moment >= spot.to) continue;
      const words = [marker.attrs.value, marker.attrs.note].filter((text, i, all) => text && all.indexOf(text) === i).join(': ');
      const kind = marker.name === 'chapter-marker' ? 'chapter' : marker.attrs.completed === undefined ? 'note' : 'todo';
      this.reading.marker(this.seq, framesIn(moment, this.seq), framesIn(secondsOf(marker.attrs.duration) ?? 0, this.seq) > 1 ? framesIn(secondsOf(marker.attrs.duration) ?? 0, this.seq) : 0, words, undefined, kind);
    }
    return own;
  }

  /** Whether something beside the picture of a synchronized clip is what the recorder heard, and not music that somebody connected to it. */
  private isRecorded({ name, attrs }: XmlNode): boolean {
    const only = name === 'audio' || attrs.srcEnable === 'audio' || (name === 'asset-clip' && this.resources.get(attrs.ref ?? '')?.attrs.hasVideo !== '1');
    return only && /^(dialogue|$)/i.test(attrs.audioRole ?? attrs.role ?? '');
  }

  private own(node: XmlNode, resource: XmlNode | undefined, spot: Spot): Clip[] {
    switch (node.name) {
      case 'asset-clip':
      case 'video':
      case 'audio':
        return resource?.name === 'effect' ? this.generator(node, resource, spot) : this.footage(node, resource, spot);
      case 'title':
        return this.title(node, resource, spot);
      case 'ref-clip':
        return this.nested(node, resource, spot);
      case 'clip':
      case 'sync-clip':
        return this.group(node, spot);
      case 'mc-clip':
        return this.cameras(node, resource, spot);
      case 'caption':
        this.reading.lose('A subtitle', 'left out. Export the subtitles as an SRT file and add that under Captions', { name: tidyName(node.attrs.name), start: framesIn(spot.from, this.seq) }, this.seq.fps);
        return [];
      default:
        // Gaps only hold what is anchored to them. Notes and settings have no place in time.
        if (node.name !== 'gap' && node.attrs.offset !== undefined) this.reading.lose(`"${tidyName(node.name)}"`, 'left out', { name: tidyName(node.attrs.name), start: framesIn(spot.from, this.seq) }, this.seq.fps);
        return [];
    }
  }

  /** Several things in one clip. Those that belong together are linked. */
  private group(node: XmlNode, spot: Spot): Clip[] {
    const before = this.laid.length;
    const quiet = childrenOf(node, 'sync-source').some((s) => s.attrs.sourceID === 'storyline' && s.children.length > 0 && s.children.every((r) => r.attrs.active === '0' || r.attrs.enabled === '0'));
    const content: Spot = { ...spot, ...(quiet ? { sound: 'off' } : {}) };
    const clips = node.children.filter((c) => !Number(c.attrs.lane) && !c.name.startsWith('adjust-')).flatMap((child) =>
      child.name === 'spine' ? this.storyline(child, content) : this.place(child, secondsOf(child.attrs.offset) ?? spot.clock, content));
    const all = this.laid.slice(before).map(({ clip }) => clip);
    if (!all.length) this.reading.lose('A clip in which nothing could be found', 'left out', { name: tidyName(node.attrs.name), start: framesIn(spot.from, this.seq) }, this.seq.fps);
    const [picture] = all.filter((c) => c.kind === 'video');
    const sounds = all.filter((c) => c.kind === 'audio');
    const [sound] = sounds;
    if (picture && sound && sounds.length === 1 && sound.assetId === picture.assetId && sound.start === picture.start && sound.duration === picture.duration && Math.abs(sound.sourceIn - picture.sourceIn) < 0.02) {
      Object.assign(picture, { audio: sound.audio, keyframes: { ...picture.keyframes, ...sound.keyframes } });
      this.laid = this.laid.filter(({ clip }) => clip !== sound);
      return clips.filter((c) => c !== sound);
    }
    const [first] = all;
    for (const other of all.slice(1)) this.pairs.push([first!, other]);
    return clips;
  }

  /** A recording with several cameras: the one that is seen and the one that is heard. */
  private cameras(node: XmlNode, resource: XmlNode | undefined, spot: Spot): Clip[] {
    const multicam = childOf(resource, 'multicam');
    const angles = childrenOf(multicam, 'mc-angle');
    const chosen = childrenOf(node, 'mc-source').map((s) => ({ angle: angles.find((a) => a.attrs.angleID === s.attrs.angleID), use: s.attrs.srcEnable ?? 'all' }));
    const seen = chosen.find((c) => c.use === 'video' || c.use === 'all')?.angle ?? (chosen.length ? undefined : angles[0]);
    const heard = chosen.length ? chosen.filter((c) => c.use === 'audio' || c.use === 'all').map((c) => c.angle) : [angles[0]];
    const start = secondsOf(multicam?.attrs.tcStart) ?? 0;
    if (!multicam) this.reading.lose('A recording with several cameras that is not in the file', 'left out', { name: tidyName(node.attrs.name), start: framesIn(spot.at, this.seq) }, this.seq.fps);
    if (angles.length > 1) this.reading.lose('The other cameras of a recording', 'only the one that is seen came along', { name: tidyName(node.attrs.name), start: framesIn(spot.at, this.seq) }, this.seq.fps);
    if (childrenOf(node, 'mc-source').some((s) => s.children.some((c) => /^(filter|adjust)-/.test(c.name)))) this.reading.lose('What was set for a single camera', 'left out', { name: tidyName(node.attrs.name), start: framesIn(spot.at, this.seq) }, this.seq.fps);
    const out: Clip[] = [];
    const add = (angle: XmlNode | undefined, sound?: Spot['sound']): void => {
      let next = start;
      for (const child of angle?.children ?? []) {
        const offset = secondsOf(child.attrs.offset) ?? next;
        next = offset + this.lengthOf(child);
        // The clock of the clip and that of the cameras are the same.
        const clips = this.place(child, offset, { ...spot, at: spot.at + start - spot.clock, clock: start, ...(sound ? { sound } : {}) });
        if (sound !== 'only') out.push(...clips);
      }
    };
    const both = !!seen && heard.includes(seen);
    add(seen, both ? undefined : 'off');
    for (const angle of heard) if (angle !== seen) add(angle, 'only');
    return out;
  }

  private nested(node: XmlNode, resource: XmlNode | undefined, spot: Spot): Clip[] {
    const content = childOf(resource, 'sequence');
    const inner = this.sequence(content, resource?.attrs.name ?? node.attrs.name);
    if (!content || !inner) {
      this.reading.lose('A nested timeline that is not in the file', 'left out', { name: tidyName(node.attrs.name), start: framesIn(spot.at, this.seq) }, this.seq.fps);
      return [];
    }
    this.reading.inside.add(inner.id);
    const clips = this.emit('sequence', node, spot, { sequenceId: inner.id }, secondsOf(content.attrs.tcStart) ?? 0);
    const { srcEnable } = node.attrs;
    if (srcEnable === 'video' || spot.sound === 'off') for (const clip of clips) clip.audio.muted = true;
    else if (srcEnable === 'audio' || spot.sound === 'only') {
      // Here its sound cannot lie on a track without it.
      for (const clip of clips) Object.assign(clip, { opacity: 0, keyframes: Object.fromEntries(Object.entries(clip.keyframes).filter(([path]) => path !== 'opacity')) });
      if (clips[0]) this.reading.lose('A nested timeline of which only the sound is used', 'its picture is there and see-through', clips[0], this.seq.fps);
    }
    return clips;
  }

  private footage(node: XmlNode, asset: XmlNode | undefined, spot: Spot): Clip[] {
    const media = this.media(asset, node);
    const begins = secondsOf(asset?.attrs.start) ?? 0;
    const { srcEnable, audioStart, audioDuration } = node.attrs;
    const only = node.name === 'audio' || srcEnable === 'audio' || spot.sound === 'only' || media.kind === 'audio';
    if (only) return spot.sound === 'off' ? [] : this.emit('audio', node, spot, { assetId: media.key }, begins);
    const picture = this.emit(media.kind === 'image' ? 'image' : 'video', node, spot, { assetId: media.key }, begins);
    const silent = node.name === 'video' || srcEnable === 'video' || spot.sound === 'off';
    const [heardFrom, heardFor] = [secondsOf(audioStart), secondsOf(audioDuration)];
    const split = !silent && media.hasAudio && (heardFrom !== undefined || heardFor !== undefined);
    if (silent || split) for (const clip of picture) clip.audio.muted = true;
    if (split) {
      // The sound begins earlier or ends later than the picture.
      const from = spot.at + (heardFrom ?? spot.clock) - spot.clock;
      const sound = this.emit('audio', node, { ...spot, from: Math.max(0, from), to: from + (heardFor ?? this.lengthOf(node)) }, { assetId: media.key }, begins);
      if (picture[0] && sound[0]) this.pairs.push([picture[0], sound[0]]);
    }
    return picture;
  }

  private media(asset: XmlNode | undefined, node: XmlNode): ForeignMedia {
    const key = asset?.attrs.id ?? `name:${node.attrs.name ?? node.attrs.ref ?? ''}`;
    const known = this.reading.media.get(key);
    if (known) return known;
    const { attrs = {} } = asset ?? {};
    const address = childrenOf(asset, 'media-rep').find((r) => r.attrs.kind !== 'proxy-media')?.attrs.src ?? attrs.src;
    const place = address ? pathFrom(address) : undefined;
    const name = tidyName((place && fileNameOf(place)) || attrs.name || node.attrs.name, 'Clip');
    // What a file does not have is left out. Only where neither is said, the element has to tell.
    const says = attrs.hasVideo !== undefined || attrs.hasAudio !== undefined;
    const seen = says ? attrs.hasVideo === '1' : node.name !== 'audio';
    const duration = secondsOf(attrs.duration);
    const kind = kindOf(name, seen);
    const startsAt = secondsOf(attrs.start);
    const media: ForeignMedia = {
      key, name, ...(place && place !== name ? { path: place } : {}), kind: seen && duration === 0 ? 'image' : kind, hasVideo: seen, hasAudio: says ? attrs.hasAudio === '1' : kind !== 'image',
      ...(duration ? { duration } : {}), ...(seen ? this.formatOf(attrs.format) : {}), ...(startsAt !== undefined && kind !== 'image' ? { startsAt } : {}),
    };
    this.reading.media.set(key, media);
    return media;
  }

  // -------------------------------------------------------------------------------------------------------------------
  // Clips

  /** The clip that an element is on the timeline, with everything that is set for it. `begins` is what the clock of its content shows at the beginning. */
  private emit(kind: Clip['kind'], node: XmlNode, spot: Spot, fields: Partial<Clip>, begins: number, make?: (at: Pick<Clip, 'name' | 'start' | 'duration' | 'enabled'>) => Clip): Clip[] {
    const { seq, reading } = this;
    const start = framesIn(spot.from, seq);
    const base = { name: node.attrs.name ?? '', start, duration: framesIn(Math.min(spot.to, 1e9), seq) - start, enabled: spot.holders.every((h) => h.node.attrs.enabled !== '0') };
    if (!(base.duration >= 1)) return [];
    const into = spot.from - spot.at;
    const clip = make?.(base) ?? reading.clip(kind, { ...fields, ...base, ...(kind === 'image' ? {} : { sourceIn: Math.max(0, spot.clock - begins + into) }) });
    for (const holder of spot.holders) this.adjust(clip, holder, spot.from);
    if (spot.holders.filter(({ node: { children } }) => children.some((c) => c.name === 'adjust-transform')).length > 1) reading.lose('Place and size of a clip that lies in another clip', 'put together, look at it', clip, seq.fps);
    const map = childOf(node, 'timeMap');
    if (map?.attrs.preservesPitch === '0') clip.preservePitch = false;
    const written = childrenOf(map, 'timept').flatMap((p): Moment[] => {
      const [time, value] = [secondsOf(p.attrs.time), secondsOf(p.attrs.value)];
      return time === undefined || value === undefined ? [] : [[time, value]];
    });
    // The points are on the clock of the clip and of its footage, or on one that begins at zero.
    const within = written.some(([time]) => time <= spot.clock + 0.05) && written.some(([time]) => time >= spot.clock - 0.05);
    const [first, zero] = [within ? spot.clock : spot.clock - begins, written.some(([, value]) => value < begins - 0.05) ? 0 : begins];
    const moments = written.map(([time, value]): Moment => [time - first - into, value - zero]);
    const conform = childOf(node, 'conform-rate');
    const own = Number(conform?.attrs.srcFrameRate);
    if (conform?.attrs.scaleEnabled !== '0' && own && Math.abs(own / exactFps(seq.fps) - 1) > 0.01) reading.lose(`Footage with ${own} pictures a second, fitted to the rate of the timeline`, 'plays at its own speed', clip, seq.fps);
    const clips = kind === 'image' || moments.length < 2 ? [clip] : retime(reading, clip, moments, seq.fps);
    const role = kind === 'audio' ? (node.attrs.audioRole ?? node.attrs.role) : undefined;
    this.laid.push(...clips.map((c) => ({ clip: c, lane: spot.lane, ...(role ? { role } : {}) })));
    return clips;
  }

  private title(node: XmlNode, effect: XmlNode | undefined, spot: Spot): Clip[] {
    const styles = new Map(childrenOf(node, 'text-style-def').map((d) => [d.attrs.id ?? '', childOf(d, 'text-style')?.attrs ?? {}]));
    const runs = childrenOf(node, 'text').flatMap((text, i) => [...(i ? [{ words: '\n', look: undefined }] : []), ...(text.children.length ? childrenOf(text, 'text-style') : [text]).map((r) => ({ words: r.text, look: { ...styles.get(r.attrs.ref ?? ''), ...r.attrs } as Record<string, string> }))]);
    const words = runs.map((r) => r.words).join('');
    const { seq, reading } = this;
    const lose = (what: string, now: string): void => reading.lose(what, now, { name: tidyName(node.attrs.name), start: framesIn(spot.from, seq) }, seq.fps);
    if (!words.trim()) {
      lose('A title without words', 'left out');
      return [];
    }
    const looks = runs.flatMap(({ look }) => (look ? [look] : []));
    const look = looks[0] ?? {};
    const told = (l: Record<string, string>): string => ['font', 'fontSize', 'fontColor', 'bold', 'italic', 'fontFace'].map((key) => l[key]).join('|');
    if (looks.some((l) => told(l) !== told(look))) lose('Several styles in one title', 'the first of them for all words');
    if (effect?.attrs.name && !/^(basic )?(title|text\+?)$/i.test(effect.attrs.name)) lose(`The design of the title "${tidyName(effect.attrs.name)}"`, 'its words in a plain style');
    const color = (text: string | undefined): string | undefined => {
      const [r, g, b, a] = numbersIn(text);
      return b === undefined ? undefined : colorOf(r!, g!, b, a);
    };
    const size = Number(look.fontSize);
    const width = Number(look.strokeWidth);
    const weight = /black|heavy/i.test(look.fontFace ?? '') ? 900 : look.bold === '1' || /bold/i.test(look.fontFace ?? '') ? 700 : /medium/i.test(look.fontFace ?? '') ? 500 : 400;
    const align = (['left', 'right'] as const).find((side) => side === look.alignment) ?? 'center';
    const fill = color(look.fontColor);
    const [x, y] = numbersIn(childrenOf(node, 'param').find((p) => p.attrs.name === 'Position')?.attrs.value);
    return this.emit('text', node, spot, {}, 0, (base) => {
      const clip = reading.title(words, {
        ...(look.font ? { font: tidyName(look.font) } : {}), ...(size > 0 ? { size: Math.min(1000, Math.max(4, size)) } : {}), ...(fill ? { fill } : {}), weight, align, italic: look.italic === '1' || /italic|oblique/i.test(look.fontFace ?? ''),
        ...(width ? { stroke: { color: color(look.strokeColor) ?? '#000000', width: Math.min(80, Math.abs(width)) } } : {}),
      }, base);
      const held = (value: number): number => Math.min(1, Math.max(-1, value));
      if (x !== undefined && y !== undefined) Object.assign(clip.transform, { x: held((x / 1080) * (seq.height / seq.width)), y: held(-y / 1080) });
      return clip;
    });
  }

  private generator(node: XmlNode, effect: XmlNode, spot: Spot): Clip[] {
    const name = tidyName(effect.attrs.name ?? node.attrs.name);
    const [r, g, b] = numbersIn(childrenOf(node, 'param').find((p) => /colou?r/i.test(p.attrs.name ?? ''))?.attrs.value);
    if (b !== undefined && /solid|custom|colou?r|matte|white|black|grey|gray/i.test(`${name} ${effect.attrs.uid ?? ''}`)) return this.emit('solid', node, spot, { fill: colorOf(r!, g!, b) }, 0);
    this.reading.lose(`Generator "${name}"`, 'left out', { name: tidyName(node.attrs.name), start: framesIn(spot.from, this.seq) }, this.seq.fps);
    return [];
  }

  // -------------------------------------------------------------------------------------------------------------------
  // Settings

  /** Every setting of an element, its keyframes counted from the first picture of the clip, which lies at `from`. */
  private adjust(clip: Clip, { node, at, clock }: Holder, from: number): void {
    const { seq, reading } = this;
    const lose = (what: string, now = 'left out'): void => reading.lose(what, now, clip, seq.fps);
    const frame = (time: number): number => framesIn(at + time - clock - from, seq);
    const heard = clip.kind === 'audio' || clip.kind === 'video' || clip.kind === 'sequence';
    const media = reading.media.get(clip.assetId ?? '');
    const inner = reading.timeline(clip.sequenceId);
    const aspect = (media?.width ?? inner?.width ?? seq.width) / (media?.height ?? inner?.height ?? seq.height);

    /** The keyframes of a setting. Of one with two numbers the one that is asked for. */
    const keysOf = (holder: XmlNode | undefined, name: string, turn: (value: number) => number, axis?: 0 | 1): Keyframe[] => {
      const param = childrenOf(holder, 'param').find((p) => p.attrs.name?.toLowerCase() === name);
      const own = axis === undefined ? undefined : childrenOf(param, 'param').find((p) => p.attrs.name === 'XY'[axis]);
      const keys = childrenOf(childOf(own ?? param, 'keyframeAnimation'), 'keyframe').flatMap((k) => {
        const time = secondsOf(k.attrs.time);
        const value = axis === undefined || own ? levelIn(k.attrs.value) : numbersIn(k.attrs.value)[axis];
        return time === undefined || value === undefined ? [] : [{ t: frame(time), v: turn(value), interp: k.attrs.interp ?? 'linear' }];
      }).sort((a, b) => a.t - b.t).filter((k, i, all) => k.t !== all[i + 1]?.t);
      return keys.map(({ t, v, interp }, i) => {
        const slow = [/^ease(Out)?$/.test(interp), /^ease(In)?$/.test(keys[i + 1]?.interp ?? '')];
        const ease: Ease = slow[0] ? (slow[1] ? 'inOut' : 'in') : slow[1] ? 'out' : 'linear';
        return { t, v, ease };
      });
    };
    const animate = (path: string, keys: Keyframe[], put: (value: number) => void): void => {
      if (keys[0]) put(keys[0].v);
      if (keys.length > 1) clip.keyframes[path] = keys;
    };

    if (clip.kind !== 'audio' && !['text', 'solid', 'adjustment'].includes(clip.kind)) {
      const type = childOf(node, 'adjust-conform')?.attrs.type;
      if (type) clip.fit = type === 'fill' ? 'cover' : type === 'none' ? 'none' : 'contain';
      else if (node.name !== 'clip' && node.name !== 'sync-clip' && node.name !== 'mc-clip') clip.fit = 'contain';
    }
    for (const setting of node.children) {
      const { name, attrs } = setting;
      if (name === 'filter-video' || name === 'filter-audio' || name === 'filter-video-mask') {
        const mine = name === 'filter-audio' ? heard : clip.kind !== 'audio';
        const effect = tidyName(attrs.name ?? this.resources.get(attrs.ref ?? '')?.attrs.name ?? childOf(setting, 'filter-video')?.attrs.name, 'without a name');
        if (mine) lose(`Effect "${effect}"${attrs.enabled === '0' ? ', switched off' : ''}`);
        continue;
      }
      if (!name.startsWith('adjust-') || attrs.enabled === '0') continue;
      const { transform, crop, audio } = clip;
      if (clip.kind !== 'audio') {
        if (name === 'adjust-conform') continue;
        if (name === 'adjust-transform') {
          const [x = 0, y = 0] = numbersIn(attrs.position);
          const [sx = 1, sy = sx] = numbersIn(attrs.scale);
          const [ax = 0, ay = 0] = numbersIn(attrs.anchor);
          const across = (value: number): number => (value / 100) * (seq.height / seq.width);
          const down = (value: number): number => -value / 100;
          const big = Math.max(Math.abs(sx), Math.abs(sy), 0.0001);
          transform.x += across(x);
          transform.y += down(y);
          transform.scale *= big;
          transform.scaleX *= Math.abs(sx) / big;
          transform.scaleY *= Math.abs(sy) / big;
          if (sx < 0) transform.flipX = !transform.flipX;
          if (sy < 0) transform.flipY = !transform.flipY;
          transform.rotation -= Number(attrs.rotation) || 0;
          animate('transform.x', keysOf(setting, 'position', across, 0), (v) => (transform.x = v));
          animate('transform.y', keysOf(setting, 'position', down, 1), (v) => (transform.y = v));
          animate('transform.rotation', keysOf(setting, 'rotation', (v) => -v), (v) => (transform.rotation = v));
          const [wide, high] = [keysOf(setting, 'scale', Math.abs, 0), keysOf(setting, 'scale', Math.abs, 1)];
          if (wide.length > 1 && high.some((k, i) => Math.abs(k.v - (wide[i]?.v ?? 0)) > 0.001)) {
            Object.assign(transform, { scale: 1 });
            animate('transform.scaleX', wide, (v) => (transform.scaleX = v));
            animate('transform.scaleY', high, (v) => (transform.scaleY = v));
          } else if (wide.length) {
            Object.assign(transform, { scaleX: 1, scaleY: 1 });
            animate('transform.scale', wide, (v) => (transform.scale = v));
          }
          if (ax || ay) {
            const [px, py] = [ax / 100 / aspect, -ay / 100];
            // There the position is that of the pivot, here it is that of the middle.
            const [w, h] = this.fitted(clip, aspect);
            Object.assign(transform, { anchorX: 0.5 + px, anchorY: 0.5 + py });
            for (const [axis, by] of [['x', -px * w], ['y', -py * h]] as const) {
              transform[axis] += by;
              for (const key of clip.keyframes[`transform.${axis}`] ?? []) key.v += by;
            }
          }
          continue;
        }
        if (name === 'adjust-crop') {
          const rects = childrenOf(setting, 'crop-rect', 'trim-rect', 'pan-rect').map((r) => ['left', 'top', 'right', 'bottom'].map((side) => Number(r.attrs[side]) || 0));
          const [first, second] = rects;
          if (attrs.mode === 'trim' && first) Object.assign(crop, { left: held(first[0]! / 100 / aspect), top: held(first[1]! / 100), right: held(first[2]! / 100 / aspect), bottom: held(first[3]! / 100) });
          else if (first) {
            const [w, h] = this.fitted(clip, aspect);
            const [one, two] = [framed(first, aspect), second && framed(second, aspect)];
            for (const [path, a, b, put] of [
              ['transform.scale', one.scale, two?.scale, (v: number) => (transform.scale = v)], ['transform.x', one.x * w, two && two.x * w, (v: number) => (transform.x = v)], ['transform.y', one.y * h, two && two.y * h, (v: number) => (transform.y = v)],
            ] as const) animate(path, [{ t: 0, v: a, ease: 'inOut' }, ...(b === undefined ? [] : [{ t: clip.duration - 1, v: b, ease: 'inOut' as const }])], put);
          }
          continue;
        }
        if (name === 'adjust-blend') {
          setBlend(reading, clip, blendIn(attrs.mode), seq.fps);
          const amount = Number(attrs.amount ?? 1);
          if (Number.isFinite(amount)) clip.opacity *= Math.min(1, Math.max(0, amount));
          animate('opacity', keysOf(setting, 'amount', (v) => Math.min(1, Math.max(0, v))), (v) => (clip.opacity = v));
          continue;
        }
      }
      if (name === 'adjust-volume' || name === 'adjust-panner') {
        if (!heard) continue;
        if (name === 'adjust-panner') {
          const amount = Number(attrs.amount);
          if (Number.isFinite(amount)) audio.pan = Math.min(1, Math.max(-1, amount / 100));
          animate('audio.pan', keysOf(setting, 'amount', (v) => Math.min(1, Math.max(-1, v / 100))), (v) => (audio.pan = v));
          continue;
        }
        audio.volume = heldLevel(audio.volume + levelIn(attrs.amount));
        animate('audio.volume', keysOf(setting, 'amount', heldLevel), (v) => (audio.volume = v));
        const amount = childrenOf(setting, 'param').find((p) => p.attrs.name === 'amount');
        for (const side of ['fadeIn', 'fadeOut'] as const) {
          const length = secondsOf(childOf(amount, side)?.attrs.duration);
          if (length) audio[side] = Math.min(clip.duration, framesIn(length, seq));
        }
        continue;
      }
      const sound = /EQ|loudness|Reduction|Isolation|stereo/.test(name);
      // Written onto every clip, and mostly says that nothing is to be done.
      if (name === 'adjust-colorConform' && (attrs.conformType ?? 'conformNone') === 'conformNone') continue;
      if (sound ? heard : clip.kind !== 'audio') lose(`"${name.slice(7).replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().replace(/^eq$|(?<= )eq$/, 'EQ')}" of a clip`);
    }
    const channels = childrenOf(node, 'audio-channel-source').filter((s) => s.attrs.enabled !== '0');
    if (heard && channels.some((s) => s.children.length)) lose('Settings of single sound channels');
    const [only] = channels;
    if (heard && channels.length === 1 && /^[12]$/.test(only!.attrs.srcCh ?? '')) clip.audio.channels = only!.attrs.srcCh === '1' ? 'left' : 'right';
  }

  /** Width and height of the fitted picture as fractions of the frame. */
  private fitted(clip: Clip, aspect: number): [width: number, height: number] {
    const frame = this.seq.width / this.seq.height;
    const wider = aspect > frame;
    return (clip.fit === 'cover') === wider ? [aspect / frame, 1] : [1, frame / aspect];
  }
}

const held = (fraction: number): number => Math.min(0.99, Math.max(0, fraction));

export const readFcpxml = (root: XmlNode): ForeignTimelines => new FcpxmlReader(root).read();
