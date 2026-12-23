/** Timelines that come from another program. The readers are in `timelines/`; this puts what they found into the project. */
import { isDraft, original } from 'immer';
import { z } from 'zod';
import { EDITABLE_ASSET_FIELDS } from '../api';
import { makeAsset, makeTrack } from '../defaults';
import { fontsOf } from '../fonts';
import { fitSize, type Size } from '../layout';
import { ANIMATABLE, readProperty, writeProperty } from '../properties';
import { soundRole } from '../sounds';
import { exactFps } from '../time';
import { clipEnd, removeClip, sourceSpan } from '../timeline';
import { Losses, type ForeignMedia, type ForeignTimelines, type Lost } from '../timelines/foreign';
import { isFootage } from '../alternates';
import { isMissing, isStandIn, lengthDoubt, matchMedia, suits, wantedFor } from '../timelines/match';
import { readTimelines, timelineFolder } from '../timelines/read';
import type { Asset, Clip, Project, Sequence, Track, TrackRole } from '../types';
import { clone } from '../util';
import { freeName } from '../versions';
import { command, CommandError, type CommandContext } from './define';
import { conformFps } from './structure';

/** The rates a timeline can have here. */
const RATES = [23.976, 24, 25, 29.97, 30, 50, 59.94, 60] as const;

export interface FoundMedia {
  /** What the timeline calls it. */
  key: string;
  name: string;
  /** Where the other program had it. */
  path?: string;
  /** The file in the library, or the stand-in for one that is missing. */
  assetId: string;
  missing: boolean;
  doubt?: string;
}

export interface OpenedTimelines {
  /** Those that came in, the first of them open. The ones that lie in others are not named. */
  sequenceIds: string[];
  media: FoundMedia[];
  lost: Lost[];
}

function rateFor(fps: number): number {
  const divides = (a: number, b: number): boolean => Math.abs(a / b - Math.round(a / b)) < 0.0005 && a / b > 0.9;
  const near = (rate: number): number => Math.abs(rate - fps);
  return RATES.find((r) => near(r) < 0.001) ?? RATES.findLast((r) => divides(exactFps(fps), exactFps(r))) ?? RATES.find((r) => divides(exactFps(r), exactFps(fps))) ?? [...RATES].sort((a, b) => near(a) - near(b))[0]!;
}

/** Fonts for the kinds of letters that other computers have. */
const FONTS_LIKE: [RegExp, string][] = [
  [/mono|courier|consol|menlo/i, 'JetBrains Mono'], [/impact|condensed|compressed|din\b|league gothic/i, 'Oswald'], [/times|georgia|garamond|didot|baskerville|bodoni|palatino|serif(?!.*sans)/i, 'Playfair Display'],
  [/marker|hand|comic|script|brush/i, 'Permanent Marker'], [/futura|avenir|gotham|proxima|century gothic/i, 'Montserrat'],
];

/** Where in its timecode a file begins, for clips that count in timecode: as the file says, or else so that everything they need is in it. */
function beginning(asset: Asset, clips: readonly Clip[], fps: number): { at: number; known: boolean } {
  const first = Math.min(...clips.map((c) => c.sourceIn));
  const last = Math.max(...clips.map((c) => c.sourceIn + sourceSpan(c, fps)));
  const holds = (at: number): boolean => first >= at - 0.05 && (!asset.duration || last <= at + asset.duration + 0.5);
  const at = [asset.startsAt ?? 0, 0, Math.floor(first / 3600) * 3600].find(holds);
  return { at: at ?? first, known: at !== undefined };
}

/** A copy that was cut down to what is needed begins later than the file that the timeline was made with: by this many seconds. */
const later = (there: Pick<Asset, 'startsAt'> & { duration?: number }, here: Asset): number =>
  (here.startsAt !== undefined && there.startsAt !== undefined && there.duration && here.duration && here.duration < there.duration - 0.25 ? Math.max(0, here.startsAt - there.startsAt) : 0);

/** A stand-in from a list that only names timecode: its clips count from midnight until the file is here. */
const byClock = (asset: Asset): boolean => isStandIn(asset) && !asset.duration && asset.startsAt === 0;

const runsOut = (clip: Clip, asset: Asset, fps: number): boolean => clip.kind !== 'image' && !asset.loops && asset.duration > 0 && clip.sourceIn + sourceSpan(clip, fps) - asset.duration > 0.1;

