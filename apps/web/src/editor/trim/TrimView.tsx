/** Both pictures of a cut in the place of the preview while it is trimmed, or all four around a clip that is slipped or slid. */
import { secondsToFrames, sourceTimeAt, timecode, type Project } from '@cutroom/core';
import type { Moments } from '@cutroom/engine';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { showError } from '../../state/app';
import { useProject } from '../../state/project';
import { getPlayer, useTransport } from '../../state/transport';
import { useView } from '../../state/view';
import { nameOfClip } from '../clipRows';
import { arrange, inFrames, moved, picturesAt, spare, type Shot, type Side, type Size } from './cut';
import { putDrawerBack, takeDrawer } from './drawer';
import { setSide, useTrim, type Session } from './store';
import css from './trim.module.css';

/** Height of what is written under a picture, and how wide that has to be for the time in the file. Pixels. */
const LINE = 42;
const ROOMY = 170;
const SIDES = ['before', 'after'] as const;

/** `stage` is the canvas of the player underneath: a clip that runs on is copied from there. */
export function TrimView({ room, stage }: { room: Size; stage: RefObject<HTMLCanvasElement | null> }) {
  const session = useTrim((s) => s.passing ?? s.open);
  return session && room.width > 0 ? <Pictures session={session} room={room} stage={stage} /> : null;
}

function Pictures({ session: { subject, then }, room, stage }: { session: Session; room: Size; stage: RefObject<HTMLCanvasElement | null> }) {
  const project = useProject((p) => p);
  const follow = useView((s) => s.rippleTrim);
  const { playing, by, passing } = useTrim();
  const [ready, setReady] = useState(false);
  const drawer = useRef<Moments | null>(null);
  const canvases = useRef<(HTMLCanvasElement | null)[]>([]);

  const { project: shown, pairs } = useMemo(() => picturesAt(project, subject, by, follow), [project, subject, by, follow]);
  const seq = shown.sequences[shown.activeSequenceId]!;
  const { stacked, ...size } = arrange(room, seq.width / seq.height, pairs.length, LINE);
  const scale = Math.min(2, window.devicePixelRatio || 1, seq.width / size.width);
  const pixels = { width: Math.max(2, Math.round(size.width * scale)), height: Math.max(2, Math.round(size.height * scale)) };
  const side: Side | null = subject.kind === 'cut' ? subject.side : null;
  const live = playing === 'before' || playing === 'after' ? SIDES.indexOf(playing) : -1;

  useEffect(() => {
    try {
      drawer.current = takeDrawer();
    } catch (error) {
      showError(error, 'The pictures of the cut could not be shown.');
    }
    return putDrawerBack;
  }, []);

  useEffect(() => {
    // While one clip runs, the other picture only changes when the cut itself moves.
    if (live >= 0 && (side === 'before' || side === 'after')) return;
    const moments = pairs.flat().flatMap(({ frame }, i) => (i === live ? [] : [{ frame, canvas: canvases.current[i]! }]));
    drawer.current?.show(shown, seq.id, moments, () => setReady(true));
  }, [shown, pairs, seq.id, live, side, pixels.width, pixels.height]);

  useEffect(() => {
    const player = getPlayer();
    const canvas = canvases.current[live];
    if (!player || !canvas) return;
    const ctx = canvas.getContext('2d')!;
    return player.on('frame', () => {
      // Only right after it was drawn is there something to copy.
      if (!useTransport.getState().playing) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(stage.current!, 0, 0, canvas.width, canvas.height);
    });
  }, [live, stage]);

  const choice = !passing && pairs[0]?.every((shot) => shot.clip) ? side : null;
  return (
    <div className={css.view} data-stacked={stacked} hidden={!ready || playing === 'around'}>
      {pairs.map((pair, p) => (
        <div key={p} className={css.pair}>
          {pair.map((shot, i) => {
            const n = p * 2 + i;
            const by = shot.clip && then.has(shot.clip.id) ? moved(then.get(shot.clip.id)!, shot.clip, shot.edge, seq.fps) : 0;
            return (
              <figure key={i} data-moves={shot.moves} style={{ width: size.width }}>
                <button type="button" style={size} disabled={choice === null} aria-pressed={shot.moves} title={choice === null ? undefined : i ? 'Trim only the clip after the cut' : 'Trim only the clip before the cut'} onClick={() => setSide(SIDES[i]!)}>
                  <canvas ref={(canvas) => void (canvases.current[n] = canvas)} {...pixels} aria-label={i ? 'First picture after the cut' : 'Last picture before the cut'} />
                </button>
                {shot.moves && (by !== 0 || passing) && <output>{inFrames(by)}</output>}
                <Caption project={shown} shot={shot} roomy={size.width >= ROOMY} />
              </figure>
            );
          })}
          {choice && <button type="button" className={css.seam} aria-pressed={choice === 'both'} title="Trim both: the cut moves and the length stays" onClick={() => setSide('both')} />}
        </div>
      ))}
    </div>
  );
}

function Caption({ project, shot: { frame, clip, edge }, roomy }: { project: Project; shot: Shot; roomy: boolean }) {
  if (!clip) return <figcaption><b>No clip</b></figcaption>;
  const { fps } = project.sequences[project.activeSequenceId]!;
  const more = spare(project, clip, edge);
  const name = nameOfClip(clip, clip.sequenceId ? project.sequences[clip.sequenceId] : undefined);
  return (
    <figcaption>
      <b title={name}>{name}</b>
      {more !== null && (
        <small>
          {roomy && <span title="Where this picture is in its file">{timecode(secondsToFrames(sourceTimeAt(clip, frame - clip.start, fps) - 0.5 / fps, fps), fps)}</span>}
          <span title={edge === 'end' ? 'What its file still has after this picture' : 'What its file still has before this picture'}>{more >= 0.1 ? `${more.toFixed(1)} s more` : edge === 'end' ? 'File ends here' : 'File begins here'}</span>
        </small>
      )}
    </figcaption>
  );
}
