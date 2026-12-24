/**
 * How each kind of export is written. The picture is encoded while its frames arrive, in stretches of some seconds; when the
 * sound is there too, all of them are put into the final file without touching the picture again.
 */
import type { Chapter, ExportRequest, SoundNotes } from '@cutroom/core';
import { fromUs, type FfmpegInfo } from './ffmpeg';

type Quality = ExportRequest['quality'];

export interface Recipe {
  /** Encoders this ffmpeg must have, with the name people know them by. */
  needs: Record<string, string>;
  /** Writes the frames that arrive on standard input into files with this ending, each with `step` frames. Null when there are none. */
  picture: { ending: string; step: number; args: string[] } | null;
  /**
   * The runs that make the final file `out`. `picture` is the list of the files with the picture, `chapters` a file with what `chapterNotes` wrote, and
   * `cover` a picture that goes into the file.
   */
  finish(parts: { picture: string; sound: string | null; chapters?: string | null; cover?: string | null; folder: string; out: string }): string[][];
}

/**
 * Chosen by measuring 1080 x 1920 on four cores: x264 writes 104, 67 and 22 frames per second with these, and "medium"
 * would take half as long again as "fast" for the same picture. The last number limits the bit rate for noisy footage.
 */
const H264: Record<Quality, [preset: string, crf: number, cap: number]> = { draft: ['superfast', 26, 0.35], standard: ['veryfast', 20, 0.8], high: ['fast', 18, 1.8] };
/** Looks like the H.264 of the same name in a file about a quarter smaller, at a third of the speed. */
const H265: Record<Quality, [preset: string, crf: number, cap: number]> = { draft: ['ultrafast', 28, 0.25], standard: ['veryfast', 22, 0.55], high: ['faster', 19, 1.2] };
const VP9: Record<Quality, [deadline: string, speed: number, crf: number]> = { draft: ['realtime', 8, 36], standard: ['realtime', 6, 30], high: ['good', 5, 24] };
/**
 * Bits a second and bits held ready that the levels 4.1, 5.0 and 5.1 of H.264 allow for frames of so many blocks of 16 x 16. x264 names the level a file
 * asks for: with more than this, 4K would claim one that phones and television sets refuse to play.
 */
const HELD: readonly [blocks: number, rate: number, ready: number][] = [[8704, 62_500_000, 78_125_000], [22_080, 168_750_000, 168_750_000], [Infinity, 300_000_000, 300_000_000]];
/** LT, 422 and HQ. With transparency it is always 4444. */
const PRORES: Record<Quality, number> = { draft: 1, standard: 2, high: 3 };
const SOUND: Record<Quality, string> = { draft: '128k', standard: '192k', high: '256k' };
const KEY_SECONDS = 2;
/** So many key frames in one stretch. More would lose more when a window is closed; fewer would cost quality at every seam. */
const KEYS_PER_STRETCH = 3;
const SAMPLE_RATE = 48_000;

const COLOUR = ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv'];
const TAG = 'setparams=range=tv:color_primaries=bt709:color_trc=bt709:colorspace=bt709';
const FROM_RGB = 'scale=flags=bicubic+accurate_rnd+full_chroma_int:out_color_matrix=bt709:out_range=tv';
/** Browsers write no colour description into the stream, and players would have to guess. */
const DESCRIBE = 'h264_metadata=colour_primaries=1:transfer_characteristics=1:matrix_coefficients=1:video_full_range_flag=0';
const PLAIN = ['-map_metadata', '-1', '-map_chapters', '-1'];
/** The file keeps nothing of what its parts say about themselves, only the chapters, which come after the `others`. To leave out all notes at once would take their names away. */
const notesFrom = (chapters: string | null | undefined, others: number): { input: string[]; notes: string[] } =>
  chapters ? { input: fromUs(chapters, 'ffmetadata'), notes: ['-map_metadata:g', '-1', '-map_metadata:s', '-1', '-map_chapters', String(others)] } : { input: [], notes: PLAIN };
/** The stretches as one film. Nothing is converted at the seams: the same encoder wrote all of them, with the same options. */
const fromList = (path: string): string[] => ['-auto_convert', '0', ...fromUs(path, 'concat')];

export const frameRate = ({ fps: [num, den] }: ExportRequest): number => num / den;
export const seconds = (request: ExportRequest): number => request.frames / frameRate(request);
export const hasPicture = ({ format }: Pick<ExportRequest, 'format'>): boolean => format !== 'wav' && format !== 'mp3';
export const holdsChapters = ({ format, chapters }: Pick<ExportRequest, 'format' | 'chapters'>): boolean => !!chapters?.length && ['mp4', 'mov', 'webm', 'mp3'].includes(format);
export const bytesPerFrame = ({ transport, width, height }: ExportRequest): number => (transport === 'nv12' ? (width * height * 3) / 2 : width * height * 4);

