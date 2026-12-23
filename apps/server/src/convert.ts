/**
 * Every file made from imported media. Copies of a video keep the exact frames and times of the original: a cut placed
 * on the small copy has to land on the same frame in the full one.
 */
import type { ThumbSheet } from '@cutroom/core';
import { fromUs, fromUser, type Ffmpeg, type FfmpegInfo, type RunOptions } from './ffmpeg';
import { hdrTable } from './hdr';
import type { Facts, VideoFacts } from './probe';
import { readOrientation, TURN } from './still';

export interface Source {
  path: string;
  facts: Facts;
}

export interface Size {
  width: number;
  height: number;
}

const PROXY_SIDE = 540;
const MATTE_SIDE = 1080;
const POSTER_SIDE = 640;
const CELL_SIDE = 160;
const MAX_CELLS = 240;
const CELL_SECONDS = 0.5;
/** Seconds. The small copy of anything longer takes so long that there should be pictures before it is done. */
const LONG = 120;
/** These store most pictures as changes to others. Reading only the ones that stand by themselves goes through an hour in seconds. */
const BY_CHANGES = new Set(['h264', 'hevc', 'vp8', 'vp9', 'av1', 'mpeg2video', 'mpeg4']);
/** Frames from one key frame to the next in every copy. */
export const KEY_EVERY = 15;
/** Lossy formats never give back a perfectly solid 255. */
const CLEAR_BELOW = 250;