/** What belongs together from one file: what is missing gets one stand-in, however often the timeline names it. */
class Bringing {
  readonly losses: Losses;
  readonly found = new Map<string, { media: ForeignMedia; asset: Asset; missing: boolean; doubt?: string }>();

  constructor(private readonly ctx: CommandContext, private readonly read: ForeignTimelines, private readonly folder: string, private readonly chosen: Readonly<Record<string, string | null>>) {
    this.losses = new Losses(read.lost);
  }

  /** Looks for the files these clips need. */
  find(sequences: readonly Sequence[]): void {
    const used = new Set(sequences.flatMap((s) => s.tracks.flatMap((t) => t.clips.map((c) => c.assetId))));
    const media = this.read.media.filter((m) => used.has(m.key));
    const library = Object.values(this.ctx.project.assets);
    const here = matchMedia(media.filter((m) => this.chosen[m.key] === undefined), library.filter((a) => a.status !== 'offline'));
    // A file that the library misses already stays the same file.
    const gone = matchMedia(media.filter((m) => !this.chosen[m.key] && !here.has(m.key)), library.filter((a) => a.status === 'offline'));
    const standIns = new Map<string, Asset>();
    for (const file of media) {
      const named = this.chosen[file.key];
      const match = here.get(file.key);
      if (named || match) {
        const asset = this.ctx.asset(named ?? match!.assetId);
        if (!suits(file, asset)) throw new CommandError(`"${asset.name}" cannot stand in for "${file.name}".`, 'What is seen needs a video or a picture, and what is only heard a file with sound.');
        const doubt = named ? lengthDoubt(file, asset) : match!.doubt;
        this.found.set(file.key, { media: file, asset, missing: false, ...(doubt ? { doubt } : {}) });
        continue;
      }
      const place = (file.path ?? file.name).toLowerCase();
      const known = this.ctx.project.assets[gone.get(file.key)?.assetId ?? ''];
      // Two timelines share a stand-in only when they count the same way in it.
      const shared = known && (known.duration || known.kind === 'image' || byClock(known) === Boolean(file.byTimecode)) ? known : undefined;
      const asset = shared ?? standIns.get(place) ?? this.standIn(file);
      standIns.set(place, asset);
      this.found.set(file.key, { media: file, asset, missing: true });
    }
  }

  /** Many files at once would bury what is in the library already. */
  private binId(): string {
    const { bins } = this.ctx.project;
    const known = Object.values(bins).find((b) => b.name === this.folder && !b.parentId);
    if (known) return known.id;
    const bin = { id: this.ctx.newId('bin'), name: this.folder, parentId: null };
    bins[bin.id] = bin;
    return bin.id;
  }

  private standIn({ name, path, kind, hasVideo, hasAudio, duration = 0, width = 0, height = 0, fps = 0, startsAt, byTimecode }: ForeignMedia): Asset {
    const asset = makeAsset({
      id: this.ctx.newId('ast'), kind, name, status: 'offline', binId: this.binId(), createdAt: this.ctx.now, error: `"${name}" belongs to a timeline from another program and has not been found yet. Choose "Find missing files" in the menu of the library and show the folder it is in.`,
      hasVideo: hasVideo && kind !== 'audio', hasAudio, duration: kind === 'image' ? 0 : duration, width, height, fps, ...(path ? { linkedPath: path } : {}), ...(byTimecode ? { startsAt: 0 } : startsAt ? { startsAt } : {}),
    });
    this.ctx.project.assets[asset.id] = asset;
    return asset;
  }

  /** Where the footage begins, for lists that only name its timecode. */
  private beginOf({ media, asset }: { media: ForeignMedia; asset: Asset }, clips: readonly Clip[], fps: number): number {
    const { at, known } = beginning(asset, clips, fps);
    if (!known) this.losses.add(`Where "${media.name}" begins, which only its timecode says`, 'the first moment that is needed counts as its beginning, look at its clips', clips[0], fps);
    return at;
  }

