import { endingOf, showsOn, type Asset } from '@cutroom/core';
import { CircleAlert, FileText, FileType, Palette, Unplug, Volume2 } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { clock, cx } from '../lib/format';
import { usePeaks, useSheet } from '../lib/media';
import { useApp } from '../state/app';
import { Spinner } from '../ui';
import css from './kit.module.css';

export interface ThumbProps {
  asset: Asset | undefined;
  className?: string | undefined;
  /** Moving the pointer across a video plays through it. */
  scrub?: boolean;
  /** Seconds into the video to show while nobody points at it, for a moment or a clip. The import of the file is then not shown here. Left out: the poster. */
  at?: number;
  /** Length in the corner. */
  badge?: boolean;
  /** Left out: a see-through picture is shown whole, because it is mostly a logo or a thing cut out. Others fill the box. */
  fit?: 'cover' | 'contain';
  children?: ReactNode;
}

/** Any piece of media as a small picture: a frame, a waveform, or what is wrong with it. Fills the box it is put in. */
export function Thumb({ asset, className, scrub = true, at, badge = true, fit = asset?.kind === 'image' && asset.hasAlpha ? 'contain' : 'cover', children }: ThumbProps) {
  const [time, setTime] = useState<number | null>(null);
  const shown = time ?? at ?? null;
  const isVideo = asset?.kind === 'video';
  const move = (event: PointerEvent) => {
    if (!asset || !isVideo || !scrub || !asset.thumbs) return;
    const box = event.currentTarget.getBoundingClientRect();
    setTime(Math.min(0.999, Math.max(0, (event.clientX - box.left) / box.width)) * asset.duration);
  };
  const poster = asset && (asset.files.poster ?? (asset.kind === 'image' ? asset.files.original : undefined));
  return (
    <span className={cx(css.thumb, asset?.hasAlpha && css.checker, className)} data-fit={fit} data-light={(asset && isDark(asset)) || undefined} onPointerMove={move} onPointerLeave={() => setTime(null)}>
      {!asset ? null : asset.kind === 'audio' ? <Wave asset={asset} /> : asset.kind === 'lut' ? <Palette /> : asset.kind === 'font' ? <FileType /> : asset.kind === 'document' ? <Paper asset={asset} named={badge} /> : poster ? <img src={poster} alt="" draggable={false} loading="lazy" /> : null}
      {asset && isVideo && shown !== null && <Frame asset={asset} time={shown} fit={fit} />}
      {asset && !(poster && at !== undefined && isBusy(asset)) && <State asset={asset} />}
      {badge && asset && asset.duration > 0 && asset.status === 'ready' && <small className={css.length}>{time === null ? clock(asset.duration) : clock(time)}</small>}
      {time !== null && asset && <i className={css.scrubLine} style={{ left: `${(time / asset.duration) * 100}%` }} />}
      {children}
    </span>
  );
}

/** The squares behind a see-through picture are dark, as everything here is. A dark logo cannot be seen on them. */
const isDark = ({ hasAlpha, tones }: Asset): boolean => Boolean(hasAlpha && tones && showsOn(tones, '#1b1c20') < 0.5);

/** What kind of document it is says more than a picture of its first page, which is as grey as every other. */
const Paper = ({ asset, named }: { asset: Asset; named: boolean }) => <span className={css.document}><FileText />{named && <small>{endingOf(asset).toUpperCase()}</small>}</span>;

const isBusy = (asset: Asset): boolean => asset.status === 'processing' || asset.status === 'uploading';

function State({ asset }: { asset: Asset }) {
  const working = isBusy(asset);
  const progress = useApp((s) => (working ? (Object.values(s.jobs).find((j) => j.assetId === asset.id && j.status === 'running')?.progress ?? null) : null));
  if (asset.status === 'ready') return null;
  if (working) return <span className={css.state}><Spinner size={16} />{progress !== null && <small>{Math.round(progress * 100)}%</small>}</span>;
  return <span className={css.state} data-bad title={asset.error}>{asset.status === 'offline' ? <Unplug size={16} /> : <CircleAlert size={16} />}<small>{asset.status === 'offline' ? 'File missing' : 'Failed'}</small></span>;
}

/** One picture out of the thumbnail sheet. */
function Frame({ asset, time, fit }: { asset: Asset; time: number; fit: 'cover' | 'contain' }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const sheet = useSheet(asset);
  const { thumbs } = asset;
  const index = thumbs ? Math.min(thumbs.count - 1, Math.floor(time / thumbs.interval)) : 0;
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !sheet || !thumbs) return;
    const ratio = Math.min(2, devicePixelRatio);
    const w = (canvas.width = Math.round(canvas.clientWidth * ratio));
    const h = (canvas.height = Math.round(canvas.clientHeight * ratio));
    const scale = (fit === 'cover' ? Math.max : Math.min)(w / thumbs.width, h / thumbs.height);
    const dw = thumbs.width * scale;
    const dh = thumbs.height * scale;
    canvas.getContext('2d')!.drawImage(sheet, (index % thumbs.cols) * thumbs.width, Math.floor(index / thumbs.cols) * thumbs.height, thumbs.width, thumbs.height, (w - dw) / 2, (h - dh) / 2, dw, dh);
  }, [sheet, thumbs, index, fit]);
  return sheet && thumbs ? <canvas ref={ref} /> : null;
}

function Wave({ asset }: { asset: Asset }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const peaks = usePeaks(asset);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !peaks) return;
    const ratio = Math.min(2, devicePixelRatio);
    const w = (canvas.width = Math.round(canvas.clientWidth * ratio));
    const h = (canvas.height = Math.round(canvas.clientHeight * ratio));
    const g = canvas.getContext('2d')!;
    g.fillStyle = getComputedStyle(canvas).color;
    const bar = 2 * ratio;
    const step = bar * 1.5;
    const perPixel = peaks.data.length / w;
    for (let x = 0; x < w; x += step) {
      let peak = 0;
      for (let i = Math.floor(x * perPixel); i < (x + step) * perPixel && i < peaks.data.length; i++) peak = Math.max(peak, peaks.data[i]!);
      const tall = Math.max(ratio, (peak / 255) * h * 0.8);
      g.fillRect(x, (h - tall) / 2, bar, tall);
    }
  }, [peaks]);
  return peaks ? <canvas ref={ref} className={css.wave} /> : <Volume2 />;
}
