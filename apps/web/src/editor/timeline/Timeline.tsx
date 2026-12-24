import { heardTracks, sequenceDuration, transitionDef, transitionWindows, type Track } from '@cutroom/core';
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { dragged, endDrag, hasFiles } from '../../lib/drag';
import { cx } from '../../lib/format';
import { getSequence, useProject, useProjectStore, useSequence } from '../../state/project';
import { currentFrame, useTransport } from '../../state/transport';
import { filesFromDrop } from '../../state/uploads';
import { useView } from '../../state/view';
import { RightClick, type MenuEntry } from '../../ui';
import { alongside } from '../pairs';
import { TrimMark } from '../trim/TrimMark';
import { ClipView } from './ClipView';
import { dropFiles, dropPayload, ghostFor } from './drop';
import { HEADER, displayTracks, pxPerFrame } from './geometry';
import { pressEmpty, pressTransition } from './gestures';
import { menuFor } from './menus';
import { Ruler } from './Ruler';
import css from './timeline.module.css';
import { Toolbar } from './Toolbar';
import { TrackHeader, trackMenu } from './TrackHeader';
import { attachScroller, clearDragUi, edgeScroll, isHeld, scrollToFrame, settleZoom, useDragUi, zoomTo } from './view';

/** Redraw in steps, so scrolling by a few pixels does not touch every clip. */
const STEP = 256;