  /** Turns places in a file of the other program into places in the file that is here. */
  place(sequences: readonly Sequence[]): void {
    const users = new Map<string, { clip: Clip; fps: number }[]>();
    for (const seq of sequences) for (const track of seq.tracks) for (const clip of track.clips) {
      if (!clip.assetId) continue;
      const list = users.get(clip.assetId);
      if (list) list.push({ clip, fps: seq.fps });
      else users.set(clip.assetId, [{ clip, fps: seq.fps }]);
    }
    for (const [key, list] of users) {
      const found = this.found.get(key)!;
      const { media, asset } = found;
      const moving = list.map(({ clip }) => clip).filter((c) => c.kind !== 'image');
      const begin = media.byTimecode && moving.length ? this.beginOf(found, moving, list[0]!.fps) : later(media, asset);
      for (const { clip, fps } of list) {
        const still = asset.kind === 'image' && clip.kind !== 'audio';
        // Before its length is known, nothing is known about a new file.
        if (clip.kind === 'audio' && !found.missing && (asset.duration > 0 || asset.status === 'ready') && !asset.hasAudio) {
          this.losses.add(`The sound of "${asset.name}"`, 'left out, because the file here has none', clip, fps);
          this.silent.add(clip);
          continue;
        }
        if (clip.kind !== 'audio') clip.kind = still ? 'image' : 'video';
        if (still) Object.assign(clip, { sourceIn: 0, speed: 1, reversed: false, ramp: undefined });
        else clip.sourceIn = Math.max(0, clip.sourceIn - begin);
        if (!found.missing && runsOut(clip, asset, fps)) this.losses.add(`More of "${asset.name}" than there is in the file here`, 'its last picture stands still, or there is silence', clip, fps);
        clip.assetId = asset.id;
      }
    }
  }

  /** The size of a frame that nobody wrote down: that of most of the footage. */
  size(seq: Sequence): void {
    const frames = new Map<string, number>();
    for (const clip of seq.tracks.filter((t) => t.kind === 'video').flatMap((t) => t.clips)) {
      const { width, height } = this.found.get(clip.assetId ?? '')?.asset ?? { width: 0, height: 0 };
      if (width >= 16 && height >= 16 && width <= 8192 && height <= 8192) frames.set(`${width}x${height}`, (frames.get(`${width}x${height}`) ?? 0) + clip.duration);
    }
    const [most] = [...frames].sort((a, b) => b[1] - a[1]);
    // Encoders and screens want even numbers.
    const [width, height] = most ? most[0].split('x').map((side) => Math.round(Number(side) / 2) * 2) : [seq.width, seq.height];
    Object.assign(seq, { width, height });
    this.losses.add('The size of the frame, which the file does not name', most ? `${width} × ${height}, like most of the footage` : `${width} × ${height}`);
  }

  /** Another program says how large a picture is by its own pixels, or fits it into the frame. Here it fills the frame or shows all of itself, whichever is nearer. */
  fit(clip: Clip, seq: Sequence, inner: Sequence | undefined): void {
    const { media, asset } = this.found.get(this.keyOf.get(clip) ?? '') ?? {};
    const own: Size | undefined = inner ?? (asset?.width ? asset : media?.width && media.height ? { width: media.width, height: media.height } : undefined);
    if (!own || (clip.kind !== 'video' && clip.kind !== 'image' && clip.kind !== 'sequence')) {
      if (clip.fit === 'none') clip.fit = 'cover';
      return;
    }
    const same = Math.abs(own.width / own.height / (seq.width / seq.height) - 1) < 0.005;
    if (clip.fit !== 'none') {
      if (clip.fit === 'contain' && same) clip.fit = 'cover';
      return;
    }
    const there: Size = media?.width && media.height ? { width: media.width, height: media.height } : own;
    const [cover, contain] = [fitSize('cover', own, seq), fitSize('contain', own, seq)];
    const far = (size: Size): number => Math.abs(Math.log(Math.max(1e-6, (there.width * clip.transform.scale) / size.width)));
    const [fit, size] = !same && far(contain) < far(cover) ? (['contain', contain] as const) : (['cover', cover] as const);
    const by = there.width / size.width;
    const scaled = (value: number): number => (Math.abs(value * by - 1) < 0.002 ? 1 : Math.round(value * by * 1e6) / 1e6);
    const { transform, keyframes } = clip;
    transform.scale = scaled(transform.scale);
    for (const key of keyframes['transform.scale'] ?? []) key.v = scaled(key.v);
    // The pivot stays where it is when the picture has another size before it is scaled.
    for (const [axis, by] of [['x', ((transform.anchorX - 0.5) * (there.width - size.width)) / seq.width], ['y', ((transform.anchorY - 0.5) * (there.height - size.height)) / seq.height]] as const) {
      transform[axis] += by;
      for (const key of keyframes[`transform.${axis}`] ?? []) key.v += by;
    }
    clip.fit = fit;
  }

  readonly keyOf = new Map<Clip, string>();
  private readonly silent = new Set<Clip>();

