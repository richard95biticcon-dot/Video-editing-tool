import { SILENCE_DB, evenedAt, exactFps, momentIn, roundOf, sampleKeyframes, sourceSpan, sourceTimeAt, type Asset, type Clip, type Sequence, type Track } from '@cutroom/core';
import { memo, useEffect, useRef } from 'react';
import { usePeaks, useSheet } from '../../lib/media';
import { getProject, useProject } from '../../state/project';
import { beatDots, type BeatDot } from './geometry';

interface Props {
  clip: Clip;
  asset: Asset;
  fps: number;
  /** Pixels per frame. */
  ppf: number;
  height: number;
  /** Visible part of the clip in its own pixels. Only this much is drawn, however long the clip is. */
  from: number;
  to: number;
}

/** Filmstrip and waveform. Both follow speed changes, ramps, reversing and fades, because they ask core for each source time. */
export const ClipPicture = memo(function ClipPicture({ clip, asset, fps, ppf, height, from, to }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const sheet = useSheet(clip.kind === 'audio' ? undefined : asset);
  const peaks = usePeaks(asset.hasAudio ? asset : undefined);
  const width = Math.max(1, Math.round(to - from));

  useEffect(() => {
    const element = canvas.current;
    const ctx = element?.getContext('2d');
    if (!element || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    element.width = Math.round(width * dpr);
    element.height = Math.round(height * dpr);
    ctx.scale(dpr, dpr);
    const picture = clip.kind !== 'audio';
    const sound = peaks && !clip.audio.muted && clip.speed !== 0;
    const waveHeight = picture ? Math.min(18, height * 0.34) : height;
    if (picture && sheet) drawFilm(ctx, sheet, height);
    if (sound) drawWave(ctx, height - waveHeight, waveHeight, picture);
    if (!picture && asset.beats?.length) drawBeats(ctx, beatDots(clip, asset, fps, ppf).map(({ x, one }) => ({ x: x - from, one })), width, height);

    function drawFilm(c: CanvasRenderingContext2D, image: ImageBitmap, h: number): void {
      const cell = asset.thumbs ?? { cols: 1, rows: 1, count: 1, interval: Infinity, width: image.width, height: image.height };
      const w = Math.max(12, (cell.width / cell.height) * h);
      for (let i = Math.floor(from / w); i * w < to; i++) {
        const time = asset.thumbs ? momentIn(asset, sourceTimeAt(clip, Math.min(clip.duration - 1, (i * w) / ppf), fps)) : 0;
        const index = Math.min(cell.count - 1, Math.max(0, Math.round(time / cell.interval) || 0));
        c.drawImage(image, (index % cell.cols) * cell.width, Math.floor(index / cell.cols) * cell.height, cell.width, cell.height, i * w - from, 0, w, h);
      }
      c.fillStyle = 'rgb(12 14 20 / 0.25)';
      c.fillRect(0, 0, width, h);
    }

    function drawWave(c: CanvasRenderingContext2D, top: number, h: number, overPicture: boolean): void {
      if (!peaks) return;
      const perSecond = peaks.sampleRate / peaks.bucket;
      const { assets } = getProject();
      const drawn = clip.keyframes['audio.volume'];
      const gain = (db: number): number => (db <= SILENCE_DB ? 0 : 10 ** (db / 20));
      const flat = gain(clip.audio.volume);
      if (overPicture) {
        c.fillStyle = 'rgb(8 10 14 / 0.62)';
        c.fillRect(0, top, width, h);
      }
      c.fillStyle = overPicture ? 'rgb(140 225 190 / 0.95)' : 'rgb(255 255 255 / 0.62)';
      const middle = overPicture ? top + h : top + h / 2;
      const reach = overPicture ? h - 1 : h / 2 - 1;
      const round = roundOf(asset, clip)?.round ?? Infinity;
      let last = sourceTimeAt(clip, from / ppf, fps);
      for (let x = 0; x < width; x++) {
        const frame = (from + x + 1) / ppf;
        const now = sourceTimeAt(clip, frame, fps);
        const [early, late] = [Math.min(last, now), Math.max(last, now)];
        const at = momentIn(asset, early, clip);
        const a = Math.floor(at * perSecond);
        const b = Math.max(a + 1, Math.ceil((at + late - early) * perSecond));
        last = now;
        // A line where a sound begins again, as long as there is room between two of them.
        if (Math.floor(early / round) !== Math.floor(late / round) && round > 8 * (late - early)) c.fillRect(x, top, 1, h);
        let peak = 0;
        for (let i = Math.max(0, a); i < b && i < peaks.data.length; i++) if (peaks.data[i]! > peak) peak = peaks.data[i]!;
        const fade = Math.min(1, clip.audio.fadeIn ? frame / clip.audio.fadeIn : 1, clip.audio.fadeOut ? (clip.duration - frame) / clip.audio.fadeOut : 1);
        const even = 10 ** (evenedAt(assets, clip, at) / 20);
        const volume = drawn?.length ? gain(sampleKeyframes(drawn, frame, clip.audio.volume)) : flat;
        // Stored on a square-root scale; gain works on amplitude, so its square root applies here.
        const size = Math.min(1, (peak / 255) * Math.sqrt(volume * even * Math.max(0, fade))) * reach;
        if (overPicture) c.fillRect(x, middle - size, 1, size);
        else c.fillRect(x, middle - size, 1, Math.max(1, size * 2));
      }
    }
  }, [clip, asset, fps, ppf, height, from, to, width, sheet, peaks]);

  return <canvas ref={canvas} aria-hidden style={{ position: 'absolute', left: from, top: 0, width, height }} />;
});

/** Pixels from the lower edge of a song to its beats. */
const BEAT = 4;

/** The beats of a song as dots along its lower edge, larger ones where a bar begins. */
export function drawBeats(c: CanvasRenderingContext2D, dots: readonly BeatDot[], width: number, height: number): void {
  c.fillStyle = 'rgb(8 10 14 / 0.4)';
  c.fillRect(0, height - 2 * BEAT, width, 2 * BEAT);
  c.fillStyle = 'rgb(255 255 255 / 0.95)';
  for (const { x, one } of dots) {
    if (x < -BEAT || x > width + BEAT) continue;
    c.beginPath();
    c.arc(x, height - BEAT, one ? 2.4 : 1.2, 0, 2 * Math.PI);
    c.fill();
  }
}

/** The track of a timeline that shows best what it is about: its story, else the lowest one with footage. */
export const storyOf = ({ tracks }: Sequence): Track | undefined => {
  const filmed = tracks.filter((t) => t.kind === 'video' && !t.hidden && t.clips.some((c) => c.assetId));
  return filmed.find((t) => t.role === 'main') ?? filmed[0];
};

/** Pixels. Shorter pieces of a nested timeline are left out: nobody would recognise anything in them. */
const PIECE = 12;

/** What a nested timeline shows, on the clip that holds it. Where that one changes its speed on the way, its pictures stand at about the right places. */
export const NestedPicture = memo(function NestedPicture({ clip, story, rate, fps, ppf, height, from, to }: Omit<Props, 'asset'> & { story: Track; /** Frame rate of the nested timeline. */ rate: number }) {
  const assets = useProject((p) => p.assets);
  const perFrame = (ppf * clip.duration) / (sourceSpan(clip, fps) * exactFps(rate));
  return story.clips.map((c) => {
    const asset = assets[c.assetId ?? ''];
    const [left, width] = [(c.start - clip.sourceIn * exactFps(rate)) * perFrame, c.duration * perFrame];
    const [a, b] = [Math.max(0, Math.round(from - left)), Math.round(Math.min(width, to - left))];
    if (!asset || asset.status === 'offline' || asset.status === 'error' || !(width >= PIECE) || b <= a) return null;
    return <div key={c.id} style={{ position: 'absolute', left, top: 0, width, height, overflow: 'hidden' }}><ClipPicture clip={c} asset={asset} fps={rate} ppf={perFrame} height={height} from={a} to={b} /></div>;
  });
});

/** Where a level sits on a clip that is `height` tall: 0 dB at a third from the top, silence at the bottom. */
export function levelToY(db: number, height: number): number {
  const amount = db <= SILENCE_DB ? 0 : Math.sqrt(10 ** (db / 20));
  const top = Math.sqrt(10 ** (12 / 20));
  return height - (amount / top) * (height - 4) - 2;
}

export function yToLevel(y: number, height: number): number {
  const top = Math.sqrt(10 ** (12 / 20));
  const amount = ((height - 2 - y) / (height - 4)) * top;
  if (amount <= 0.03) return SILENCE_DB;
  return Math.min(12, Math.max(SILENCE_DB, 20 * Math.log10(amount ** 2)));
}

export const frameSeconds = (frames: number, fps: number): number => frames / exactFps(fps);
