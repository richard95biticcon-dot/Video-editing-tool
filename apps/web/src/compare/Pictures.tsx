/** Both cuts at the same moment: side by side, or one over the other with a line between them that can be moved. */
import { clockTime, exactFps, sameShape, sequenceDuration, type Difference, type Project, type Sequence } from '@cutroom/core';
import type { Player } from '@cutroom/engine';
import { Columns2, Pause, Play, SquareSplitHorizontal, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { makePlayer } from '../editor/preview/player';
import { keysOf } from '../keys/store';
import { dragPointer } from '../lib/pointer';
import { comboOf } from '../lib/shortcuts';
import { Empty, IconButton, Segmented, Spinner } from '../ui';
import css from './compare.module.css';
import type { Pair, Side } from './sides';
import { keepKeys, share, TimeBar } from './TimeBar';
import { Together, type Running } from './together';

export interface Cut {
  project: Project;
  seq: Sequence;
  name: string;
}
/** Where to go: the side that leads, where it plays from, and where it rests. */
export interface Aim {
  side: Side;
  from: number;
  rest: number;
}

const SIDES = ['then', 'now'] as const;
/** The line with the name over a picture, and the space between two pictures. */
const HEAD = 34;
const GAP = 14;
const NARROWEST = 300;

export function Pictures({ cuts, pair, aim, chosen }: { cuts: Record<Side, Cut>; pair: Pair; aim: Aim | null; chosen: Difference | null }) {
  const area = useRef<HTMLDivElement>(null);
  const canvases = { then: useRef<HTMLCanvasElement>(null), now: useRef<HTMLCanvasElement>(null) };
  const [room, setRoom] = useState({ width: 0, height: 0 });
  const [made, setMade] = useState<{ players: Record<Side, Player>; both: Together } | null>(null);
  const [problem, setProblem] = useState('');
  const [{ lead, frame, other, playing, waiting }, setRunning] = useState<Running>({ lead: 'now', frame: 0, other: { at: 0 }, playing: false, waiting: false });
  /** Where the line between the pictures is. Null while they are side by side. */
  const [line, setLine] = useState<number | null>(null);
  const resting = useRef(true);

  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setRoom({ width: entry!.contentRect.width, height: entry!.contentRect.height }));
    observer.observe(area.current!);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const players: Player[] = [];
    try {
      for (const side of SIDES) players.push(makePlayer(canvases[side].current!));
    } catch (error) {
      setProblem((error as Error).message);
      return () => players.forEach((p) => p.dispose());
    }
    const [then, now] = players as [Player, Player];
    const both = new Together({ then, now }, pair.places, setRunning);
    setMade({ players: { then, now }, both });
    return () => {
      both.dispose();
      players.forEach((p) => p.dispose());
    };
  }, []);

  useEffect(() => {
    if (!made) return;
    for (const side of SIDES) made.players[side].load(cuts[side].project, cuts[side].seq.id);
    made.both.setPlaces(pair.places);
  }, [made, cuts, pair]);

  const fps = exactFps(cuts.now.seq.fps);
  /** A cut is judged by what comes before it as well. */
  const start = aim ? Math.max(0, aim.from - Math.round(fps)) : 0;
  useEffect(() => {
    if (!made || !aim) return;
    const goesOn = made.players[lead].state.playing;
    made.both.pause();
    made.both.setLead(aim.side);
    if (goesOn) made.both.play(start);
    else made.both.seek(aim.rest);
    resting.current = !goesOn;
  }, [made, aim]);

  const alike = sameShape(cuts.then.seq, cuts.now.seq);
  const wipe = alike ? line : null;
  const width = wipe === null ? (room.width - GAP) / 2 : room.width;
  const sizeOf = ({ seq }: Cut) => {
    const scale = Math.max(0, Math.min(width / seq.width, (room.height - HEAD) / seq.height));
    return { width: Math.round(seq.width * scale), height: Math.round(seq.height * scale) };
  };
  const sizes = { then: sizeOf(cuts.then), now: sizeOf(cuts.now) };
  useEffect(() => {
    if (!made) return;
    const even = (n: number, most: number) => Math.max(2, Math.round(Math.min(most, n * Math.min(2, devicePixelRatio)) / 2) * 2);
    for (const side of SIDES) {
      const { seq } = cuts[side];
      if (sizes[side].width) made.players[side].resize(even(sizes[side].width, seq.width), even(sizes[side].height, seq.height));
    }
  }, [made, sizes.then.width, sizes.then.height, sizes.now.width, sizes.now.height]);

  const length = Math.max(1, sequenceDuration(cuts[lead].seq));
  const go = (to: number) => {
    resting.current = false;
    made?.both.seek(Math.min(length - 1, Math.max(0, Math.round(to))));
  };
  const toggle = () => {
    if (playing) return made?.both.pause();
    made?.both.play(resting.current ? start : undefined);
    resting.current = false;
  };
  const latest = useRef(toggle);
  latest.current = toggle;
  useEffect(() => {
    const press = (event: globalThis.KeyboardEvent) => {
      const target = event.target as HTMLElement;
      // The chosen difference has the keys after a click on it. It is there already, so the space bar plays it.
      if (event.defaultPrevented || !keysOf('edit.play').includes(comboOf(event)) || target.closest('button:not([aria-current="true"]), input, textarea, [role="listbox"]')) return;
      event.preventDefault();
      latest.current();
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, []);

  const hold = () => {
    const goesOn = playing;
    made?.both.pause();
    return () => {
      if (goesOn) made?.both.play();
    };
  };

  const at = { [lead]: frame, [lead === 'then' ? 'now' : 'then']: other.at } as Record<Side, number>;
  // The long ones lie under the short ones.
  const marks = pair.comparison.differences.filter(({ kind }) => kind !== 'frame' && kind !== 'track').sort((a, b) => b[lead].duration - a[lead].duration);
  return (
    <div className={css.pictures} onMouseDown={keepKeys}>
      <div ref={area} className={css.area} data-wipe={wipe !== null || undefined}>
        {SIDES.map((side) => (
          <div key={side} className={css.cut} data-side={side}>
            <div className={css.name} style={{ width: Math.max(sizes[side].width, Math.min(width, NARROWEST)) }}>
              <span>
                <IconButton size="sm" label={lead === side ? 'You hear this one, and its time counts' : 'Hear this one'} on={lead === side} icon={lead === side ? <Volume2 size={13} /> : <VolumeX size={13} />} onClick={() => made?.both.setLead(side)} />
                <b title={cuts[side].name}>{cuts[side].name}</b>
                <time>{clockTime(at[side] / fps)}</time>
              </span>
            </div>
            <div className={css.frame} style={sizes[side]}>
              <div className={css.picture} data-gone={(side !== lead && other.gone) || undefined} style={side === 'now' && wipe !== null ? { clipPath: `inset(0 0 0 ${wipe * 100}%)` } : undefined}>
                <canvas ref={canvases[side]} aria-label={cuts[side].name} />
              </div>
              {side !== lead && other.gone && <span className={css.gone}>Not in this one</span>}
              {side === 'now' && wipe !== null && <Line at={wipe} onChange={setLine} />}
              {wipe === null && <button type="button" className={css.surface} tabIndex={-1} aria-label={playing ? 'Pause' : 'Play'} onClick={toggle} />}
            </div>
          </div>
        ))}
        {(waiting || !made) && !problem && <span className={css.waiting}><Spinner size={18} /></span>}
        {problem && <div className={css.problem}><Empty title="The pictures cannot be shown.">{problem} The list beside them works all the same.</Empty></div>}
      </div>
      <div className={css.bar}>
        <IconButton label={playing ? 'Pause' : 'Play both'} shortcut="edit.play" icon={playing ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" />} disabled={!made} onClick={toggle} />
        <time>{clockTime(frame / fps)}</time>
        <TimeBar at={frame} most={length - 1} steps={[Math.round(fps), 1]} say={(at) => clockTime(at / fps)} onSeek={go} onHold={hold}>
          {marks.map((d) => <u key={d.id} data-on={d.id === chosen?.id || undefined} style={{ left: `${Math.min(1, d[lead].at / length) * 100}%`, width: `${Math.min(1, d[lead].duration / length) * 100}%` }} />)}
        </TimeBar>
        <time>{clockTime(length / fps)}</time>
        <Segmented
          label="How the pictures are shown" value={wipe === null ? 'beside' : 'wipe'} onChange={(value) => setLine(value === 'wipe' ? 0.5 : null)}
          options={[{ value: 'beside', label: <Columns2 size={14} />, title: 'Side by side' }, { value: 'wipe', label: <SquareSplitHorizontal size={14} />, title: alike ? 'One over the other, with a line to move' : 'One over the other: not possible, because they have different shapes', disabled: !alike }]}
        />
      </div>
    </div>
  );
}

/** The earlier picture is left of the line, today's is right of it. */
function Line({ at, onChange }: { at: number; onChange: (at: number) => void }) {
  return (
    <div
      className={css.line} role="slider" tabIndex={0} aria-label="Line between the two pictures" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(at * 100)}
      onPointerDown={(event) => {
        const box = event.currentTarget;
        onChange(share(event, box));
        dragPointer(event, { move: (m) => onChange(share(m.event, box)), threshold: 0 });
      }}
      onKeyDown={(event) => {
        const to = { ArrowLeft: at - 0.02, ArrowRight: at + 0.02, Home: 0, End: 1 }[event.key];
        if (to === undefined) return;
        event.preventDefault();
        onChange(Math.min(1, Math.max(0, to)));
      }}
    >
      <i style={{ left: `${at * 100}%` }} />
    </div>
  );
}