const even = (n: number): number => Math.max(2, 2 * Math.round(n / 2));
/** Fits the shorter side to `side`; never enlarges. */
const shortSide = ({ width, height }: Size, side: number): Size => {
  const scale = Math.min(1, side / Math.min(width, height));
  return { width: even(width * scale), height: even(height * scale) };
};
export const longSide = ({ width, height }: Size, side: number): Size => {
  const scale = Math.min(1, side / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
};

interface Colour {
  matrix: string;
  primaries: string;
  transfer: string;
}

/** Drawings have no pixels of their own, so they are drawn in the size that is wanted. */
const drawn = ({ facts }: Source, { width, height }: Size): string[] => (facts.ext === 'svg' ? ['-width', String(width), '-height', String(height)] : []);

const BT709: Colour = { matrix: 'bt709', primaries: 'bt709', transfer: 'bt709' };
/** Names the scale filter uses for the same matrices. */
const MATRIX: Record<string, string> = { bt709: 'bt709', smpte170m: 'smpte170m', bt470bg: 'bt470', bt2020nc: 'bt2020', bt2020c: 'bt2020', smpte240m: 'smpte240m', fcc: 'fcc' };
/** Values with these tags are kept as they are, because every player and browser knows them. */
const COMMON = new Set(['bt709', 'smpte170m', 'bt470bg']);

/** The colours of a copy: those of the original when everybody knows them, otherwise BT.709. */
export const colourOfCopy = ({ colour, hdr }: VideoFacts, clear: boolean): Colour => (colour && COMMON.has(colour.matrix) && !hdr && !clear ? colour : BT709);
/** Tells the scale filter which matrix to undo. Older builds do not look for themselves, and nobody can when a file has no tags. */
export const undo = (colour: Colour | null): string => (colour ? `:in_color_matrix=${MATRIX[colour.matrix] ?? 'bt709'}` : '');
/** Older builds would read more than eight bits as if they were eight. */
const ALPHA = 'format=rgba,alphaextract';

const tags = (c: Colour): string[] => ['-colorspace', c.matrix, '-color_primaries', c.primaries, '-color_trc', c.transfer, '-color_range', 'tv'];
const params = (c: Colour): string => `setparams=range=tv:color_primaries=${c.primaries}:color_trc=${c.transfer}:colorspace=${c.matrix}`;

/** How the small pictures of a video are laid out. */
function cells({ duration, video }: Facts): ThumbSheet {
  const count = Math.max(1, Math.min(MAX_CELLS, Math.ceil(duration / CELL_SECONDS)));
  const cols = Math.min(count, 10);
  return { cols, rows: Math.ceil(count / cols), count, interval: duration > 0 ? duration / count : 1, ...longSide(video!, CELL_SIDE) };
}

export class Converter {
  constructor(readonly ffmpeg: Ffmpeg, private readonly tables: string) {}

  private async info(): Promise<FfmpegInfo> {
    const info = await this.ffmpeg.info();
    if (!info) await this.ffmpeg.run(['-version']); // says how to install it
    return info!;
  }

  private input({ path, facts }: Source, seek?: number): string[] {
    const { video } = facts;
    return [
      ...(facts.ownClock && seek === undefined ? ['-copyts'] : []), ...(seek ? ['-ss', seek.toFixed(3)] : []),
      ...(video?.decoder ? ['-c:v', video.decoder] : []), ...fromUser(path, facts.demuxer),
    ];
  }

  /**
   * ffmpeg starts counting at the first packet of the streams it uses. Files without a clock of their own are therefore
   * always read with picture and sound together, or the two would drift apart by the difference between their starts.
   */
  private together({ facts }: Source, other: number | undefined): string[] {
    return facts.ownClock || other === undefined ? [] : ['-map', `0:${other}`, '-c', 'copy', '-f', 'null', '-'];
  }

  /** From decoded frames to upright 8-bit pictures of the wanted size. `clear` keeps the transparency of the edges clean while scaling. */
  private async picture(v: VideoFacts, size: Size, clear: boolean): Promise<{ filters: string[]; colour: Colour }> {
    const scale = `scale=${size.width}:${size.height}:flags=bicubic${v.resized ? ':force_original_aspect_ratio=decrease' : ''}`;
    const bars = v.resized ? [`pad=${size.width}:${size.height}:-1:-1`] : [];
    const start = v.interlaced ? ['bwdif=mode=send_frame:deint=all'] : [];
    const finish = ['scale=out_color_matrix=bt709:out_range=tv', 'format=yuv420p', 'setsar=1', params(BT709)];
    if (v.hdr) {
      const table = await hdrTable(this.tables, v.hdr);
      return { filters: [...start, `${scale}:in_color_matrix=bt2020:out_range=pc`, 'format=gbrp10le', `lut3d=${table}:interp=tetrahedral`, ...finish], colour: BT709 };
    }
    const colour = colourOfCopy(v, clear);
    if (clear) return { filters: [...start, `scale=iw:ih${undo(v.colour)}:out_range=pc`, 'format=gbrap', 'premultiply=inplace=1', scale, 'unpremultiply=inplace=1', ...finish], colour };
    return { filters: [...start, `${scale}${undo(v.colour)}:out_color_matrix=${MATRIX[colour.matrix]}:out_range=tv`, 'format=yuv420p', ...bars, 'setsar=1', params(colour)], colour };
  }

  /** Without this a picture that starts late would start up to half a millisecond off. */
  private async exactStart({ facts }: Source): Promise<string[]> {
    const ticks = Number(facts.video!.timeBase.split(':')[1]);
    return (await this.info()).movieTimescale && ticks >= 1000 ? ['-movie_timescale', String(ticks)] : [];
  }

  private async encode(source: Source, size: Size, out: string, crf: number, filters: string[], colour: Colour, options: RunOptions): Promise<void> {
    const { passthrough } = await this.info();
    const { index, timeBase } = source.facts.video!;
    await this.ffmpeg.run([
      ...this.input(source), '-map', `0:${index}`, '-an', '-sn', '-dn', '-map_metadata', '-1', '-map_chapters', '-1', '-vf', filters.join(','), ...passthrough, '-enc_time_base', timeBase,
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', String(crf), '-g', String(KEY_EVERY), '-keyint_min', String(KEY_EVERY), '-sc_threshold', '0', '-bf', '0', '-pix_fmt', 'yuv420p', ...tags(colour),
      ...(await this.exactStart(source)), '-movflags', '+faststart', '-f', 'mp4', out,
      ...this.together(source, source.facts.audio[0]?.index),
    ], { cwd: this.tables, ...options });
  }

  /** The small copy used while editing. */
  async proxy(source: Source, clear: boolean, out: string, options: RunOptions = {}): Promise<void> {
    const size = shortSide(source.facts.video!, PROXY_SIDE);
    const { filters, colour } = await this.picture(source.facts.video!, size, clear);
    await this.encode(source, size, out, 23, filters, colour, options);
  }

  /** A full-size copy for browsers that cannot decode the original. */
  async mezzanine(source: Source, clear: boolean, out: string, options: RunOptions = {}): Promise<void> {
    const v = source.facts.video!;
    if (this.canRepack(source)) {
      await this.ffmpeg.run([...this.input(source), '-map', `0:${v.index}`, '-map_metadata', '-1', '-map_chapters', '-1', '-c:v', 'copy', ...(await this.lastPicture(source)), ...(await this.exactStart(source)), '-movflags', '+faststart', '-f', 'mp4', out, ...this.together(source, source.facts.audio[0]?.index)], options);
      return;
    }
    const size = { width: even(v.width), height: even(v.height) };
    const { filters, colour } = await this.picture(v, size, clear);
    await this.encode(source, size, out, 16, filters, colour, options);
  }

  /** A live recording does not say how long its pictures are shown. For all but the last that follows from the next one; the last would be shown for no time at all. */
  private async lastPicture({ facts: { live, fps, video } }: Source): Promise<string[]> {
    return live && (await this.info()).packetTimes ? ['-bsf:v', `setts=duration=${Math.max(1, Math.round(Number(video!.timeBase.split(':')[1]) / fps))}`] : [];
  }

  /** The picture is fine and only its container is foreign to browsers, so it can be packed again without any loss. */
  private canRepack({ facts: { video: v, ext, ownClock, live } }: Source): boolean {
    const foreign = live ? ['h264', 'vp9', 'av1'].includes(v!.codec) : !ownClock && ['ts', 'flv', 'mkv', 'mp4', 'mov'].includes(ext) && v!.codec === 'h264';
    return foreign && v!.pixels === 'yuv420p' && !v!.interlaced && !v!.hdr && v!.squarePixels && !v!.mayBeClear && !v!.resized;
  }

  /** The transparency as a grey video with the same frames and times. */
  async matte(source: Source, out: string, options: RunOptions = {}): Promise<void> {
    const v = source.facts.video!;
    const size = shortSide(v, MATTE_SIDE);
    const filters = [...(v.interlaced ? ['bwdif=mode=send_frame:deint=all'] : []), ALPHA, `scale=${size.width}:${size.height}:flags=bicubic:in_range=pc:out_range=tv`, 'format=yuv420p', 'setsar=1', params(BT709)];
    await this.encode(source, size, out, 16, filters, BT709, options);
  }

  /** Whether any pixel really is see-through. Many files have room for transparency and never use it. */
  async isClear(source: Source, options: RunOptions = {}): Promise<boolean> {
    const { video: v, kind, demuxer } = source.facts;
    if (!v?.mayBeClear || (/^vp[89]$/.test(v.codec) && !v.decoder)) return Boolean(v?.hiddenAlpha);
    const size = kind === 'image' ? '' : `,scale=${even(longSide(v, 480).width)}:${even(longSide(v, 480).height)}:flags=area`;
    const args = [...(v.decoder ? ['-c:v', v.decoder] : []), ...fromUser(source.path, demuxer), '-map', `0:${v.index}`, ...(kind === 'image' ? ['-frames:v', '1'] : []), '-vf', `${ALPHA}${size}`, '-f', 'rawvideo', '-pix_fmt', 'gray', 'pipe:1'];
    for await (const chunk of this.ffmpeg.read(args, options)) if (chunk.some((alpha) => alpha < CLEAR_BELOW)) return true;
    return false;
  }

  /** Whether a still picture can be read at all. */
  canRead({ path, facts }: Source, options: RunOptions = {}): Promise<boolean> {
    return this.ffmpeg.run(['-xerror', ...fromUser(path, facts.demuxer), '-map', `0:${facts.video!.index}`, '-frames:v', '1', '-f', 'null', '-'], options).then(() => true, () => false);
  }

  async poster(source: Source, clear: boolean, out: string, options: RunOptions = {}): Promise<void> {
    const { facts } = source;
    const v = facts.video!;
    const still = facts.kind === 'image';
    // The very first frame is often black or blurred.
    const at = still ? 0 : Math.min(1, facts.duration * 0.1);
    const size = longSide(v, POSTER_SIDE);
    for (const seek of at ? [at, 0] : [0]) {
      await this.ffmpeg.run([...(still ? ['-noautorotate'] : []), ...drawn(source, size), ...this.input(source, seek), '-map', `0:${v.index}`, '-frames:v', '1', ...(await this.stillOutput(source, size, clear, 4)), out], { cwd: this.tables, ...options });
      // Seeking past the last frame of a short or damaged file gives nothing at all.
      if (await this.ffmpeg.probe<{ streams?: unknown[] }>(['-show_streams', ...fromUs(out)]).then((p) => Boolean(p.streams?.length), () => false)) return;
    }
  }

  /** A poster for a video whose transparency was made separately. */
  async cutoutPoster(proxy: string, matte: string, at: number, size: Size, out: string, options: RunOptions = {}): Promise<void> {
    const { width, height } = longSide(size, POSTER_SIDE);
    const seek = at > 0 ? ['-ss', at.toFixed(3)] : [];
    await this.ffmpeg.run([
      ...seek, ...fromUs(proxy), ...seek, ...fromUs(matte), '-filter_complex', `[1:v]scale=${width}:${height}:in_range=tv:out_range=pc,format=gray[m];[0:v]scale=${width}:${height}${undo(BT709)},format=rgb24[c];[c][m]alphamerge,format=rgba`,
      '-frames:v', '1', '-c:v', 'png', '-f', 'image2', '-update', '1', out,
    ], options);
  }

  /** Picks a cover picture out of a song. */
  async cover({ path, facts }: Source, out: string, options: RunOptions = {}): Promise<void> {
    await this.ffmpeg.run([...fromUser(path), '-map', `0:${facts.cover}`, '-frames:v', '1', '-vf', `scale=w='min(iw,${POSTER_SIDE})':h='min(ih,${POSTER_SIDE})':force_original_aspect_ratio=decrease:out_color_matrix=bt601:out_range=pc,format=yuvj420p`, '-q:v', '4', '-f', 'image2', '-update', '1', out], options);
  }

  /** A version of a picture that every browser can show. */
  async stillCopy(source: Source, size: Size, clear: boolean, out: string, options: RunOptions = {}): Promise<void> {
    const light = source.facts.ext === 'exr' ? ['-apply_trc', 'iec61966_2_1'] : [];
    await this.ffmpeg.run(['-noautorotate', ...light, ...drawn(source, size), ...this.input(source, 0), '-map', `0:${source.facts.video!.index}`, '-frames:v', '1', ...(await this.stillOutput(source, size, clear, 2)), out], { cwd: this.tables, limitMs: 120_000, ...options });
  }

  /** `clear` decides between PNG and JPEG. */
  private async stillOutput({ path, facts }: Source, size: Size, clear: boolean, quality: number): Promise<string[]> {
    const v = facts.video!;
    const turn = v.turn ?? (facts.kind === 'image' && facts.demuxer ? TURN[await readOrientation(path, { format: facts.ext === 'jpg' ? 'jpeg' : facts.ext })] : '');
    const scale = `scale=${size.width}:${size.height}:flags=bicubic`;
    const { tiles: t } = v;
    const joined = t ? [`tile=${t.cols}x${t.rows}`, `crop=${t.width}:${t.height}:0:0`, ...(t.range ? [`setparams=range=${t.range}`] : [])] : [];
    const start = [...joined, ...(turn ? [turn] : []), ...(v.interlaced ? ['bwdif=mode=send_frame:deint=all'] : [])];
    if (clear) return ['-vf', [...start, `scale=iw:ih${undo(v.colour)}`, 'format=gbrap', 'premultiply=inplace=1', scale, 'unpremultiply=inplace=1', 'format=rgba'].join(','), '-c:v', 'png', '-f', 'image2', '-update', '1'];
    const rgb = v.hdr ? [`${scale}${v.hdr === 'p3' ? undo(v.colour) : ':in_color_matrix=bt2020'}:out_range=pc`, 'format=gbrp10le', `lut3d=${await hdrTable(this.tables, v.hdr)}:interp=tetrahedral`] : [`${scale}${undo(v.colour)}`, 'format=gbrp'];
    // JPEG pictures are always BT.601 with full range. Older builds only change the matrix on the way from RGB.
    return ['-vf', [...start, ...rgb, 'scale=out_color_matrix=bt601:out_range=pc', quality > 2 ? 'format=yuvj420p' : 'format=yuvj444p'].join(','), '-c:v', 'mjpeg', '-q:v', String(quality), '-f', 'image2', '-update', '1'];
  }

  /** Small pictures in one image: tile n shows the frame at n x interval. Made from the small copy, which is quick to read. With its transparency they are a PNG. */
  async thumbs(proxy: string, facts: Facts, out: string, options: RunOptions = {}, matte?: string): Promise<ThumbSheet> {
    // With tiles this far apart the key frame before is close enough, and reading only those is many times faster.
    // Not in recordings of a screen, where fifteen frames can be a whole minute.
    const quick = !facts.live && cells(facts).interval >= (4 * KEY_EVERY) / facts.fps ? ['-skip_frame', 'nokey'] : [];
    return this.sheet(['-copyts', ...quick, ...fromUs(proxy)], facts, out, options, matte ? [...quick, ...fromUs(matte)] : undefined);
  }

  /**
   * The same straight from a long original, before there is a small copy. A tile shows the last picture that stands by itself, a few seconds early at
   * worst. Null where this would take as long as the copy itself, or where the colours need more care.
   */
  async roughThumbs({ path, facts }: Source, out: string, options: RunOptions = {}): Promise<ThumbSheet | null> {
    const v = facts.video;
    if (!v || facts.kind !== 'video' || facts.duration < LONG || facts.live || v.hdr || v.resized || !BY_CHANGES.has(v.codec)) return null;
    return this.sheet(['-skip_frame', 'nokey', ...fromUser(path, facts.demuxer), '-map', `0:${v.index}`], facts, out, options);
  }

  private async sheet(input: string[], facts: Facts, out: string, options: RunOptions, matte?: string[]): Promise<ThumbSheet> {
    const { colour } = facts.video!;
    const sheet = cells(facts);
    const matrix = colour && COMMON.has(colour.matrix) ? MATRIX[colour.matrix] : 'bt709';
    // The last picture is repeated for tiles after it, which would stay black.
    const tiles = (how: string) => `fps=fps=${sheet.count}/${facts.duration.toFixed(6)}:round=up:start_time=0,tpad=stop=${sheet.count}:stop_mode=clone,scale=${sheet.width}:${sheet.height}:flags=area:${how},setsar=1,tile=${sheet.cols}x${sheet.rows}:nb_frames=${sheet.count}`;
    const picture = matte
      ? [...matte, '-filter_complex', `[0:v]${tiles(`in_color_matrix=${matrix},format=rgb24`)}[c];[1:v]${tiles('in_range=tv:out_range=pc,format=gray')}[m];[c][m]alphamerge,format=rgba`, '-c:v', 'png']
      : ['-vf', tiles(`in_color_matrix=${matrix}:out_color_matrix=bt601:out_range=pc,format=yuvj420p`), '-q:v', '5'];
    await this.ffmpeg.run([...input, ...picture, '-an', '-frames:v', '1', '-f', 'image2', '-update', '1', out], options);
    return sheet;
  }

  /** The sound as 48 kHz stereo WAV that starts at zero on the same clock as the picture; gaps are filled with silence. */
  async wav(source: Source, out: string, options: RunOptions = {}): Promise<void> {
    const { path, facts } = source;
    // The clock of a microphone never runs exactly like that of the computer. In a recording timed by the computer, the sound
    // is therefore stretched as it goes, or it would be a tenth of a second off before anything is done about it.
    const steady = `aresample=48000:${facts.live ? 'flags=res:async=240:min_comp=0.01:comp_duration=2' : 'async=1'}:first_pts=0`;
    const [first, second] = facts.audio;
    const map = second
      ? ['-filter_complex', `[0:${first!.index}]${steady},aformat=channel_layouts=mono[l];[0:${second.index}]${steady},aformat=channel_layouts=mono[r];[l][r]join=inputs=2:channel_layout=stereo[a]`, '-map', '[a]']
      : ['-map', `0:${first!.index}`, '-af', steady];
    await this.ffmpeg.run([...(facts.ownClock && facts.video ? ['-copyts'] : []), ...fromUser(path), ...map, '-vn', '-sn', '-dn', '-map_metadata', '-1', '-map_chapters', '-1', '-ac', '2', '-ar', '48000', '-c:a', 'pcm_s16le', '-fflags', '+bitexact', '-flags:a', '+bitexact', '-f', 'wav', out, ...this.together(source, facts.video?.index)], options);
  }
}
