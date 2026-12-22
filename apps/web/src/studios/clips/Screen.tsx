/** Finished clips, or what one would look like, playing at the size there is room for. */
import { exactFps, sequenceDuration, type Project, type Sequence } from '@cutroom/core';
import type { Player } from '@cutroom/engine';
import { Pause, Play } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { create, type StoreApi, type UseBoundStore } from 'zustand';
import { makePlayer } from '../../editor/preview/player';
import { clock } from '../../lib/format';
import { dragPointer } from '../../lib/pointer';
import { attachPlayer, seek, togglePlay, useTransport } from '../../state/transport';
import { Empty, Spinner } from '../../ui';
import css from './screen.module.css';

interface Playing {
  frame: number;
  playing: boolean;
  waiting: boolean;
}

/** A sequence that is not in the project: it only shows what the recipe would make. */
export interface Look {
  project: Project;
  sequenceId: string;
  /** What is shown. Another subject starts over, a new version of the same one goes on where it was. */
  subject: string;
}

const useLook = create<Playing>(() => ({ frame: 0, playing: false, waiting: false }));
let lookPlayer: Player | null = null;
let lookLength = 0;
/** Until somebody plays it or moves through it, it rests on a frame with words on it. */
let resting = true;

const showLook = (frame: number): void => {
  useLook.setState({ frame });
  lookPlayer?.seek(frame);
};
const seekLook = (frame: number): void => {
  resting = false;
  showLook(frame);
};

/** Halfway through the first caption: that says more about a style than the very first frame. */
function posterOf(seq: Sequence): number {
  const first = seq.tracks.find((t) => t.role === 'captions')?.clips[0];
  return first ? first.start + Math.floor(first.duration / 2) : 0;
}

/** Space. Works on whichever of the two is on screen. */
export function toggleScreen(): void {
  if (!lookPlayer) togglePlay();
  else if (lookPlayer.state.playing) lookPlayer.pause();
  else {
    const { frame } = useLook.getState();
    lookPlayer.play({ from: resting || frame >= lookLength - 1 ? 0 : frame });
    resting = false;
  }
}

function attachLook(player: Player): () => void {
  lookPlayer = player;
  resting = true;
  const stops = [player.on('frame', (frame) => useLook.setState({ frame })), player.on('state', ({ playing, waiting }) => useLook.setState({ playing, waiting }))];
  return () => {
    for (const stop of stops) stop();
    if (lookPlayer === player) lookPlayer = null;
    player.dispose();
    useLook.setState({ frame: 0, playing: false, waiting: false });
  };
}

/**
 * Without a look it plays the open sequence, on the same playhead as the editor. `children` are drawn over the picture,
 * which is `--k` screen pixels wide for every pixel of a 1080 pixel wide frame.
 */
export function Screen({ look, project, round, children }: { look?: Look | null; project: Project; round?: boolean; children?: ReactNode }) {
  const area = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [room, setRoom] = useState({ width: 0, height: 0 });
  const [player, setPlayer] = useState<Player | null>(null);
  const [problem, setProblem] = useState('');
  const seq = look ? look.project.sequences[look.sequenceId]! : project.sequences[project.activeSequenceId]!;
  const use = (look ? useLook : useTransport) as UseBoundStore<StoreApi<Playing>>;
  const playing = use((s) => s.playing);
  const waiting = use((s) => s.waiting);
  const length = sequenceDuration(seq);
  if (look) lookLength = length;

  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setRoom({ width: entry!.contentRect.width, height: entry!.contentRect.height }));
    observer.observe(area.current!);
    return () => observer.disconnect();
  }, []);
  const scale = Math.max(0, Math.min(room.width / seq.width, room.height / seq.height));
  const shown = { width: Math.round(seq.width * scale), height: Math.round(seq.height * scale) };

  useEffect(() => {
    let made: Player | null = null;
    try {
      made = makePlayer(canvas.current!);
    } catch (error) {
      setProblem((error as Error).message);
      return;
    }
    if (!made) {
      setProblem('The picture cannot be drawn in this window.');
      return;
    }
    setPlayer(made);
    return look ? attachLook(made) : attachPlayer(made);
  }, []);
  const subject = useRef('');
  useEffect(() => {
    if (!look || !player) return;
    player.load(look.project, look.sequenceId);
    if (subject.current !== look.subject) {
      player.pause();
      resting = true;
    }
    subject.current = look.subject;
    if (resting) showLook(posterOf(seq));
    else if (useLook.getState().frame >= length) seekLook(Math.max(0, length - 1));
  }, [player, look]);

  useEffect(() => {
    if (!player || !shown.width) return;
    const ratio = Math.min(2, devicePixelRatio);
    const even = (n: number, most: number) => Math.max(2, Math.round(Math.min(most, n * ratio) / 2) * 2);
    player.resize(even(shown.width, seq.width), even(shown.height, seq.height));
  }, [player, shown.width, shown.height, seq.width, seq.height]);

  return (
    <div ref={area} className={css.area}>
      <div className={css.screen} data-round={round || undefined} style={{ ...shown, ['--k' as string]: `${shown.width / 1080}px` }}>
        <canvas ref={canvas} aria-label={seq.name} />
        {children}
        {problem ? <div className={css.problem}><Empty title="The picture cannot be shown.">{problem}</Empty></div> : (
          <button type="button" className={css.surface} aria-label={playing ? 'Pause' : 'Play'} data-playing={playing || undefined} onClick={toggleScreen}>
            <span>{waiting ? <Spinner size={18} /> : playing ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}</span>
          </button>
        )}
      </div>
    </div>
  );
}

/** Where it is, and a bar to drag through it. */
export function ScreenBar({ look, project }: { look?: Look | null; project: Project }) {
  const seq = look ? look.project.sequences[look.sequenceId]! : project.sequences[project.activeSequenceId]!;
  const use = (look ? useLook : useTransport) as UseBoundStore<StoreApi<Playing>>;
  const go = look ? seekLook : seek;
  const frame = use((s) => s.frame);
  const length = sequenceDuration(seq);
  const fps = exactFps(seq.fps);
  const at = Math.min(1, frame / Math.max(1, length - 1));
  const drag = (element: HTMLElement) => (clientX: number) => {
    const { left, width } = element.getBoundingClientRect();
    go(Math.round(Math.min(1, Math.max(0, (clientX - left) / width)) * Math.max(0, length - 1)));
  };
  return (
    <div className={css.bar}>
      <span>{clock(Math.floor(frame / fps))}</span>
      <div
        role="slider"
        tabIndex={0}
        aria-label="Place in the clip"
        aria-valuemin={0}
        aria-valuemax={Math.round(length / fps)}
        aria-valuenow={Math.round(frame / fps)}
        onPointerDown={(e) => {
          const move = drag(e.currentTarget);
          move(e.clientX);
          dragPointer(e, { move: ({ x }) => move(x), threshold: 0 });
        }}
        onKeyDown={(e) => {
          const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
          if (!by) return;
          e.preventDefault();
          e.stopPropagation();
          go(Math.min(length - 1, Math.max(0, Math.round(frame + by * fps))));
        }}
      >
        <i style={{ width: `${at * 100}%` }} />
      </div>
      <span>{clock(length / fps)}</span>
    </div>
  );
}