/** The chapters the way ffmpeg reads them. Each lasts until the next, and the last to the end of the file, in seconds. */
export function chapterNotes(chapters: readonly Chapter[], length: number): string {
  const ms = (seconds: number) => Math.round(seconds * 1000);
  const inside = chapters.filter((c) => c.start < length);
  // A title is one line, and these signs mean something in such a list.
  const plain = (title: string) => title.replace(/[\s\p{Cc}]+/gu, ' ').trim().replace(/[=;#\\]/g, '\\$&');
  return `;FFMETADATA1\n${inside.map(({ start, title }, i) => `[CHAPTER]\nTIMEBASE=1/1000\nSTART=${ms(start)}\nEND=${ms(inside[i + 1]?.start ?? length)}\ntitle=${plain(title)}\n`).join('')}`;
}

/** What players show for a sound file, by the names that all of them know. The text about it is added afterwards, see comment.ts. */
const tagsOf = ({ title, show, by, number, season }: SoundNotes): string[] =>
  Object.entries({ title, album: show, artist: by, album_artist: by, track: number, disc: season, genre: 'Podcast' }).flatMap(([tag, value]) => (value ? ['-metadata', `${tag}=${value}`] : []));

export function recipe(request: ExportRequest, info: FfmpegInfo): Recipe {
  const { format, quality, transport, width, height, fps } = request;
  const alpha = transport === 'rgba';
  const input = ['-protocol_whitelist', 'pipe', '-f', 'rawvideo', '-pix_fmt', transport, ...(alpha ? [] : COLOUR), '-video_size', `${width}x${height}`, '-framerate', fps.join('/'), '-i', 'pipe:0'];
  const video = (pixels: string, ...encoder: string[]) => [...input, '-vf', `${alpha ? `${FROM_RGB},` : ''}format=${pixels},setsar=1,${TAG}`, ...encoder, ...COLOUR];
  // Exactly as long as the picture, whatever the browser sent.
  const fit = `aresample=${SAMPLE_RATE},apad,atrim=end_sample=${Math.round(seconds(request) * SAMPLE_RATE)}`;
  const sound = (...encoder: string[]) => ['-af', fit, '-ac', '2', '-ar', String(SAMPLE_RATE), ...encoder];
  const pcm = ['-c:a', quality === 'high' ? 'pcm_s24le' : 'pcm_s16le'];
  const join = (encoder: string[], ...container: string[]): Recipe['finish'] => (parts) => {
    const chapters = notesFrom(parts.chapters, parts.sound ? 2 : 1);
    return [[
      ...fromList(parts.picture), ...(parts.sound ? fromUs(parts.sound) : []), ...chapters.input, '-map', '0:v:0', ...(parts.sound ? ['-map', '1:a:0', ...sound(...encoder)] : []), '-c:v', 'copy', ...chapters.notes, ...container, parts.out,
    ]];
  };
  const keyEvery = Math.max(1, Math.round(frameRate(request) * KEY_SECONDS));
  const gop = String(keyEvery);
  const step = keyEvery * KEYS_PER_STRETCH;
  const capped = (cap: number, most = Infinity, ready = Infinity) => {
    const rate = Math.min(most, Math.round(Math.max(500_000, width * height * frameRate(request) ** 0.75 * cap)));
    return ['-maxrate', String(rate), '-bufsize', String(Math.min(ready, rate * 2))];
  };

  switch (format) {
    case 'mp4': {
      const aac = ['-c:a', 'aac', '-b:a', SOUND[quality]];
      const container = ['-movflags', '+faststart', '-f', 'mp4'];
      if (transport === 'h264') return {
        needs: {},
        // In one piece, because the next window would have to begin a stream of its own, and two of those cannot be joined without encoding them again.
        // With -framerate, ffmpeg 6 gives raw H.264 the wrong speed; -r times every frame.
        picture: { ending: 'mp4', step: request.frames, args: ['-protocol_whitelist', 'pipe', '-f', 'h264', '-r', fps.join('/'), '-i', 'pipe:0', '-c:v', 'copy', '-bsf:v', DESCRIBE, '-f', 'mp4'] },
        finish: join(aac, ...container),
      };
      if (request.codec === 'h265') {
        const [preset, crf, cap] = H265[quality];
        return {
          needs: { libx265: 'H.265' },
          picture: { ending: 'mp4', step, args: [...video('yuv420p', '-c:v', 'libx265', '-preset', preset, '-crf', String(crf), ...capped(cap), '-g', gop, '-x265-params', 'log-level=error', '-tag:v', 'hvc1'), '-f', 'mp4'] },
          // Apple devices only play H.265 with this label.
          finish: join(aac, '-tag:v', 'hvc1', ...container),
        };
      }
      const [preset, crf, cap] = H264[quality];
      const [, most, ready] = HELD.find(([blocks]) => Math.ceil(width / 16) * Math.ceil(height / 16) <= blocks)!;
      // NV12 is what x264 uses inside, so it is passed on as it is.
      return {
        needs: { libx264: 'H.264' },
        picture: { ending: 'mp4', step, args: [...video(alpha ? 'yuv420p' : 'nv12', '-c:v', 'libx264', '-preset', preset, '-crf', String(crf), ...capped(cap, most, ready), '-g', gop), '-f', 'mp4'] },
        finish: join(aac, ...container),
      };
    }
    case 'mov': {
      // This encoder is three times as fast as prores_ks. Some programs refuse files that do not name Apple as the maker.
      const encoder = ['-c:v', 'prores_aw', '-profile:v', String(alpha ? 4 : PRORES[quality]), '-vendor', 'apl0'];
      const container = ['-movflags', '+write_colr', '-f', 'mov'];
      return { needs: { prores_aw: 'ProRes' }, picture: { ending: 'mov', step, args: [...video(alpha ? 'yuva444p10le' : 'yuv422p10le', ...encoder), ...container] }, finish: join(pcm, ...container) };
    }
    case 'webm': {
      const [deadline, speed, crf] = VP9[quality];
      const encoder = ['-c:v', 'libvpx-vp9', '-deadline', deadline, '-cpu-used', String(speed), '-crf', String(crf), '-b:v', '0', '-row-mt', '1', '-tile-columns', '2', '-g', gop, ...(alpha ? ['-auto-alt-ref', '0'] : [])];
      return {
        needs: { 'libvpx-vp9': 'VP9', libopus: 'Opus' },
        picture: { ending: 'webm', step, args: [...video(alpha ? 'yuva420p' : 'yuv420p', ...encoder), '-f', 'webm'] },
        // Browsers show the transparency only when the file says that it has some, and that went away with the other notes.
        finish: join(['-c:a', 'libopus', '-b:a', SOUND[quality]], ...(alpha ? ['-metadata:s:v:0', 'alpha_mode=1'] : []), '-f', 'webm'),
      };
    }
    case 'gif': {
      const colours = quality === 'draft' ? 128 : 256;
      const dither = { draft: 'bayer:bayer_scale=5', standard: 'bayer:bayer_scale=3', high: 'sierra2_4a' }[quality];
      return {
        needs: { gif: 'GIF', ffv1: 'FFV1' },
        // Kept without loss first: a good palette can only be chosen when all frames are known.
        picture: { ending: 'nut', step, args: [...input, '-vf', `${alpha ? '' : 'scale=in_color_matrix=bt709:in_range=tv,'}format=bgra`, '-c:v', 'ffv1', '-level', '3', '-slices', '4', '-f', 'nut'] },
        finish: ({ picture, folder, out }) => [
          [...fromList(picture), '-vf', `palettegen=max_colors=${colours}:stats_mode=full:reserve_transparent=1`, '-frames:v', '1', '-f', 'image2', '-update', '1', `${folder}/palette.png`],
          [...fromList(picture), ...fromUs(`${folder}/palette.png`), '-lavfi', `paletteuse=dither=${dither}:diff_mode=rectangle:alpha_threshold=128`, '-loop', '0', '-f', 'gif', out],
        ],
      };
    }
    case 'png':
      return {
        needs: { png: 'PNG' },
        picture: { ending: 'nut', step, args: [...input, '-vf', alpha ? 'format=rgba' : 'scale=in_color_matrix=bt709:in_range=tv,format=rgb24', '-c:v', 'png', '-f', 'nut'] },
        finish: ({ picture, out }) => [[...fromList(picture), '-frames:v', '1', '-c:v', 'copy', '-f', 'image2', '-update', '1', out]],
      };
    case 'wav':
      return { needs: {}, picture: null, finish: ({ sound: wav, out }) => [[...fromUs(wav!), ...sound(...pcm), ...PLAIN, '-f', 'wav', out]] };
    case 'mp3': {
      const encoder = info.encoders.has('libmp3lame') ? 'libmp3lame' : 'libshine';
      return {
        needs: { [encoder]: 'MP3' }, picture: null,
        finish: ({ sound: wav, chapters, cover, out }) => {
          const { input: list, notes } = notesFrom(chapters, 1);
          const picture = cover ? ['-map', `${chapters ? 2 : 1}:v:0`, '-c:v', 'copy', '-disposition:v:0', 'attached_pic', '-metadata:s:v:0', 'comment=Cover (front)'] : [];
          // Of the two versions of these notes, more players understand the older one.
          const tags = request.notes ? [...tagsOf(request.notes), '-id3v2_version', '3'] : [];
          return [[...fromUs(wav!), ...list, ...(cover ? fromUs(cover) : []), '-map', '0:a:0', ...sound('-c:a', encoder, '-b:a', quality === 'high' ? '320k' : SOUND[quality]), ...notes, ...picture, ...tags, '-f', 'mp3', out]];
        },
      };
    }
  }
}
