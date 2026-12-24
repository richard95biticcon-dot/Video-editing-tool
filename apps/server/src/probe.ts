/** Finds out what a media file holds: which tracks to use, how it is timed, and whether a browser can play it. */
import { exactFps, frameOfTimecode, type AssetKind } from '@cutroom/core';
import { ServerError } from './contracts';
import { fromUs, fromUser, type Ffmpeg } from './ffmpeg';
import { clockOfFilm, clockOfPhoto, type Clock } from './filmed';
import { P3, readPhoto, withTiles, type Photo } from './heif';
import { pictureIn, rawExif, rawKind, withPicture, type Inside } from './raw';
import { openLayers } from './layers';
import { drawnShape, head, isLargeDesign, readOrientation, TURN, type Still } from './still';
import { movingFacts } from './webp';

/** P3 only for stills: browsers know what to do with it in a video. */
export type Hdr = 'hlg' | 'pq' | 'wide' | 'p3';

export interface VideoFacts {
  /** Number of the stream in the file. */
  index: number;
  codec: string;
  pixels: string;
  /** Size and shape as shown: turned upright and with square pixels. Not rounded to even numbers. */
  width: number;
  height: number;
  /** Seconds per tick as "1:15360". Copies are written on the same clock, so their times are exactly equal. */
  timeBase: string;
  interlaced: boolean;
  squarePixels: boolean;
  /** Light recorded beyond what BT.709 screens show. */
  hdr: Hdr | null;
  /** Tags of the YUV values. Null for RGB, which has to be converted. */
  colour: { matrix: string; primaries: string; transfer: string } | null;
  /** The format has room for transparency. Whether any pixel uses it is found out later. */
  mayBeClear: boolean;
  /** The file says it is see-through, but ffmpeg cannot get at that part. */
  hiddenAlpha?: boolean;
  /** Filters that turn a HEIC, AVIF or camera RAW picture upright. */
  turn?: string;
  /** A HEIC photo, which is read in parts. See heif.ts. */
  tiles?: Photo['tiles'];
  /** The finished picture in a camera RAW photo. See raw.ts. */
  inside?: Inside;
  /** Needed to see the transparency of WebM; the usual decoders drop it without a word. */
  decoder?: string;
  /** The size changes along the way, as when a window was made larger while it was recorded. The size given is the one seen longest. */
  resized?: boolean;
}

export interface Facts {
  kind: Extract<AssetKind, 'video' | 'audio' | 'image'>;
  ext: string;
  mime: string;
  /** Reader to force, for formats ffmpeg would otherwise guess from the file name. */
  demuxer?: string;
  /** Seconds. 0 for stills. */
  duration: number;
  /** When the picture ends. The sound may go on for longer. */
  pictureEnd: number;
  fps: number;
  /** False when the clock of the file cannot be used as it is; every copy then starts at zero, and browsers play a copy. */
  ownClock: boolean;
  video: VideoFacts | null;
  /** Streams with sound. Two when a camera recorded two microphones on separate mono tracks. */
  audio: { index: number; codec: string }[];
  audioCodec?: string;
  /** Channels of the sound. Two microphones on separate tracks count as two. */
  channels?: number;
  /** Stream with the cover picture of a song. */
  cover?: number;
  /** Written while it was recorded, the way browsers do: without a length, without an index, and timed by the clock of the computer. */
  live?: boolean;
  /** A moving picture without sound, which begins again when it is over. */
  loops?: boolean;
  /** What the clock of the camera or the recorder said at the beginning, in seconds. */
  startsAt?: number;
  /** The day and time it was filmed or photographed, as far as the file tells. */
  clock?: Clock;
  /** Browsers can show the file itself. */
  playable: boolean;
}

