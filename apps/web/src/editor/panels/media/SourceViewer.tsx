/** Watching a file before it goes on the timeline, and choosing which part of it to use. */
import { exactFps, timecode, type Asset } from '@cutroom/core';
import { ArrowRightToLine, Film, Layers, Maximize2, Pause, Play, Replace, Volume2, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { cx } from '../../../lib/format';
import { comboOf } from '../../../lib/shortcuts';
import { getSequence, run, runTogether, select } from '../../../state/project';
import { currentSeconds, pause, seekSeconds, useTransport } from '../../../state/transport';
import { Button, IconButton, NumberField, Segmented, Spinner, Tip } from '../../../ui';
import css from './media.module.css';
import { NO_MARKS, mark, placeRange, type Marks } from './source';
import { setMedia, useMedia } from './store';
import { Strip } from './Strip';

type Part = 'both' | 'picture' | 'sound';
type Mode = 'insert' | 'overwrite' | 'top';

/** Where each file was left, so that looking at it larger or coming back to it goes on from there. */
const places = new Map<string, number>();
/** While the library has the keyboard, keys that mean nothing there work the open viewer. False when they mean nothing here either. */
export const controls = { key: (_combo: string): boolean => false };

/** Seconds a picture is held when nothing on the timeline says otherwise. */
const HOLD = 3;

export function SourceViewer({ asset, large = false, onClose }: { asset: Asset; large?: boolean; onClose: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const [part, setPart] = useState<Part>('both');
  const [hold, setHold] = useState(HOLD);
  const still = asset.kind === 'image';
  const duration = still ? hold : asset.duration;
  const fps = exactFps(asset.fps || getSequence().fps);
  const marks = useMedia((s) => s.marks[asset.id]) ?? NO_MARKS;
  const setMarks = useCallback((next: Marks) => setMedia((s) => ({ marks: { ...s.marks, [asset.id]: next } })), [asset.id]);
  const deck = useDeck(asset);
  const { time, seek, go, speed } = deck;
  const heard = asset.kind === 'audio' || part === 'sound';

  useEffect(() => {
    if (large) root.current?.focus();
  }, [large]);

  const place = (mode: Mode) => {
    const seq = getSequence();
    const rate = exactFps(seq.fps);
    const line = { in: seq.inPoint === null ? null : seq.inPoint / rate, out: seq.outPoint === null ? null : seq.outPoint / rate };
    const { at, from, to } = placeRange({ ...(still ? NO_MARKS : marks), duration }, { ...line, playhead: currentSeconds() });
    const above = mode === 'top' && !heard ? { role: asset.role === 'logo' || asset.role === 'cutout' ? ('overlay' as const) : ('broll' as const) } : {};
    let made: { clipId: string; end: number } | null = null;
    runTogether(mode === 'insert' ? 'Insert' : mode === 'overwrite' ? 'Overwrite' : heard ? 'Add sound' : 'Add on top', (o) => {
      made = run('add_clip', { assetId: asset.id, at, ...(still ? { duration: line.in !== null && line.out !== null ? line.out - line.in : hold } : { from, to }), mode: mode === 'top' ? 'place' : mode, part: asset.kind === 'video' ? part : 'both', ...above }, o).output;
      // The marks have done their job. Left there, they would send the next clip to the same place.
      if (line.in !== null || line.out !== null) run('set_range', { in: null, out: null }, o);
    });
    const done = made as { clipId: string; end: number } | null;
    if (!done) return;
    select([done.clipId]);
    seekSeconds(done.end);
  };

  /** The picture on screen belongs to the part on both ends, so the end lies one frame behind it. */
  const setMark = (edge: 'in' | 'out') => {
    const frame = Math.floor(time * fps + 0.01);
    if (!still) setMarks(mark(marks, edge, Math.min(duration, (edge === 'in' ? frame : frame + 1) / fps)));
  };
  const keys: Record<string, () => void> = {
    space: deck.toggle, k: () => go(0), l: () => go(speed > 0 ? Math.min(8, speed * 2) : 1), j: () => go(speed < 0 ? Math.max(-8, speed * 2) : -1),
    left: () => seek(time - 1 / fps), right: () => seek(time + 1 / fps), 'shift+left': () => seek(time - 10 / fps), 'shift+right': () => seek(time + 10 / fps),
    up: () => seek(nextStop(asset, marks, time, -1)), down: () => seek(nextStop(asset, marks, time, 1)), home: () => seek(0), end: () => seek(duration),
    i: () => setMark('in'), o: () => setMark('out'), 'shift+i': () => seek(marks.in ?? 0), 'shift+o': () => seek((marks.out ?? duration) - 1 / fps), 'shift+x': () => setMarks(NO_MARKS),
    ',': () => place('insert'), '.': () => place('overwrite'),
  };
  const press = useRef((_combo: string): boolean => false);
  press.current = (combo) => {
    keys[combo]?.();
    return combo in keys;
  };
  useEffect(() => {
    controls.key = (combo) => press.current(combo);
    return () => {
      controls.key = () => false;
    };
  }, []);
  const onKeyDown = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement;
    const combo = comboOf(event.nativeEvent);
    if (target.closest('input') || (target !== root.current && target.closest('button') && (combo === 'space' || combo === 'enter')) || !press.current(combo)) return;
    event.preventDefault();
    event.stopPropagation();
  };

  const length = (marks.out ?? duration) - (marks.in ?? 0);
  const print = (seconds: number) => timecode(Math.round(seconds * fps), fps).slice(duration < 3600 ? 3 : 0);
  const marked = marks.in !== null || marks.out !== null;
  return (
    <div
      ref={root}
      className={cx(css.viewer, large && css.large)}
      tabIndex={0}
      role="group"
      aria-label={`Source viewer: ${asset.name}`}
      onKeyDown={onKeyDown}
      // Pressing a button must not take the keys away from the viewer.
      onMouseDown={(e) => {
        if ((e.target as HTMLElement).closest('input')) return;
        if ((e.target as HTMLElement).closest('button')) e.preventDefault();
        root.current?.focus();
      }}
    >
      {!large && (
        <div className={css.viewerHead}>
          <b title={asset.name}>{asset.name}</b>
          <IconButton size="sm" label="Show it larger" icon={<Maximize2 size={13} />} onClick={() => setMedia({ large: true })} />
          <IconButton size="sm" label="Close the source viewer" icon={<X size={14} />} onClick={onClose} />
        </div>
      )}
      <Stage asset={asset} deck={deck} />
      {still ? (
        <div className={css.transport}>
          <span>Show it for</span>
          <NumberField label="Seconds to show the picture" value={hold} min={0.1} max={600} step={0.1} unit="s" onChange={setHold} />
        </div>
      ) : (
        <>
          <Strip asset={asset} time={time} marks={marks} large={large} onSeek={seek} onMarks={setMarks} />
          <div className={css.transport}>
            <IconButton size="sm" label={speed ? 'Pause' : 'Play'} shortcut="space" icon={speed ? <Pause size={14} /> : <Play size={14} />} onClick={deck.toggle} />
            <span className={css.time}>{print(time)}{Math.abs(speed) > 1 || speed < 0 ? <small>{speed}×</small> : null}</span>
            <span className={css.push} />
            {marked && <span className={css.range} title={`${print(marks.in ?? 0)} to ${print(marks.out ?? duration)}`}>{length.toFixed(length < 10 ? 2 : 1)} s</span>}
            <Tip label="Start the part here" shortcut="i"><button type="button" className={css.markButton} data-on={marks.in !== null || undefined} aria-label="Mark in" onClick={() => setMark('in')}>In</button></Tip>
            <Tip label="End the part here" shortcut="o"><button type="button" className={css.markButton} data-on={marks.out !== null || undefined} aria-label="Mark out" onClick={() => setMark('out')}>Out</button></Tip>
            {marked && <IconButton size="sm" label="Use the whole file" shortcut="shift+x" icon={<X size={13} />} onClick={() => setMarks(NO_MARKS)} />}
          </div>
        </>
      )}
      <div className={css.place}>
        {asset.kind === 'video' && asset.hasAudio && (
          <Segmented
            className={css.parts}
            label="What to use of it"
            value={part}
            onChange={setPart}
            options={[
              { value: 'both', label: large ? 'Picture and sound' : <span className={css.pairIcon}><Film size={13} /><Volume2 size={13} /></span>, title: 'Picture and sound' },
              { value: 'picture', label: large ? 'Picture only' : <Film size={13} />, title: 'Picture only' },
              { value: 'sound', label: large ? 'Sound only' : <Volume2 size={13} />, title: 'Sound only' },
            ]}
          />
        )}
        <Tip label="Put it at the playhead and push everything later along" shortcut=","><Button size="sm" icon={<ArrowRightToLine size={13} />} onClick={() => place('insert')}>Insert</Button></Tip>
        <Tip label="Put it at the playhead, over what is there" shortcut="."><Button size="sm" icon={<Replace size={13} />} onClick={() => place('overwrite')}>Overwrite</Button></Tip>
        <Tip label={heard ? 'Put it at the playhead on a free sound track' : 'Put it at the playhead on a track above, over the picture'}><Button size="sm" icon={<Layers size={13} />} onClick={() => place('top')}>{heard ? 'Add' : 'On top'}</Button></Tip>
      </div>
    </div>
  );
}

/** The next mark, shot change or end in a direction. */
function nextStop(asset: Asset, marks: Marks, time: number, direction: 1 | -1): number {
  const stops = [0, asset.duration, ...(asset.scenes ?? []), ...[marks.in, marks.out].filter((m) => m !== null)].sort((a, b) => a - b);
  return direction > 0 ? (stops.find((s) => s > time + 0.02) ?? asset.duration) : (stops.findLast((s) => s < time - 0.02) ?? 0);
}

// ---------------------------------------------------------------------------------------------------------------------
// Playing

/** Proxies carry no sound; it plays from its own file beside them. */
const sources = ({ files }: Asset) => {
  const picture = files.proxy ?? files.mezzanine ?? files.original;
  return { picture, sound: files.audio && picture !== files.original ? files.audio : undefined };
};

function useDeck(asset: Asset) {
  const picture = useRef<HTMLVideoElement & HTMLAudioElement>(null);
  const sound = useRef<HTMLAudioElement>(null);
  const [time, setTime] = useState(() => places.get(asset.id) ?? 0);
  /** 1 plays, 2 plays twice as fast, -1 runs backwards, 0 stands still. */
  const [speed, setSpeed] = useState(0);
  const [failed, setFailed] = useState(false);
  /** Where to go once the picture has arrived where it is going now. Asking for more meanwhile would only slow it down. */
  const next = useRef<number | null>(null);
  const now = useRef(time);
  const { duration } = asset;

  const show = useCallback((at: number) => {
    now.current = at;
    places.set(asset.id, at);
    setTime(at);
  }, [asset.id]);

  const seek = useCallback((to: number) => {
    const at = Math.min(duration, Math.max(0, to));
    show(at);
    const element = picture.current;
    if (!element) return;
    if (element.seeking) next.current = at;
    else element.currentTime = at;
    if (sound.current) sound.current.currentTime = at;
  }, [duration, show]);

  const go = useCallback((wanted: number) => {
    const element = picture.current;
    if (!element) return;
    setSpeed(wanted);
    if (wanted <= 0) {
      element.pause();
      sound.current?.pause();
      return;
    }
    pause();
    if (now.current >= duration - 0.05) seek(useMedia.getState().marks[asset.id]?.in ?? 0);
    for (const one of [element, sound.current]) {
      if (!one) continue;
      one.playbackRate = wanted;
      one.play().catch((error: Error) => {
        // Pausing while it still starts is not a failure.
        if (error.name !== 'AbortError') setSpeed(0);
      });
    }
  }, [asset.id, duration, seek]);

  useEffect(() => {
    if (!speed) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function step(at) {
      const element = picture.current;
      if (element && speed > 0) {
        if (!element.seeking) show(Math.min(duration, element.currentTime));
        const beside = sound.current;
        if (beside && !beside.seeking && Math.abs(beside.currentTime - element.currentTime) > 0.08) beside.currentTime = element.currentTime;
      } else if (element) {
        const back = Math.max(0, now.current + ((at - last) / 1000) * speed);
        show(back);
        if (!element.seeking) element.currentTime = back;
        if (!back) setSpeed(0);
      }
      last = at;
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [speed, duration, show]);

  // One thing plays at a time.
  const lineRuns = useTransport((s) => s.playing);
  useEffect(() => {
    if (lineRuns) go(0);
  }, [lineRuns, go]);

  const toggle = useCallback(() => go(speed ? 0 : 1), [go, speed]);

  return useMemo(() => ({
    time, speed, seek, go, toggle, failed, sound,
    element: {
      ref: picture,
      onLoadedMetadata: () => { if (picture.current && now.current) picture.current.currentTime = now.current; },
      onSeeked: () => {
        if (next.current === null || !picture.current) return;
        picture.current.currentTime = next.current;
        next.current = null;
      },
      onEnded: () => { setSpeed(0); show(duration); },
      onError: () => setFailed(true),
    },
  }), [time, speed, seek, go, toggle, failed, duration, show]);
}

function Stage({ asset, deck }: { asset: Asset; deck: ReturnType<typeof useDeck> }) {
  const { picture, sound } = sources(asset);
  const { element, toggle, speed, failed } = deck;
  if (asset.kind === 'image') return <div className={css.stage}><img src={asset.files.original} alt={asset.name} draggable={false} /></div>;
  const waiting = !picture || (failed && asset.status !== 'ready');
  return (
    <div className={css.stage} data-sound={asset.kind === 'audio' || undefined} onClick={toggle}>
      {picture && !failed && (asset.kind === 'audio' ? <audio src={asset.files.audio ?? picture} preload="auto" {...element} /> : <video src={picture} preload="auto" playsInline muted={Boolean(sound)} poster={asset.files.poster} {...element} />)}
      {sound && asset.kind === 'video' && <audio ref={deck.sound} src={sound} preload="auto" />}
      {asset.kind === 'audio' && <Volume2 size={26} />}
      {waiting ? <p><Spinner /> Still being prepared…</p> : failed && <p>This file cannot be played here. It can still go on the timeline.</p>}
      {!speed && !waiting && !failed && <i aria-hidden><Play size={18} fill="currentColor" /></i>}
    </div>
  );
}