  /** Numbers that are further out than a setting goes here, or none at all in a broken file. */
  hold(clip: Clip, fps: number): void {
    let far = false;
    for (const { path, min, max } of ANIMATABLE) {
      const usual = path === 'opacity' || path.startsWith('transform.scale') ? 1 : 0;
      const held = (value: number): number => {
        const near = Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : usual;
        far ||= !(Math.abs(near - value) <= 0.001 * Math.max(1, Math.abs(near)));
        return near;
      };
      const value = readProperty(clip, path);
      if (value !== undefined) writeProperty(clip, path, held(value));
      for (const key of clip.keyframes[path] ?? []) key.v = held(key.v);
    }
    if (far) this.losses.add('A place, size or level further out than it goes here', 'as far as it goes', clip, fps);
  }

  /** Letters that this project does not have are set in some that it has. */
  font(clip: Clip, fps: number): void {
    if (!clip.text) return;
    const { style } = clip.text;
    const families = fontsOf(this.ctx.project.assets).map((f) => f.family);
    const known = families.find((f) => f.toLowerCase() === style.font.toLowerCase());
    if (known) style.font = known;
    else {
      const like = FONTS_LIKE.find(([letters]) => letters.test(style.font))?.[1] ?? 'Inter';
      this.losses.add(`Font "${style.font}"`, `set in ${like}. Add the font file to the library to use the original`, clip, fps);
      style.font = like;
    }
  }

  /** Names and jobs of the tracks, so that titles, music and what comes later find their place. */
  tracks(seq: Sequence): void {
    const { assets } = this.ctx.project;
    for (const track of seq.tracks) track.clips = track.clips.filter((c) => !this.silent.has(c));
    seq.tracks = seq.tracks.filter((t) => t.clips.length);
    const pictures = seq.tracks.filter((t) => t.kind === 'video');
    const footage = (t: Track): boolean => t.clips.some((c) => c.kind === 'video' || c.kind === 'image' || c.kind === 'sequence');
    const main = pictures.find(footage) ?? pictures[0];
    const counts = { video: 0, audio: 0 };
    for (const track of seq.tracks) {
      const n = ++counts[track.kind];
      const roles = new Set(track.clips.map((c) => { const asset = assets[c.assetId ?? '']; return asset && soundRole(asset); }));
      const sound: TrackRole | undefined = roles.size === 1 ? ({ voiceover: 'voice', music: 'music', sfx: 'sfx' } as const)[[...roles][0] ?? 'voiceover'] : undefined;
      const role: TrackRole | undefined = track.role ?? (track.kind === 'audio' ? sound : track === main ? 'main' : footage(track) ? 'broll' : 'overlay');
      const { height, name } = makeTrack(track.kind, role ? { role } : {});
      Object.assign(track, { height, name: track.name || (track.kind === 'video' ? `Video ${n}` : track.role ? name : `Audio ${n}`), ...(role ? { role } : {}) });
      // The levels came along as they were set, so nothing is turned down by itself.
      track.duck.enabled = false;
    }
    const names = new Set<string>();
    for (const track of seq.tracks) {
      const { name } = track;
      for (let n = 2; names.has(track.name); n++) track.name = `${name} ${n}`;
      names.add(track.name);
    }
    if (!main) seq.tracks.unshift(makeTrack('video', { role: 'main' }));
  }
}

/** The timelines that somebody wants, and with them those that they show. */
function wanted({ sequences, inside }: ForeignTimelines, only: readonly string[] | undefined): { main: Sequence[]; all: Sequence[] } {
  const main = sequences.filter((s) => (only ? only.includes(s.id) : !inside.includes(s.id) && s.tracks.some((t) => t.clips.length)));
  if (!main.length) throw new CommandError('None of the timelines in this file was chosen.', 'Choose at least one of them.');
  const known = new Map(sequences.map((s) => [s.id, s]));
  // A set goes on to what is added while it is walked through.
  const all = new Set(main);
  for (const seq of all) for (const track of seq.tracks) for (const { sequenceId } of track.clips) {
    const inner = known.get(sequenceId ?? '');
    if (inner) all.add(inner);
  }
  return { main, all: [...all] };
}

type Path = (string | number)[];