interface Stream {
  index: number;
  codec_type?: string;
  codec_name?: string;
  codec_tag_string?: string;
  pix_fmt?: string;
  width?: number;
  height?: number;
  sample_aspect_ratio?: string;
  avg_frame_rate?: string;
  r_frame_rate?: string;
  time_base?: string;
  start_time?: string;
  duration?: string;
  nb_frames?: string;
  bit_rate?: string;
  field_order?: string;
  color_space?: string;
  color_primaries?: string;
  color_transfer?: string;
  channels?: number;
  sample_rate?: string;
  disposition?: { default?: number; attached_pic?: number };
  tags?: Record<string, string>;
  side_data_list?: { rotation?: number }[];
}

interface Probed {
  streams?: Stream[];
  format?: { format_name?: string; start_time?: string; duration?: string; tags?: Record<string, string> };
}

const FRAME_RATES = [23.976, 24, 25, 29.97, 30, 47.952, 48, 50, 59.94, 60, 100, 119.88, 120, 240];
const MAX_PIXELS = 300e6;
/** Kinds of picture that smaller builds of ffmpeg leave out. */
const NAMES: Record<string, string> = { svg: 'SVG drawings', av1: 'AV1 video', webp: 'WebP pictures', jpegxl: 'JPEG XL pictures', hevc: 'H.265 video' };
const unsupported = (message: string, hint?: string): ServerError => new ServerError('unsupported', message, hint, 415);

const number = (value: string | undefined): number | null => (value !== undefined && Number.isFinite(Number(value)) ? Number(value) : null);
const ratio = (text: string | undefined): number => {
  const [a = 0, b = 0] = (text ?? '').split(/[/:]/).map(Number);
  return b > 0 ? a / b : 0;
};
const tag = ({ tags = {} }: Pick<Stream, 'tags'>, name: string): string | undefined => Object.entries(tags).find(([key]) => key.toLowerCase() === name)?.[1];
const clock = (text: string | undefined): number | null => {
  const m = /^(\d+):(\d+):([\d.]+)/.exec(text ?? '');
  return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : null;
};

export async function probe(ffmpeg: Ffmpeg, path: string, still?: Still): Promise<Facts> {
  if (!still) return look(ffmpeg, path);
  const [facts, clock] = await Promise.all([look(ffmpeg, path, still), clockOfPhoto(path, still)]);
  return clock ? { ...facts, clock } : facts;
}

