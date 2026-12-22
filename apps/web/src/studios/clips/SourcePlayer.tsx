import type { Asset, Range } from '@cutroom/core';
import { AudioLines, Pause, Play } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { lastAtOrBelow, wordAt } from '../../editor/panels/transcript/text';
import { mediaUrl } from '../../lib/api';
import { clock } from '../../lib/format';
import { Empty, Spinner } from '../../ui';
import type { Line } from './moments';
import { attachVideo, seekStage, toggleStage, useStage } from './playback';
import css from './player.module.css';

/** The recording with a play button. `ranges` are what it plays; without them, all of it. */
export function SourcePlayer({ asset, ranges = null, children }: { asset: Asset; ranges?: Range[] | null; children?: ReactNode }) {
  const video = useRef<HTMLVideoElement>(null);
  const playing = useStage((s) => s.playing);
  const waiting = useStage((s) => s.waiting);
  const [broken, setBroken] = useState(false);
  const url = mediaUrl(asset, 'proxy') ?? mediaUrl(asset, 'original');

  useEffect(() => {
    setBroken(false);
    if (video.current) return attachVideo(video.current);
  }, [url]);

  if (!url) return <div className={css.player}><Empty icon={<Spinner size={18} />} title="This file is still being prepared.">You can go on as soon as a playable copy is ready.</Empty></div>;
  return (
    <div className={css.player} data-sound={asset.kind === 'audio' || undefined}>
      <video ref={video} key={url} src={url} poster={asset.files.poster} preload="auto" playsInline onError={() => setBroken(true)} />
      {asset.kind === 'audio' && <AudioLines size={40} strokeWidth={1.2} className={css.sound} />}
      {broken ? (
        <div className={css.broken}><Empty title="This browser cannot play the file.">{asset.status === 'processing' ? 'A playable copy is being made. It appears here by itself.' : 'Import it again, or convert it to MP4 first.'}</Empty></div>
      ) : (
        <button type="button" className={css.surface} aria-label={playing ? 'Pause' : 'Play'} data-playing={playing || undefined} onClick={() => toggleStage(ranges)}>
          <span>{waiting ? <Spinner size={18} /> : playing ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}</span>
        </button>
      )}
      {children}
    </div>
  );
}

/** What is being said, one sentence at a time, with the spoken word lit. */
export function RunningWords({ lines, words }: { lines: Line[]; words: { text: string; start: number; end: number }[] }) {
  const at = useStage((s) => wordAt(words, s.time));
  const line = useStage((s) => Math.max(0, lastAtOrBelow(lines, s.time + 0.05, (l) => l.start)));
  const shown = useMemo(() => {
    const now = lines[line];
    if (!now) return [];
    const first = lastAtOrBelow(words, now.start - 1e-3, (w) => w.start) + 1;
    return words.slice(first, first + now.words).map((w, i) => ({ text: w.text, position: first + i }));
  }, [lines, words, line]);
  // Only as much as fits on two lines: the part around the voice.
  const from = Math.max(0, Math.min(shown.length - 18, shown.findIndex((w) => w.position === at) - 9));
  return (
    <p className={css.running} aria-hidden>
      {from > 0 && '… '}
      {shown.slice(from, from + 18).map((w) => <span key={w.position} data-on={w.position === at || undefined}>{w.text} </span>)}
      {from + 18 < shown.length && '…'}
    </p>
  );
}

/** Where the voice is, for a row of buttons. */
export function StageTime({ of }: { of: number }) {
  const time = useStage((s) => Math.floor(s.time));
  return <span className={css.time}>{clock(time)} <small>/ {clock(of)}</small></span>;
}

export { seekStage };
