/** Watching a file before it goes on the timeline, and choosing which part of it to use. */
import { exactFps, timecode, type Asset } from '@cutroom/core';
import { ArrowRightToLine, BookmarkPlus, Film, GripVertical, Layers, ListEnd, LocateFixed, Maximize2, MoreHorizontal, Pause, Play, Replace, StretchHorizontal, Volume2, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent, type ReactNode, type SyntheticEvent } from 'react';
import { actionAt } from '../../../keys/store';
import { endDrag, startDrag } from '../../../lib/drag';
import { clock, cx } from '../../../lib/format';
import { comboOf, withKeys } from '../../../lib/shortcuts';
import { toast } from '../../../state/app';
import { getSequence, run, runTogether, select, useProjectStore, useSequence } from '../../../state/project';
import { currentSeconds, pause, seekSeconds, useTransport } from '../../../state/transport';
import { Button, IconButton, Menu, NumberField, Segmented, Spinner, Tip } from '../../../ui';
import { fitInto, matchBack } from '../../sourceLink';
import { fitWords, slotFor, type Slot } from '../../where';
import css from './media.module.css';
import { NO_MARKS, mark, placeRange, type Marks } from './source';
import { places, setMedia, useMedia } from './store';
import { Strip } from './Strip';
import { Subclips } from './Subclips';

type Part = 'both' | 'picture' | 'sound';
type Mode = 'insert' | 'overwrite' | 'top' | 'append';
const TITLES: Record<Mode, string> = { insert: 'Insert', overwrite: 'Overwrite', top: 'Add on top', append: 'Add at the end' };

/**
 * The open viewer for others: `act` does an action of keys/catalog.ts, for the command search. While the library has the
 * keyboard, `key` is offered what means nothing there. Both answer false when it means nothing here either.
 */
export const controls = { act: (_id: string): boolean => false, key: (combo: string): boolean => controls.act(actionAt('viewer', combo) ?? '') };

/** Seconds a picture is held when nothing on the timeline says otherwise. */
const HOLD = 3;

const NO_SLOT = 'Mark a stretch on the timeline, put the playhead in a gap, or select the clip it should replace.';

/** What fit to fill would fill now. Looked up at every step of the playhead, drawn again only when the answer changes. */
function useSlot(kind: 'video' | 'audio'): Slot | null {
  const seq = useSequence((s) => s);
  const selection = useProjectStore((s) => s.selection);
  const key = useTransport(({ frame }) => JSON.stringify(slotFor(seq, kind, frame, selection)));
  return useMemo(() => JSON.parse(key) as Slot | null, [key]);
}