async function look(ffmpeg: Ffmpeg, path: string, still?: Still): Promise<Facts> {
  if (still?.format === 'heic') return photo(ffmpeg, path);
  if (still?.format === 'raw') return fromCamera(ffmpeg, path);
  if (still?.format === 'psd' && (await isLargeDesign(path))) return largeDesign(ffmpeg, path, still);
  const moving = still ? null : await movingFacts(path);
  if (moving) return moving;
  const info = await ffmpeg.probe<Probed>(['-show_format', '-show_streams', ...fromUser(path, still?.demuxer)]);
  const streams = info.streams ?? [];
  const pictures = streams.filter((s) => s.codec_type === 'video' && !s.disposition?.attached_pic);
  const sound = streams.filter((s) => s.codec_type === 'audio' && known(s) && (s.channels ?? 0) > 0 && Number(s.sample_rate) > 0);
  const picture = pictures.sort((a, b) => (b.disposition?.default ?? 0) - (a.disposition?.default ?? 0) || (number(b.bit_rate) ?? 0) - (number(a.bit_rate) ?? 0) || a.index - b.index)[0];
  if (picture && !known(picture)) throw unsupported(`The picture is stored in a format this ffmpeg does not know${picture.codec_tag_string && !picture.codec_tag_string.startsWith('[') ? ` ("${picture.codec_tag_string}")` : ''}.`, 'Update ffmpeg, or convert the file to MP4 (H.264).');
  if (!picture && !sound.length) throw unsupported('There is no picture and no sound in this file.');
  const video = picture ? await describe(ffmpeg, path, picture, still) : null;
  if (video && still) return image(video, still);
  const container = info.format?.format_name ?? '';
  const start = number(info.format?.start_time) ?? 0;
  const ownClock = /mov|matroska/.test(container) && Math.abs(start) < 0.5;
  const audio = microphones(sound);
  const live = Boolean(video) && /matroska/.test(container) && !number(info.format?.duration);
  if (live) Object.assign(video!, await sizeOf(ffmpeg, path, picture!));
  const counted = new Map<number, Promise<Timing>>();
  const count: Count = ({ index }) => counted.get(index) ?? counted.set(index, timing(ffmpeg, path, index)).get(index)!;
  const { duration, pictureEnd } = await lengthOf(count, info, picture, audio.length ? sound.find((s) => s.index === audio[0]!.index) : undefined, ownClock ? 0 : start);
  if (duration <= 0 && !picture) throw unsupported('This file has no length: nothing was recorded.');
  // A GIF with one frame is a picture; so is a video of a single frame without sound.
  if (video && !audio.length && picture!.nb_frames === '1') return { ...image(video, { format: container, demuxer: undefined }), ...(container === 'gif' ? { ext: 'gif', mime: 'image/gif', playable: true } : { playable: false }) };
  const cover = streams.find((s) => s.disposition?.attached_pic && known(s))?.index;
  const fps = video ? await frameRate(picture!, live ? count : (s) => timing(ffmpeg, path, s.index, ['-read_intervals', '%+20']), live) : 0;
  const startsAt = timeOfDay(info, fps);
  const holders = [info.format ?? {}, ...streams];
  const clock = clockOfFilm((name) => holders.map((holder) => tag(holder, name)).find(Boolean), holders.flatMap(({ tags }) => Object.values(tags ?? {})).join(' '));
  return {
    kind: video ? 'video' : 'audio',
    ...fileType(container, info.format?.tags?.major_brand, streams.map((s) => s.codec_name ?? ''), Boolean(video)),
    duration, pictureEnd, ownClock, video, audio, fps,
    ...(startsAt === undefined ? {} : { startsAt }), ...(clock ? { clock } : {}),
    ...(audio[0] ? { audioCodec: audio[0].codec, channels: audio.length > 1 ? 2 : sound.find((s) => s.index === audio[0]!.index)!.channels! } : {}),
    ...(cover === undefined ? {} : { cover }),
    ...(live ? { live } : {}),
    ...(video && ['gif', 'apng'].includes(container) ? { loops: true } : {}),
    // Without an index, showing a late moment means reading everything before it.
    playable: !video || (ownClock && !live && browserCanPlay(video)),
  };
}

const known = (s: Stream): boolean => Boolean(s.codec_name) && s.codec_name !== 'none' && s.codec_name !== 'unknown';

/** Cameras write a timecode, recorders of sound the number of samples since midnight. */
function timeOfDay({ streams = [], format = {} }: Probed, fps: number): number | undefined {
  const code = [...streams, format].map((holder) => tag(holder, 'timecode')).find((text) => /^\d\d:\d\d:\d\d[:;.]\d\d+$/.test(text ?? ''));
  if (code && fps) return frameOfTimecode(code, fps) / exactFps(fps);
  const samples = number(tag(format, 'time_reference'));
  const rate = Number(streams.find((s) => s.codec_type === 'audio')?.sample_rate);
  return samples && rate ? samples / rate : undefined;
}

async function photo(ffmpeg: Ffmpeg, path: string): Promise<Facts> {
  const { width, height, turn, tiles, colour } = await readPhoto(path);
  if (!tiles) throw unsupported('This HEIC picture is not stored the way phones store photos.', 'Export it as JPEG or PNG first.');
  const heic = { format: 'heic', demuxer: 'hevc' };
  const video = await withTiles(path, async (stream) => {
    const { streams: [first] = [] } = await ffmpeg.probe<Probed>(['-show_streams', ...fromUser(stream, heic.demuxer)]);
    if (!first) throw unsupported('This photo could not be read.', 'Copy it from the phone again, or export it as JPEG.');
    const told = Object.entries(first).filter(([, value]) => value !== 'unknown');
    // Without a word about its colours a photo is BT.601, like a JPEG.
    return describe(ffmpeg, stream, { color_space: 'smpte170m', ...(Object.fromEntries(told) as Stream), ...colour }, heic);
  });
  return image({ ...video, width, height, turn, tiles, hdr: video.hdr ?? (video.colour?.primaries === P3 ? 'p3' : null) }, heic);
}