export function Timeline() {
  const scroller = useRef<HTMLDivElement>(null);
  const [view, setViewport] = useState({ from: 0, width: 1200 });
  const zoom = useView((s) => s.zoom);
  const tool = useView((s) => s.tool);
  const seqId = useSequence((s) => s.id);
  const tracks = useSequence((s) => s.tracks);
  const buses = useSequence((s) => s.buses);
  const fps = useSequence((s) => s.fps);
  const seq = useSequence((s) => s);
  const zone = useDragUi((s) => s.zone);
  const ghost = useDragUi((s) => s.ghost);
  const ppf = pxPerFrame(zoom, fps);
  const end = useMemo(() => sequenceDuration(seq), [seq]);
  const shown = useMemo(() => displayTracks(seq), [seq]);
  const width = Math.max(view.width, end * ppf + view.width * 0.6);
  const menuAt = useRef<{ target: HTMLElement; x: number } | null>(null);
  const assets = useProject((p) => p.assets);
  const heard = useMemo(() => new Set(heardTracks({ tracks, buses }, assets)), [tracks, buses, assets]);

  useLayoutEffect(() => {
    const element = scroller.current!;
    const letGo = attachScroller(element);
    const measure = () => {
      const from = Math.floor(element.scrollLeft / STEP) * STEP;
      const w = Math.ceil((element.clientWidth - HEADER) / STEP + 1) * STEP;
      setViewport((v) => (v.from === from && v.width === w ? v : { from, width: w }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    element.addEventListener('scroll', measure, { passive: true });
    // React listens for wheel passively, which could not stop the page from zooming.
    const wheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) {
        event.preventDefault();
        zoomTo(useView.getState().zoom * Math.exp(-(event.deltaY || event.deltaX) * (event.ctrlKey && Math.abs(event.deltaY) < 30 ? 0.012 : 0.0022)), event.clientX);
      } else if (event.shiftKey && !event.deltaX) {
        event.preventDefault();
        element.scrollLeft += event.deltaY;
      }
    };
    element.addEventListener('wheel', wheel, { passive: false });
    return () => {
      observer.disconnect();
      element.removeEventListener('scroll', measure);
      element.removeEventListener('wheel', wheel);
      letGo();
    };
  }, []);

  useLayoutEffect(settleZoom, [zoom]);
  // Opening another sequence starts it from a readable zoom instead of wherever the last one was.
  useEffect(() => {
    scroller.current!.scrollTo({ left: 0 });
    const length = sequenceDuration(getSequence()) / getSequence().fps;
    const room = scroller.current!.clientWidth - HEADER - 80;
    if (length > 0 && room > 0) useView.setState({ zoom: Math.min(140, Math.max(1, room / length)) });
  }, [seqId]);

  const over = (e: DragEvent) => {
    if (!dragged() && !hasFiles(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    edgeScroll(e.clientX);
    ghostFor(e);
  };
  const drop = (e: DragEvent) => {
    e.preventDefault();
    const place = ghostFor(e);
    clearDragUi();
    if (hasFiles(e)) void filesFromDrop(e.dataTransfer).then((files) => dropFiles(files, place));
    else dropPayload(dragged()!, e, place);
    endDrag();
  };

  const entries = (): MenuEntry[] => (menuAt.current ? menuFor(menuAt.current.target, menuAt.current.x, trackMenu) : []);

  return (
    <section className={css.timeline} aria-label="Timeline" data-tool={tool} style={{ '--header': `${HEADER}px` } as CSSProperties}>
      <Toolbar />
      <RightClick entries={entries}>
        <div
          ref={scroller}
          className={css.scroller}
          onContextMenuCapture={(e) => {
            menuAt.current = { target: e.target as HTMLElement, x: e.clientX };
          }}
          onDragOver={over}
          onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && clearDragUi()}
          onDrop={drop}
        >
          <div className={css.content} style={{ width: width + HEADER }}>
            <div className={css.rulerRow}>
              <div className={css.corner} style={{ width: HEADER }}>
                <SequenceFacts />
              </div>
              <div style={{ position: 'relative', flex: 1 }}>
                <Ruler from={view.from} width={view.width} zoom={zoom} ppf={ppf} />
                <Playhead ppf={ppf} head />
              </div>
            </div>
            <div className={css.rows} data-timeline-lanes>
              <Strip kind="video" on={zone === 'video' || ghost?.trackId === 'new-video'} />
              {shown.map((track) => (
                <Row key={track.id} track={track} fps={fps} ppf={ppf} from={view.from} width={view.width} quiet={track.kind === 'audio' && !heard.has(track)} />
              ))}
              <Strip kind="audio" on={zone === 'audio' || ghost?.trackId === 'new-audio'} />
            </div>
            {end === 0 && <div className={css.start}>Drag media here, or press Generate and let the AI make the first shot.</div>}
            <Playhead ppf={ppf} />
            <Feedback ppf={ppf} />
          </div>
        </div>
      </RightClick>
    </section>
  );
}

function SequenceFacts() {
  const width = useSequence((s) => s.width);
  const height = useSequence((s) => s.height);
  const fps = useSequence((s) => s.fps);
  return <span>{width}×{height} · {fps} fps</span>;
}

/** Space above and below the tracks: dropping there makes a new one. */
function Strip({ kind, on }: { kind: 'video' | 'audio'; on: boolean }) {
  return (
    <div className={css.strip} data-on={on || undefined} data-grow={kind === 'audio' || undefined}>
      <div />
      <div onPointerDown={(e: ReactPointerEvent<HTMLElement>) => pressEmpty(e)} />
    </div>
  );
}

interface RowProps {
  track: Track;
  fps: number;
  ppf: number;
  from: number;
  width: number;
  quiet: boolean;
}

const Row = memo(function Row({ track, fps, ppf, from, width, quiet }: RowProps) {
  const assets = useProject((p) => p.assets);
  const sequences = useProject((p) => p.sequences);
  const selection = useProjectStore((s) => s.selection);
  const focus = useProjectStore((s) => s.focus);
  const ghost = useDragUi((s) => (s.ghost?.trackId === track.id ? s.ghost : null));
  const chosen = useMemo(() => new Set(selection), [selection]);
  const along = useSequence((s) => alongside(s, selection).join(' '));
  const goes = useMemo(() => new Set(along.split(' ')), [along]);
  const windows = useMemo(() => transitionWindows(track), [track]);
  /** Where the transition into a clip ends. */
  const opened = useMemo(() => new Map(windows.flatMap(({ to, end }) => (to ? [[to.id, end]] : []))), [windows]);
  const to = from + width;
  return (
    <div
      className={css.row}
      data-track={track.id}
      data-main={track.role === 'main' || undefined}
      data-target={ghost ? true : undefined}
      data-locked={track.locked || undefined}
      data-ailocked={track.aiLocked || undefined}
      data-dim={track.hidden || track.muted || quiet || undefined}
      style={{ height: track.height }}
    >
      <TrackHeader track={track} />
      <div className={css.lane} onPointerDown={pressEmpty}>
        {track.clips.map((clip) => {
          const x = clip.start * ppf;
          const w = clip.duration * ppf;
          if (x + w < from - STEP || x > to + STEP) return null;
          return (
            <ClipView
              key={clip.id}
              clip={clip}
              track={track}
              asset={clip.assetId ? assets[clip.assetId] : undefined}
              nested={clip.sequenceId ? sequences[clip.sequenceId] : undefined}
              fps={fps}
              ppf={ppf}
              height={track.height}
              from={Math.max(0, Math.floor((from - x) / STEP) * STEP)}
              to={Math.min(Math.ceil(w), Math.ceil((to - x) / STEP) * STEP)}
              selected={chosen.has(clip.id)}
              along={goes.has(clip.id)}
              lead={Math.max(0, ((opened.get(clip.id) ?? clip.start) - clip.start) * ppf)}
            />
          );
        })}
        {windows.map(({ from: before, to: after, transition, start, end }) => {
          const x = start * ppf;
          const w = Math.max(8, (end - start) * ppf);
          if (x + w < from || x > to) return null;
          const owner = (after ?? before)!;
          const where = after ? 'start' : 'end';
          // An end that sits on the cut, or on the edge of the only clip, stays there.
          const both = !!before && !!after && transition.align === 'center';
          const ends = both ? (['left', 'right'] as const) : ([!after || (before && transition.align === 'end') ? 'left' : 'right'] as const);
          return (
            <div
              key={`${owner.id}${where}`}
              className={css.transition}
              data-transition={owner.id}
              data-where={where}
              data-on={focus?.type === 'transition' && focus.clipId === owner.id && focus.where === where}
              style={{ left: x, width: w }}
              title={`${transitionDef(transition.type)?.name ?? transition.type}. Drag ${both ? 'an end' : `its ${ends[0]} end`} to change its length.`}
              onPointerDown={(e) => pressTransition(e, owner, where)}
            >
              {ends.map((side) => <i key={side} data-end={side} onPointerDown={(e) => pressTransition(e, owner, where, { side, both })} />)}
            </div>
          );
        })}
        <TrimMark track={track} ppf={ppf} />
        {ghost && <div className={css.ghost} style={{ left: ghost.start * ppf, width: Math.max(4, ghost.duration * ppf) }} />}
      </div>
    </div>
  );
});

/** Moved directly on the element: re-rendering React for every played frame would waste the time the picture needs. */
function Playhead({ ppf, head }: { ppf: number; head?: boolean }) {
  const element = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const place = (frame: number) => {
      element.current!.style.transform = `translateX(${frame * ppf}px)`;
    };
    place(useTransport.getState().frame);
    let last = useTransport.getState().frame;
    return useTransport.subscribe((s) => {
      if (s.frame === last) return;
      last = s.frame;
      place(s.frame);
      if (!head) return;
      if (s.playing) scrollToFrame(s.frame);
      // Whatever else moves it, keys, an insert or a search, it stays in sight. What was just added has to be laid out first.
      else if (!isHeld()) requestAnimationFrame(() => scrollToFrame(currentFrame()));
    });
  }, [ppf, head]);
  return <div ref={element} className={cx(head ? css.head : css.playhead)} />;
}

function Feedback({ ppf }: { ppf: number }) {
  const { guide, hint, marquee } = useDragUi();
  return (
    <>
      {guide !== null && <div className={css.guide} style={{ transform: `translateX(${guide * ppf}px)` }} />}
      {marquee && <div className={css.marquee} style={{ left: marquee.x, top: marquee.y, width: marquee.width, height: marquee.height }} />}
      {/* Close to the right edge of the window it stands on the other side of the pointer. */}
      {hint && <div className={css.hint} style={{ ...(hint.x > innerWidth - 300 ? { right: innerWidth - hint.x + 10 } : { left: hint.x + 14 }), ...(hint.y > innerHeight - 64 ? { bottom: innerHeight - hint.y + 12 } : { top: hint.y + 18 }) }}>{hint.text}{hint.keys && <small className={cx(hint.warns && css.warns)}>{hint.keys}</small>}</div>}
    </>
  );
}

