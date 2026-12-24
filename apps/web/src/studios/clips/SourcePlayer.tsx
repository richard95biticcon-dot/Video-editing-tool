import type { Asset, CutShot, Range } from '@cutroom/core';
import { AudioLines, Pause, Play } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { lastAtOrBelow, placeText, wordAt } from '../../editor/panels/transcript/text';
import { mediaUrl } from '../../lib/api';
import { clock } from '../../lib/format';
import { useProject } from '../../state/project';
import { Empty, Spinner } from '../../ui';
import { secondOf, shotAt, useCutOf } from './cuts';
import type { Line } from './moments';
import { attachVideo, holds, seekStage, toggleStage, useStage } from './playback';
import css from './player.module.css';

/** Seconds before a camera comes on at which it is brought to its place, and how far it may be off while it plays. */
const [AHEAD, OFF] = [3, 0.12];

/** The cameras of a finished cut, over the recording whose sound plays: always the one that is on at that moment, in step with it. */
function Cameras({ shots, name }: { shots: CutShot[]; name: string }) {
  const assets = useProject((p) => p.assets);
  const films = useMemo(() => [...new Set(shots.map((s) => s.assetId))].flatMap((id) => assets[id] ?? []), [shots, assets]);
  const box = useRef<HTMLDivElement>(null);
  const on = useStage((s) => shotAt(shots, s.time)?.assetId ?? null);
  useEffect(() => {
    const videos = [...box.current!.querySelectorAll('video')];
    const follow = () => {
      const { time, playing } = useStage.getState();
      const now = shotAt(shots, time);
      for (const video of videos) {
        const mine = now?.assetId === video.dataset.film;
        const next = mine ? now : shots.find((s) => s.assetId === video.dataset.film && s.start > time && s.start < time + AHEAD);
        if (playing && mine) {
          if (video.paused) void video.play().catch(() => {});
        } else if (!video.paused) video.pause();
        if (!next || video.seeking) continue;
        const wanted = mine ? secondOf(next, time) : next.at;
        if (Math.abs(video.currentTime - wanted) > (playing && mine ? OFF : 0.02)) video.currentTime = wanted;
      }
    };
    follow();
    // A place that was asked for during a jump is looked up once the jump is over.
    for (const video of videos) video.addEventListener('seeked', follow);
    const stop = useStage.subscribe(follow);
    return () => {
      stop();
      for (const video of videos) video.removeEventListener('seeked', follow);
    };
  }, [shots, films]);
  return (
    <div ref={box} className={css.cameras}>
      {films.map((film) => {
        const src = mediaUrl(film, 'proxy') ?? mediaUrl(film, 'original') ?? undefined;
        const hidden = film.id !== on;
        return film.kind === 'image' ? <img key={film.id} src={src} alt="" hidden={hidden} /> : <video key={film.id} data-film={film.id} src={src} preload="auto" muted playsInline hidden={hidden} />;
      })}
      {!on && <p>Not in "{name}"</p>}
    </div>
  );
}

/** The recording with a play button, or what a finished cut shows of it. `ranges` are what it plays; without them, all there is. */
export function SourcePlayer({ asset, ranges, children }: { asset: Asset; ranges?: Range[]; children?: ReactNode }) {
  const video = useRef<HTMLVideoElement>(null);
  const playing = useStage((s) => s.playing);
  const waiting = useStage((s) => s.waiting);
  const [broken, setBroken] = useState(false);
  const cut = useCutOf(asset);
  const url = mediaUrl(asset, 'proxy') ?? mediaUrl(asset, 'original');

  useEffect(() => {
    setBroken(false);
    if (video.current) return attachVideo(video.current);
  }, [url]);
  // The recording begins before its cut does, as somebody starts it before the talk.
  useEffect(() => {
    if (cut?.toPlay[0] && !cut.toPlay.some((r) => holds(r, useStage.getState().time))) seekStage(cut.toPlay[0].start);
  }, [cut?.seq.id, url]);

  if (!url) return <div className={css.player}><Empty icon={<Spinner size={18} />} title="This file is still being prepared.">You can go on as soon as a playable copy is ready.</Empty></div>;
  return (
    <div className={css.player} data-sound={asset.kind === 'audio' || undefined}>
      <video ref={video} key={url} src={url} poster={asset.files.poster} preload="auto" playsInline onError={() => setBroken(true)} />
      {asset.kind === 'audio' && !cut?.shots.length && <AudioLines size={40} strokeWidth={1.2} className={css.sound} />}
      {cut && cut.shots.length > 0 && <Cameras shots={cut.shots} name={cut.seq.name} />}
      {broken ? (
        <div className={css.broken}><Empty title="This browser cannot play the file.">{asset.status === 'processing' ? 'A playable copy is being made. It appears here by itself.' : 'Import it again, or convert it to MP4 first.'}</Empty></div>
      ) : (
        <button type="button" className={css.surface} aria-label={playing ? 'Pause' : 'Play'} data-playing={playing || undefined} onClick={() => toggleStage(ranges ?? cut?.toPlay)}>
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
  return <span className={css.time}>{placeText(time)} <small>/ {clock(of)}</small></span>;
}