async function fromCamera(ffmpeg: Ffmpeg, path: string): Promise<Facts> {
  const inside = await pictureIn(path);
  if (!inside) throw unsupported('This camera RAW photo has no finished picture inside, only what the sensor saw.', 'Export it as JPEG, PNG or TIFF from the program you look at your photos with.');
  const jpeg = { format: 'jpeg', demuxer: 'jpeg_pipe' };
  const [{ video, ...facts }, held, own, kind] = await Promise.all([
    withPicture(path, inside, (file) => look(ffmpeg, file, jpeg)), rawExif(path), withPicture(path, inside, (file) => readOrientation(file, jpeg)), head(path).then(rawKind),
  ]);
  const { width, height } = video!;
  // Some cameras turn the finished picture themselves, others only write down how they were held.
  const turn = own > 1 ? own : held && !(held.orientation > 4 && height > width) ? held.orientation : 1;
  const across = turn > 4 && own < 2;
  return { ...facts, ext: kind!, mime: `image/x-${kind}`, playable: false, video: { ...video!, width: across ? height : width, height: across ? width : height, turn: TURN[turn]!, inside } };
}

/** Only its size is read here. At the import its picture is drawn from its layers. */
async function largeDesign(ffmpeg: Ffmpeg, path: string, still: Still): Promise<Facts> {
  const { width, height, layers, close } = await openLayers(path);
  await close();
  if (!layers.length) throw unsupported('This is Photoshop\'s format for very large files (PSB), and it has no layers to draw the picture from.', 'In Photoshop save it as PSD, TIFF or PNG.');
  return image(await describe(ffmpeg, path, { index: 0, codec_type: 'video', codec_name: 'psd', pix_fmt: 'rgba', width, height }, still), still);
}

function image(video: VideoFacts, still: Pick<Still, 'format' | 'demuxer'>): Facts {
  const { format, demuxer } = still;
  const ext = format === 'jpeg' ? 'jpg' : format === 'jpegxl' ? 'jxl' : format;
  const native = ['jpeg', 'png', 'webp', 'avif', 'gif', 'bmp'].includes(format);
  const small = Math.max(video.width, video.height) <= 10_000 && video.width * video.height <= 60e6;
  return {
    kind: 'image', ext, mime: format === 'svg' ? 'image/svg+xml' : `image/${format === 'jpegxl' ? 'jxl' : format}`, ...(demuxer ? { demuxer } : {}),
    duration: 0, pictureEnd: 0, fps: 0, ownClock: true, video, audio: [], playable: native && small,
  };
}

