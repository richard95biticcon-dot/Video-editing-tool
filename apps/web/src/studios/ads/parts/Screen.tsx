import { ASPECTS, exactFps, safeArea, sequenceDuration, type Project } from '@cutroom/core';
import type { Player } from '@cutroom/engine';
import { Pause, Play } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { makePlayer } from '../../../editor/preview/player';
import { clock } from '../../../lib/format';
import { dragPointer } from '../../../lib/pointer';
import { Empty, Spinner } from '../../../ui';
import type { Draft } from '../media/draft';
import css from './screen.module.css';

export interface ScreenProps {
  draft: Draft | null;
  /** Another subject starts over. A new version of the same one goes on where it was. */
  subject: string;
  /** Where to rest and to start from, in seconds. */
  from?: number;
  /** Shade what the app's own buttons cover. */
  zones?: boolean;
  bar?: boolean;
  onPlaying?: (playing: boolean) => void;
  /** Called with the seconds on every new frame. */
  onTime?: (seconds: number) => void;
  /** Drawn over the picture, which is `--k` screen pixels wide for every pixel of a 1080 pixel wide frame. */
  children?: ReactNode;
}

/** How far into a beat to rest: the words are up, and nothing is animating any more. */
const REST = 0.9;

/** Plays a sequence that may only exist on paper, at the size there is room for. */
export function Screen({ draft, subject, from = 0, zones, bar, onPlaying, onTime, children }: ScreenProps) {
  const area = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [room, setRoom] = useState({ width: 0, height: 0 });
  const [player, setPlayer] = useState<Player | null>(null);
  const [problem, setProblem] = useState('');
  const [state, setState] = useState({ playing: false, waiting: false });
  const [frame, setFrame] = useState(0);
  const resting = useRef(true);
  const shownPlace = useRef('');
  const seq = draft?.project.sequences[draft.sequenceId];
  const size = seq ?? ASPECTS['9:16']!;
  const fps = seq ? exactFps(seq.fps) : 30;
  const length = seq ? sequenceDuration(seq) : 0;
  const start = Math.min(Math.round(from * fps), Math.max(0, length - 1));
  const latest = useRef({ onTime, fps });
  latest.current = { onTime, fps };

  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setRoom({ width: entry!.contentRect.width, height: entry!.contentRect.height }));
    observer.observe(area.current!);
    return () => observer.disconnect();
  }, []);
  const scale = Math.max(0, Math.min(room.width / size.width, room.height / size.height));
  const shown = { width: Math.round(size.width * scale), height: Math.round(size.height * scale) };

  useEffect(() => {
    let made: Player;
    try {
      made = makePlayer(canvas.current!);
    } catch (error) {
      setProblem((error as Error).message);
      return;
    }
    const stops = [
      made.on('frame', (now) => {
        setFrame(now);
        latest.current.onTime?.(now / latest.current.fps);
      }),
      made.on('state', ({ playing, waiting }) => setState({ playing, waiting })),
    ];
    setPlayer(made);
    return () => {
      for (const stop of stops) stop();
      made.dispose();
    };
  }, []);

  useEffect(() => onPlaying?.(state.playing), [state.playing]);

  useEffect(() => {
    if (!player || !draft || !seq) return;
    player.load(draft.project, draft.sequenceId);
    const wanted = `${subject} ${from}`;
    if (shownPlace.current !== wanted) {
      // Going to another beat while it plays goes on playing there.
      if (player.state.playing && shownPlace.current.startsWith(`${subject} `)) player.play({ from: start });
      else {
        player.pause();
        resting.current = true;
        setFrame(start);
      }
      shownPlace.current = wanted;
    }
    if (resting.current) player.seek(Math.min(start + Math.round(REST * fps), Math.max(0, length - 1)));
  }, [player, draft, subject, from]);

  useEffect(() => {
    if (!player || !shown.width) return;
    const ratio = Math.min(2, devicePixelRatio);
    const even = (n: number, most: number) => Math.max(2, Math.round(Math.min(most, n * ratio) / 2) * 2);
    player.resize(even(shown.width, size.width), even(shown.height, size.height));
  }, [player, shown.width, shown.height, size.width, size.height]);

  const toggle = () => {
    if (!player || !length) return;
    if (state.playing) return player.pause();
    player.play({ from: resting.current ? start : frame >= length - 2 ? 0 : frame });
    resting.current = false;
  };
  const place = resting.current ? start : frame;
  const go = (to: number) => {
    const at = Math.min(length - 1, Math.max(0, Math.round(to)));
    resting.current = false;
    player?.seek(at);
    // The player only reports the frames it plays, and most people click here while it stands still.
    setFrame(at);
    onTime?.(at / fps);
  };
  const drag = (element: HTMLElement) => (clientX: number) => {
    const { left, width } = element.getBoundingClientRect();
    go(((clientX - left) / width) * (length - 1));
  };
  return (
    <div className={css.whole}>
      <div ref={area} className={css.area}>
        <div className={css.screen} style={{ ...shown, ['--k' as string]: `${shown.width / 1080}px` }}>
          <canvas ref={canvas} aria-label="Preview" />
          {zones && seq && <Zones project={draft.project} width={size.width} height={size.height} />}
          {children}
          {problem ? <div className={css.problem}><Empty title="The picture cannot be shown.">{problem}</Empty></div> : seq && (
            <button type="button" className={css.surface} aria-label={state.playing ? 'Pause' : 'Play'} data-playing={state.playing || undefined} onClick={toggle}>
              <span>{state.waiting ? <Spinner size={16} /> : state.playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}</span>
            </button>
          )}
        </div>
      </div>
      {bar && (
        <div className={css.bar}>
          <span>{clock(Math.floor(place / fps))}</span>
          <div
            role="slider"
            tabIndex={0}
            aria-label="Place in the ad"
            aria-valuemin={0}
            aria-valuemax={Math.round(length / fps)}
            aria-valuenow={Math.round(place / fps)}
            aria-valuetext={`${clock(Math.floor(place / fps))} of ${clock(length / fps)}`}
            onPointerDown={(e) => {
              const move = drag(e.currentTarget);
              move(e.clientX);
              dragPointer(e, { move: ({ x }) => move(x), threshold: 0 });
            }}
            onKeyDown={(e) => {
              const to = { ArrowLeft: place - fps, ArrowRight: place + fps, Home: 0, End: length }[e.key];
              if (to === undefined) return;
              e.preventDefault();
              e.stopPropagation();
              go(to);
            }}
          >
            <i style={{ width: `${Math.min(1, place / Math.max(1, length - 1)) * 100}%` }} />
          </div>
          <span>{clock(length / fps)}</span>
        </div>
      )}
    </div>
  );
}

/** What the app draws over the picture, for the strictest of the chosen platforms. */
function Zones({ project, width, height }: { project: Project; width: number; height: number }) {
  const area = safeArea({ width, height }, project.ad.platforms);
  if (!area) return null;
  const [top, bottom, left, right] = [area.top, area.bottom, area.left, area.right].map((n) => `${n * 100}%`);
  return (
    <div className={css.zones}>
      <i style={{ top: 0, left: 0, right: 0, height: top }} />
      <i style={{ bottom: 0, left: 0, right: 0, height: bottom }}><span>Covered by {area.placements.length === 1 ? area.placements[0]!.name : 'the apps'}</span></i>
      <i style={{ top, bottom, left: 0, width: left }} />
      <i style={{ top, bottom, right: 0, width: right }} />
    </div>
  );
}