/** Files are named in many places of a project, so all of it is looked through instead of a list that would grow old. */
function namesIn(node: unknown, ids: ReadonlySet<string>): { values: Path[]; keys: Path[] } {
  const found: { values: Path[]; keys: Path[] } = { values: [], keys: [] };
  const at: Path = [];
  const look = (value: unknown): void => {
    if (typeof value === 'string') {
      if (ids.has(value)) found.values.push([...at]);
    } else if (value && typeof value === 'object') {
      for (const [key, inner] of Object.entries(value)) {
        at.push(key);
        if (ids.has(key)) found.keys.push([...at]);
        look(inner);
        at.pop();
      }
    }
  };
  look(node);
  return found;
}

/** Puts other files in the place of these, wherever they are named. */
function rename(project: Project, to: ReadonlyMap<string, string>): void {
  const { values, keys } = namesIn(isDraft(project) ? original(project) : project, new Set(to.keys()));
  const around = (path: Path): Record<string | number, unknown> => path.slice(0, -1).reduce<unknown>((node, key) => (node as Record<string | number, unknown>)[key], project) as Record<string | number, unknown>;
  for (const path of values) around(path)[path.at(-1)!] = to.get(around(path)[path.at(-1)!] as string);
  // What was noted down about a file itself, such as who speaks in it.
  for (const path of keys) {
    const [node, key] = [around(path), path.at(-1)! as string];
    if (path[0] !== 'assets') node[to.get(key)!] ??= node[key];
    delete node[key];
  }
}