async function describe(ffmpeg: Ffmpeg, path: string, s: Stream, still: Still | undefined): Promise<VideoFacts> {
  const pixels = s.pix_fmt ?? '';
  const { decoders } = (await ffmpeg.info()) ?? {};
  if (decoders && !decoders.has(s.codec_name!)) throw unsupported(`The ffmpeg on this computer cannot read ${NAMES[s.codec_name!] ?? s.codec_name}.`, still?.format === 'svg' ? 'Drop the file into the library: the browser makes a picture of it then. Or save it as PNG.' : `Install a full build of ffmpeg ("npm run doctor" shows how), or save the file as ${still ? 'PNG or JPEG' : 'MP4'}.`);
  if (!s.width || !s.height || !pixels) throw unsupported('The size of the picture could not be read, so the file is probably damaged.', 'Try to play it in another player. If it plays there, convert it to MP4 and import that.');
  if (s.width * s.height > MAX_PIXELS) throw unsupported(`This picture is too large (${s.width} x ${s.height}).`, 'Make it at most 16000 pixels wide and high.');
  const avif = still?.format === 'avif' ? await readPhoto(path) : null;
  if (avif && avif.width * avif.height > 1.1 * s.width * s.height) throw unsupported('This picture is stored in tiles, and ffmpeg can only read one of them.', 'Export it as JPEG or PNG.');
  const own = avif ?? (still?.format === 'svg' ? await drawnShape(path) : null);
  const shape = ratio(s.sample_aspect_ratio) || 1;
  const squarePixels = Math.abs(shape - 1) < 0.001 || Boolean(still);
  const upright = [squarePixels ? s.width : Math.round(s.width * shape), s.height] as const;
  const turned = still ? (await readOrientation(path, still)) > 4 : Math.abs(Math.round((s.side_data_list?.find((d) => d.rotation !== undefined)?.rotation ?? Number(s.tags?.rotate ?? 0)) / 90)) % 2 === 1;
  const vp = /^vp[89]$/.test(s.codec_name!) && tag(s, 'alpha_mode') === '1' && (await carriesAlpha(ffmpeg, path, s.index));
  const decoder = vp ? (s.codec_name === 'vp9' ? 'libvpx-vp9' : 'libvpx') : undefined;
  const hdr: Hdr | null = s.color_transfer === 'arib-std-b67' ? 'hlg' : s.color_transfer === 'smpte2084' ? 'pq' : s.color_primaries === 'bt2020' && /^bt/.test(s.color_transfer ?? 'bt') ? 'wide' : null;
  const [, tick = '1/90000'] = /^(1\/\d{1,7})$/.exec(s.time_base ?? '') ?? [];
  return {
    index: s.index, codec: s.codec_name!, pixels, width: own?.width ?? (turned ? upright[1] : upright[0]), height: own?.height ?? (turned ? upright[0] : upright[1]),
    timeBase: tick.replace('/', ':'),
    interlaced: ['tt', 'bb', 'tb', 'bt'].includes(s.field_order ?? ''), squarePixels, hdr,
    colour: /rgb|bgr|gbr|pal8|xyz|^gray|^mono|^ya/.test(pixels) ? null : colourTags(s),
    mayBeClear: vp || /^(yuva|gbrap|rgba|bgra|argb|abgr|ya\d|ayuv|vuya|pal8)/.test(pixels),
    ...(avif?.turn ? { turn: avif.turn } : {}), ...(avif?.clear ? { hiddenAlpha: true } : {}),
    ...(decoder && decoders?.has(decoder) ? { decoder } : {}),
  };
}

/** Files without tags are read the way browsers read them: BT.601 for small pictures, BT.709 for the rest. */
function colourTags({ color_space: matrix, color_primaries: primaries, color_transfer: transfer, height = 0 }: Stream): VideoFacts['colour'] {
  const usable = (value: string | undefined) => (value && !['unknown', 'reserved', 'unspecified'].includes(value) ? value : undefined);
  const base = usable(matrix) ?? (height < 720 ? 'smpte170m' : 'bt709');
  return { matrix: base, primaries: usable(primaries) ?? (base === 'smpte170m' || base === 'bt470bg' ? base : 'bt709'), transfer: usable(transfer) ?? 'bt709' };
}

function browserCanPlay(v: VideoFacts): boolean {
  const plain = v.pixels === 'yuv420p' || (v.codec === 'h264' && v.pixels === 'yuvj420p');
  return ['h264', 'vp8', 'vp9', 'av1'].includes(v.codec) && plain && !v.interlaced && !v.hdr && v.squarePixels && !v.mayBeClear;
}