export function SourceViewer({ asset, large = false, onClose }: { asset: Asset; large?: boolean; onClose: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const [part, setPart] = useState<Part>('both');
  const [hold, setHold] = useState(HOLD);
  const [naming, setNaming] = useState<string | null>(null);
  const still = asset.kind === 'image';
  const duration = still ? hold : asset.duration;
  const fps = exactFps(asset.fps || getSequence().fps);
  const marks = useMedia((s) => s.marks[asset.id]) ?? NO_MARKS;
  const setMarks = useCallback((next: Marks) => setMedia((s) => ({ marks: { ...s.marks, [asset.id]: next } })), [asset.id]);
  const deck = useDeck(asset);
  const { time, seek, go, speed } = deck;
  const use = asset.kind === 'video' ? part : 'both';
  const heard = asset.kind === 'audio' || part === 'sound';
  const slot = useSlot(heard ? 'audio' : 'video');
  const lineFps = useSequence((s) => s.fps);
  const range = { from: marks.in ?? 0, to: marks.out ?? duration };
  const length = range.to - range.from;
  const marked = marks.in !== null || marks.out !== null;

  useEffect(() => {
    if (large) root.current?.focus();
  }, [large]);

  // Somebody asked to see a certain frame of this file. The keys go on from there.
  const moment = useMedia((s) => s.moment);
  useEffect(() => {
    if (moment === null) return;
    setMedia({ moment: null });
    go(0);
    seek(moment);
    root.current?.focus();
  }, [moment, go, seek]);

  const place = (mode: Mode, wanted: { in: number; out: number } | null = null) => {
    const seq = getSequence();
    const rate = exactFps(seq.fps);
    // Behind the last clip, what is marked on the timeline has no say.
    const line = mode === 'append' ? NO_MARKS : { in: seq.inPoint === null ? null : seq.inPoint / rate, out: seq.outPoint === null ? null : seq.outPoint / rate };
    const { at, from, to } = placeRange({ ...(still ? NO_MARKS : (wanted ?? marks)), duration }, { ...line, playhead: currentSeconds() });
    const above = mode === 'top' && !heard ? { role: asset.role === 'logo' || asset.role === 'cutout' ? ('overlay' as const) : ('broll' as const) } : {};
    let made: { clipId: string; end: number } | null = null;
    runTogether(mode === 'top' && heard ? 'Add sound' : TITLES[mode], (o) => {
      made = run('add_clip', { assetId: asset.id, ...(mode === 'append' ? {} : { at }), ...(still ? { duration: line.in !== null && line.out !== null ? line.out - line.in : hold } : { from, to }), mode: mode === 'top' ? 'place' : mode, part: use, ...above }, o).output;
      // The marks have done their job. Left there, they would send the next clip to the same place.
      if (line.in !== null || line.out !== null) run('set_range', { in: null, out: null }, o);
    });
    const done = made as { clipId: string; end: number } | null;
    if (!done) return;
    select([done.clipId]);
    seekSeconds(done.end);
  };
  const fit = () => {
    if (slot) fitInto(slot, { assetId: asset.id, name: asset.name, use, ...(still ? {} : range) });
    else toast('There is no place to fill yet.', { detail: NO_SLOT });
  };
  const nameIt = () => {
    if (marked && !still) setNaming('new');
    else toast(still ? 'A picture has no parts.' : 'Mark a part first.', { detail: still ? 'Subclips are parts of videos and sounds.' : `Set where it starts and ends${withKeys('edit.mark-in', 'edit.mark-out')}, then give it a name.` });
  };

  /** The picture on screen. A moment can lie anywhere within it. */
  const frame = Math.floor(time * fps + 0.01);
  /** The picture on screen belongs to the part on both ends, so the end lies one frame behind it. */
  const setMark = (edge: 'in' | 'out') => {
    if (!still) setMarks(mark(marks, edge, Math.min(duration, (edge === 'in' ? frame : frame + 1) / fps)));
  };
  const acts: Record<string, () => void> = {
    'edit.play': deck.toggle, 'edit.pause': () => go(0), 'edit.forwards': () => go(speed > 0 ? Math.min(8, speed * 2) : 1), 'edit.backwards': () => go(speed < 0 ? Math.max(-8, speed * 2) : -1),
    'edit.frame-back': () => seek(time - 1 / fps), 'edit.frame-on': () => seek(time + 1 / fps), 'edit.frames-back': () => seek(time - 10 / fps), 'edit.frames-on': () => seek(time + 10 / fps),
    'edit.cut-back': () => seek(nextStop(asset, marks, time, -1)), 'edit.cut-on': () => seek(nextStop(asset, marks, time, 1)), 'edit.start': () => seek(0), 'edit.end': () => seek(duration),
    'edit.mark-in': () => setMark('in'), 'edit.mark-out': () => setMark('out'), 'edit.mark-clear': () => setMarks(NO_MARKS), 'edit.go-in': () => seek(range.from), 'edit.go-out': () => seek(range.to - 1 / fps),
    'edit.match-back': matchBack,
    'viewer.insert': () => place('insert'), 'viewer.overwrite': () => place('overwrite'), 'viewer.top': () => place('top'), 'viewer.append': () => place('append'), 'viewer.fit': fit, 'viewer.subclip': nameIt,
  };
  const act = useRef((_id: string): boolean => false);
  act.current = (id) => {
    acts[id]?.();
    return id in acts;
  };
  useEffect(() => {
    controls.act = (id) => act.current(id);
    return () => {
      controls.act = () => false;
    };
  }, []);
  /** React also hands up what happens in the open menus of the viewer, which lie elsewhere on the page. */
  const within = (event: SyntheticEvent): boolean => !!root.current?.contains(event.target as Node);
  const onKeyDown = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement;
    if (!within(event)) return;
    const combo = comboOf(event.nativeEvent);
    if (target.closest('input') || (target !== root.current && target.closest('button') && (combo === 'space' || combo === 'enter')) || !controls.key(combo)) return;
    event.preventDefault();
    event.stopPropagation();
  };
  const onDrag = (event: DragEvent) => startDrag(event, still ? { type: 'assets', ids: [asset.id] } : { type: 'part', assetId: asset.id, name: asset.name, ...range, use }, asset.name);

  const print = (seconds: number) => timecode(Math.round(seconds * fps), fps).slice(duration < 3600 ? 3 : 0);
  const ways: { label: string; about: string; icon: ReactNode; shortcut: string; missing?: string | false; run: () => void }[] = [
    { label: 'Fit to fill', about: slot ? `Fit it into ${fitWords(slot, still ? null : length, lineFps)}` : '', icon: <StretchHorizontal size={13} />, shortcut: 'viewer.fit', missing: !slot && NO_SLOT, run: fit },
    { label: 'At the end', about: 'Put it behind the last clip of its track', icon: <ListEnd size={13} />, shortcut: 'viewer.append', run: () => place('append') },
    { label: 'Save this part', about: 'Give the marked part a name, so that it is found again', icon: <BookmarkPlus size={13} />, shortcut: 'viewer.subclip', missing: still ? 'A picture has no parts.' : !marked && 'Mark a part first, with In and Out.', run: nameIt },
    { label: 'Find on the timeline', about: 'Go to where the timeline shows this frame', icon: <LocateFixed size={13} />, shortcut: 'edit.match-back', run: matchBack },
  ];
  return (
    <div
      ref={root}
      className={cx(css.viewer, large && css.large)}
      tabIndex={0}
      role="group"
      aria-label={`Source viewer: ${asset.name}`}
      onKeyDown={onKeyDown}
      // Pressing a button must not take the keys away from the viewer. One that can be dragged needs the press itself.
      onMouseDown={(e) => {
        const target = e.target as HTMLElement;
        if (!within(e) || target.closest('input')) return;
        if (target.closest('button:not([draggable="true"])')) e.preventDefault();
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
      <Stage asset={asset} deck={deck} onDrag={large ? undefined : onDrag} />
      {still ? (
        <div className={css.transport}>
          <span>Show it for</span>
          <NumberField label="Seconds to show the picture" value={hold} min={0.1} max={600} step={0.1} unit="s" onChange={setHold} />
        </div>
      ) : (
        <>
          <Strip asset={asset} time={time} marks={marks} large={large} onSeek={seek} onMarks={setMarks} />
          <div className={css.transport}>
            <IconButton size="sm" label={speed ? 'Pause' : 'Play'} shortcut="edit.play" icon={speed ? <Pause size={14} /> : <Play size={14} />} onClick={deck.toggle} />
            <span className={css.time}>{print(frame / fps)}{Math.abs(speed) > 1 || speed < 0 ? <small>{speed}×</small> : null}</span>
            <span className={css.push} />
            {marked && <span className={css.range} title={`${print(range.from)} to ${print(range.to)}`}>{length.toFixed(length < 10 ? 2 : 1)} s</span>}
            <Tip label="Start the part here" shortcut="edit.mark-in"><button type="button" className={css.markButton} data-on={marks.in !== null || undefined} aria-label="Mark in" onClick={() => setMark('in')}>In</button></Tip>
            <Tip label="End the part here" shortcut="edit.mark-out"><button type="button" className={css.markButton} data-on={marks.out !== null || undefined} aria-label="Mark out" onClick={() => setMark('out')}>Out</button></Tip>
            {marked && <IconButton size="sm" label="Use the whole file" shortcut="edit.mark-clear" icon={<X size={13} />} onClick={() => setMarks(NO_MARKS)} />}
          </div>
          <Subclips
            asset={asset} marks={marks} use={use} naming={naming}
            onNaming={(what) => {
              setNaming(what);
              if (what === null) root.current?.focus();
            }}
            onOpen={(chosen) => {
              setMarks({ in: chosen.in, out: chosen.out });
              seek(chosen.in);
            }}
            onInsert={(chosen) => place('insert', chosen)}
          />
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
        <Tip label="Put it at the playhead and push everything later along" shortcut="viewer.insert"><Button size="sm" icon={<ArrowRightToLine size={13} />} onClick={() => place('insert')}>Insert</Button></Tip>
        <Tip label="Put it at the playhead, over what is there" shortcut="viewer.overwrite"><Button size="sm" icon={<Replace size={13} />} onClick={() => place('overwrite')}>Overwrite</Button></Tip>
        <Tip label={heard ? 'Put it at the playhead on a free sound track' : 'Put it at the playhead on a track above, over the picture'} shortcut="viewer.top"><Button size="sm" icon={<Layers size={13} />} onClick={() => place('top')}>{heard ? 'Add' : 'On top'}</Button></Tip>
        {large ? ways.map(({ label, about, icon, shortcut, missing, run: act }) => (
          missing ? <Button key={shortcut} size="sm" icon={icon} disabled title={missing}>{label}</Button> : <Tip key={shortcut} label={about} shortcut={shortcut}><Button size="sm" icon={icon} onClick={act}>{label}</Button></Tip>
        )) : (
          <Menu align="end" trigger={<IconButton size="sm" label="More ways to use it" icon={<MoreHorizontal size={14} />} />} entries={() => ways.map(({ label, about, icon, shortcut, missing, run: act }) => ({ label: missing || shortcut !== 'viewer.fit' ? label : about, icon, shortcut, ...(missing ? { disabled: true, why: missing } : {}), run: act }))} />
        )}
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

function Stage({ asset, deck, onDrag }: { asset: Asset; deck: ReturnType<typeof useDeck>; onDrag: ((event: DragEvent) => void) | undefined }) {
  const { picture, sound } = sources(asset);
  const { element, toggle, speed, failed } = deck;
  const drag = onDrag && { draggable: true, onDragStart: onDrag, onDragEnd: endDrag, title: 'Drag it to the timeline' };
  if (asset.kind === 'image') return <div className={css.stage} {...drag}><img src={asset.files.original} alt={asset.name} draggable={false} /></div>;
  const waiting = !picture || (failed && asset.status !== 'ready');
  // There is nothing to see in a sound but its wave, so that gets the room.
  if (asset.kind === 'audio') return (
    <div className={css.soundBar} onClick={toggle} {...drag}>
      {picture && !failed && <audio src={asset.files.audio ?? picture} preload="auto" {...element} />}
      <Volume2 size={14} />
      <span>{waiting ? 'Still being prepared…' : failed ? 'It cannot be played here. It can still go on the timeline.' : [clock(asset.duration), asset.bpm && `${Math.round(asset.bpm)} beats a minute`].filter(Boolean).join(' · ')}</span>
      {onDrag && <GripVertical size={14} />}
    </div>
  );
  return (
    <div className={css.stage} onClick={toggle} {...drag}>
      {picture && !failed && <video src={picture} preload="auto" playsInline muted={Boolean(sound)} {...element} />}
      {sound && <audio ref={deck.sound} src={sound} preload="auto" />}
      {waiting ? <p><Spinner /> Still being prepared…</p> : failed && <p>This file cannot be played here. It can still go on the timeline.</p>}
      {!speed && !waiting && !failed && <i aria-hidden><Play size={18} fill="currentColor" /></i>}
    </div>
  );
}