export const timelineCommands = [
  command({
    name: 'replace_missing', title: 'Put files in place of missing ones', group: 'library',
    description: 'Puts files of the library in the place of files that are missing, everywhere in the project: on all timelines, in graphics, in the brand kit and in the studios. Cuts, effects and places stay as they are, and the missing ones leave the library.',
    input: z.object({ files: z.array(z.object({ missing: z.string().describe('Id of the missing file.'), assetId: z.string().describe('Id of the file that takes its place.') })).min(1).max(5000) }),
    run(ctx, input) {
      const { assets, sequences } = ctx.project;
      const to = new Map(input.files.map(({ missing, assetId }) => {
        const [lost, fresh] = [ctx.asset(missing), ctx.asset(assetId)];
        if (!isMissing(lost)) throw new CommandError(`"${lost.name}" is not missing.`, 'replace_media shows another file in a clip.');
        if (isMissing(fresh)) throw new CommandError(`"${fresh.name}" cannot be used: ${fresh.error ?? fresh.status}`, 'Import the file again or pick another one.');
        if (isFootage(lost) ? !suits(wantedFor(lost), fresh) : fresh.kind !== lost.kind) throw new CommandError(`"${fresh.name}" cannot take the place of "${lost.name}".`, 'What is seen needs a video or a picture, and what is only heard a file with sound.');
        if (!fresh.duration && (fresh.kind === 'video' || fresh.kind === 'audio')) throw new CommandError(`"${fresh.name}" is still being read.`, 'Try again in a moment.');
        return [missing, assetId];
      }));
      const users = new Map([...to.keys()].map((id) => [id, [] as { clip: Clip; track: Track; fps: number }[]]));
      for (const { tracks, fps } of Object.values(sequences)) for (const track of tracks) for (const clip of track.clips) users.get(clip.assetId ?? '')?.push({ clip, track, fps });
      const short: string[] = [];
      const silent: { clip: Clip; track: Track }[] = [];
      for (const [id, list] of users) {
        const [lost, fresh] = [assets[id]!, assets[to.get(id)!]!];
        const moving = list.filter(({ clip }) => clip.kind !== 'image');
        const begin = byClock(lost) && moving.length ? beginning(fresh, moving.map(({ clip }) => clip), moving[0]!.fps).at : later(lost, fresh);
        const mute = fresh.kind === 'image' || !fresh.hasAudio;
        const unheard = mute ? list.filter(({ clip }) => clip.kind === 'audio') : [];
        silent.push(...unheard);
        if (unheard.length) ctx.note(`"${fresh.name}" has no sound, so ${unheard.length === 1 ? 'the clip that played it is' : `${unheard.length} clips that played it are`} gone.`);
        for (const { clip } of list) {
          if (fresh.kind === 'image') Object.assign(clip, { kind: 'image', sourceIn: 0, speed: 1, reversed: false, ramp: undefined });
          else {
            if (clip.kind === 'image') clip.kind = 'video';
            clip.sourceIn = Math.max(0, clip.sourceIn - begin);
            for (const take of clip.takes ?? []) if (take.assetId === id) take.at -= begin;
          }
        }
        const over = list.filter(({ clip, fps }) => runsOut(clip, fresh, fps)).length;
        if (over) short.push(fresh.name);
        if (over) ctx.note(`"${fresh.name}" is shorter than ${over === 1 ? 'one clip needs' : `${over} clips need`}, so its last picture stands still there, or there is silence.`);
        // What somebody wrote about the file counts for the one that is here now.
        for (const field of EDITABLE_ASSET_FIELDS) if (field !== 'name' && (fresh[field] === undefined || fresh[field] === null || (field === 'tags' && !fresh.tags.length))) Object.assign(fresh, { [field]: lost[field] });
      }
      rename(ctx.project, to);
      for (const { clip, track } of silent) removeClip(track, clip.id);
      return { replaced: to.size, clips: [...users.values()].reduce((sum, list) => sum + list.length, 0), short };
    },
  }),

  command({
    name: 'open_timeline', title: 'Open a timeline from another program', group: 'sequence', ai: false,
    description: 'Makes a timeline of this project out of a timeline file from Premiere Pro, DaVinci Resolve, Final Cut Pro or another program. Nothing that is in the project already is touched.',
    input: z.object({
      name: z.string().min(1).max(500).describe('Name of the file.'), text: z.string().describe('What is in it.'),
      fps: z.literal(RATES).optional().describe('Pictures a second, for an EDL, which does not say it.'),
      only: z.array(z.string()).min(1).optional().describe('Which of the timelines in the file. Left out: all that do not only lie in others.'),
      media: z.record(z.string(), z.string().nullable()).default({}).describe('The file in the library for a file of the timeline, by what the timeline calls it; null when none of them is it. Files that are not named here are looked for by their names.'),
    }),
    run(ctx, input): OpenedTimelines {
      const read = readTimelines(input.name, input.text, input.fps);
      const { main, all } = wanted(read, input.only);
      const bringing = new Bringing(ctx, read, timelineFolder(input.name), input.media);
      bringing.find(all);
      const copies = new Map(all.map((s) => [s.id, clone(s)]));
      for (const seq of copies.values()) {
        for (const clip of seq.tracks.flatMap((t) => t.clips)) if (clip.assetId) bringing.keyOf.set(clip, clip.assetId);
        if (read.unsized.includes(seq.id)) bringing.size(seq);
      }
      bringing.place([...copies.values()]);
      const ids = new Map([...copies.keys()].map((id) => [id, ctx.newId('seq')]));
      const links = new Map<string, string>();
      for (const [id, seq] of copies) {
        for (const track of seq.tracks) for (const clip of track.clips) {
          bringing.fit(clip, seq, copies.get(clip.sequenceId ?? ''));
          bringing.hold(clip, seq.fps);
          bringing.font(clip, seq.fps);
        }
        const rate = rateFor(seq.fps);
        if (rate !== seq.fps) {
          bringing.losses.add(`A timeline with ${seq.fps} pictures a second`, `${rate} a second, and every cut on the nearest of them`);
          conformFps(seq, rate);
        }
        bringing.tracks(seq);
        for (const track of seq.tracks) {
          track.id = ctx.newId('trk');
          for (const clip of track.clips) {
            clip.id = ctx.clipId();
            if (clip.sequenceId) clip.sequenceId = ids.get(clip.sequenceId)!;
            if (!clip.linkId) continue;
            const link = links.get(clip.linkId) ?? ctx.newId('lnk');
            links.set(clip.linkId, link);
            clip.linkId = link;
          }
        }
        for (const marker of seq.markers) marker.id = ctx.newId('mrk');
        const longest = Math.max(0, ...seq.tracks.flatMap((t) => t.clips.map(clipEnd)));
        if (seq.outPoint !== null && seq.outPoint > longest) seq.outPoint = null;
        Object.assign(seq, { id: ids.get(id)!, cameFrom: read.format, name: freeName(ctx.project, seq.name === 'Timeline' ? timelineFolder(input.name) : seq.name).slice(0, 200), createdAt: ctx.now });
        ctx.project.sequences[seq.id] = seq;
      }
      const sequenceIds = main.map((s) => ids.get(s.id)!);
      ctx.project.activeSequenceId = sequenceIds[0]!;
      const media = [...bringing.found.values()].map(({ media: { key, name, path }, asset, missing, doubt }) => ({ key, name, ...(path ? { path } : {}), assetId: asset.id, missing, ...(doubt ? { doubt } : {}) }));
      return { sequenceIds, media, lost: bringing.losses.list };
    },
  }),
];