/** Chrome writes the mark for transparency into every recording. The transparency itself is a second picture next to the first. */
async function carriesAlpha(ffmpeg: Ffmpeg, path: string, index: number): Promise<boolean> {
  const { packets = [] } = await ffmpeg.probe<{ packets?: { side_data_list?: unknown[] }[] }>(['-select_streams', String(index), '-read_intervals', '%+#8', '-show_entries', 'packet=pts_time:packet_side_data', ...fromUser(path)]);
  return packets.some((p) => p.side_data_list?.length);
}

/** A shared window may change its size at any time; the recording then goes on with pictures of another size. */
async function sizeOf(ffmpeg: Ffmpeg, path: string, { index }: Stream): Promise<Partial<VideoFacts>> {
  const { frames = [] } = await ffmpeg.probe<{ frames?: { width: number; height: number }[] }>(['-select_streams', String(index), '-skip_frame', 'nokey', '-show_entries', 'frame=width,height', ...fromUser(path)], { limitMs: 600_000 });
  const seen = new Map<string, number>();
  for (const f of frames) seen.set(`${f.width}x${f.height}`, (seen.get(`${f.width}x${f.height}`) ?? 0) + 1);
  if (seen.size < 2) return {};
  const [longest] = [...seen].sort((a, b) => b[1] - a[1])[0]!;
  const [width, height] = longest.split('x').map(Number);
  return { width: width!, height: height!, resized: true };
}

/** What a live recording says about its rate is a guess: a camera gives fewer pictures in the dark, and a screen only what changes. */
async function frameRate(s: Stream, count: Count, live: boolean): Promise<number> {
  const told = ratio(s.avg_frame_rate);
  if (live || !told) {
    const { step } = await count(s);
    if (step > 0) return Math.max(1, Math.round(1 / step));
  }
  const rate = told || ratio(s.r_frame_rate) || 30;
  const nearest = FRAME_RATES.reduce((best, r) => (Math.abs(r - rate) < Math.abs(best - rate) ? r : best));
  return Math.abs(nearest / rate - 1) < 0.004 ? nearest : Math.round(rate * 1000) / 1000;
}

/** Two mono tracks are two microphones of one recording. Anything else after the first track is another language or a spare. */
function microphones(sound: Stream[]): Facts['audio'] {
  const order = [...sound].sort((a, b) => (b.disposition?.default ?? 0) - (a.disposition?.default ?? 0) || a.index - b.index);
  const [first, second] = order;
  const pair = first?.channels === 1 && second?.channels === 1 && first.sample_rate === second.sample_rate && tag(first, 'language') === tag(second, 'language');
  return (pair ? [first, second!] : first ? [first] : []).map((s) => ({ index: s.index, codec: s.codec_name! })).sort((a, b) => a.index - b.index);
}

/** The picture decides, unless the sound goes on for clearly longer. */
async function lengthOf(count: Count, info: Probed, picture: Stream | undefined, sound: Stream | undefined, zero: number): Promise<{ duration: number; pictureEnd: number }> {
  const whole = number(info.format?.duration);
  const end = async (s: Stream): Promise<number> => {
    const length = number(s.duration);
    if (length !== null && length > 0) return (number(s.start_time) ?? 0) + length - zero;
    const written = clock(tag(s, 'duration'));
    if (written) return written - zero;
    // Recordings made by browsers carry no length at all, so the packets have to be counted.
    if (whole === null || whole <= 0) return (await count(s)).end - zero;
    return (number(info.format?.start_time) ?? 0) + whole - zero;
  };
  const [pictureEnd, soundEnd] = [picture ? await end(picture) : 0, sound ? await end(sound) : 0];
  return { duration: Math.max(0, picture && soundEnd - pictureEnd < 0.5 ? pictureEnd : soundEnd), pictureEnd };
}

interface Timing {
  /** When the last packet ends. */
  end: number;
  /** Time from one packet to the next when they come at full rate. */
  step: number;
}
/** Reads the whole file, so once for each stream has to do. */
type Count = (stream: Stream) => Promise<Timing>;

async function timing(ffmpeg: Ffmpeg, path: string, index: number, part: string[] = []): Promise<Timing> {
  const { packets = [] } = await ffmpeg.probe<{ packets?: { pts_time?: string; duration_time?: string }[] }>(['-select_streams', String(index), ...part, '-show_entries', 'packet=pts_time,duration_time', ...fromUser(path)], { limitMs: 600_000 });
  const times = packets.map((p) => number(p.pts_time)).filter((t) => t !== null).sort((a, b) => a - b);
  const steps = times.slice(1).map((t, i) => t - times[i]!);
  // A screen is recorded at full rate while something moves on it, and once a second while nothing does. The full rate is the one that counts.
  const quick = [...steps].sort((a, b) => a - b)[Math.floor(steps.length / 10)] ?? 0;
  // Times in such files are rounded to a millisecond, which only an average gets rid of.
  const usual = steps.filter((d) => Math.abs(d - quick) <= quick / 2);
  return { end: (times.at(-1) ?? 0) + (number(packets.at(-1)?.duration_time) || (steps.at(-1) ?? 0)), step: usual.length ? usual.reduce((sum, d) => sum + d, 0) / usual.length : 0 };
}

const AUDIO: Record<string, [ext: string, mime: string]> = {
  wav: ['wav', 'audio/wav'], w64: ['w64', 'audio/x-w64'], mp3: ['mp3', 'audio/mpeg'], flac: ['flac', 'audio/flac'], aac: ['aac', 'audio/aac'], ogg: ['ogg', 'audio/ogg'], aiff: ['aiff', 'audio/aiff'],
  caf: ['caf', 'audio/x-caf'], amr: ['amr', 'audio/amr'], ac3: ['ac3', 'audio/ac3'], eac3: ['eac3', 'audio/eac3'],
};
const VIDEO: Record<string, [ext: string, mime: string]> = {
  mpegts: ['ts', 'video/mp2t'], mpeg: ['mpg', 'video/mpeg'], avi: ['avi', 'video/x-msvideo'], flv: ['flv', 'video/x-flv'], asf: ['wmv', 'video/x-ms-wmv'], gif: ['gif', 'image/gif'], apng: ['png', 'image/apng'], mxf: ['mxf', 'application/mxf'], ogg: ['ogv', 'video/ogg'],
};

function fileType(container: string, brand: string | undefined, codecs: string[], hasPicture: boolean): { ext: string; mime: string } {
  const name = container.split(',')[0]!;
  let type: [string, string] | undefined;
  if (name === 'mov') type = !hasPicture ? ['m4a', 'audio/mp4'] : brand?.startsWith('qt') ? ['mov', 'video/quicktime'] : ['mp4', 'video/mp4'];
  else if (name === 'matroska') {
    const web = codecs.every((codec) => ['vp8', 'vp9', 'av1', 'opus', 'vorbis', 'webvtt'].includes(codec));
    type = web ? ['webm', hasPicture ? 'video/webm' : 'audio/webm'] : [hasPicture ? 'mkv' : 'mka', hasPicture ? 'video/x-matroska' : 'audio/x-matroska'];
  } else type = (hasPicture ? VIDEO : AUDIO)[name];
  const [ext, mime] = type ?? [name.replace(/\W/g, '') || 'bin', 'application/octet-stream'];
  return { ext, mime };
}

/** Seconds and frames of a file this server made. */
export async function measure(ffmpeg: Ffmpeg, path: string): Promise<{ frames: number; duration: number }> {
  const { streams = [], format } = await ffmpeg.probe<Probed>(['-select_streams', 'v:0', '-show_entries', 'stream=nb_frames,start_time,duration:format=duration', ...fromUs(path)]);
  const [s] = streams;
  return { frames: Number(s?.nb_frames ?? 0), duration: (number(s?.start_time) ?? 0) + (number(s?.duration) ?? number(format?.duration) ?? 0) };
}
