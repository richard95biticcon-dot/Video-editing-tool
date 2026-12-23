/** The cover as it will be. Its words can be dragged, and moved with the arrow keys. */
import { coverClip, gridCrop, makeClip, makeTrack, type CoverTitle, type Project, type Sequence } from '@cutroom/core';
import { loadFonts } from '@cutroom/engine';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { useProject } from '../../state/project';
import { Spinner } from '../../ui';
import { LivePicture } from '../panels/LivePicture';
import { sceneOf, type Scene } from '../panels/stage';
import css from './cover.module.css';

/** This near to the middle, as a fraction of the frame, the words jump into it. */
const NEAR = 0.012;
const [STEP, STRIDE] = [0.005, 0.05];
const inside = (v: number): number => Math.min(0.5, Math.max(-0.5, v));

function sceneFor({ width, height }: Sequence, assets: Project['assets'], base: ImageData | null, title: CoverTitle | undefined): Scene {
  const still = base && new OffscreenCanvas(base.width, base.height);
  still?.getContext('2d')!.putImageData(base!, 0, 0);
  const tracks = [
    ...(still ? [makeTrack('video', { clips: [makeClip('image', { id: 'still', start: 0, duration: 1, assetId: 'still', fit: 'cover' })] })] : []),
    ...(title ? [makeTrack('video', { clips: [coverClip(title)] })] : []),
  ];
  const scene = sceneOf(tracks, still ? { still } : {}, { sequence: { width, height } });
  const fonts = Object.fromEntries(Object.values(assets).filter((a) => a.kind === 'font').map((a) => [a.id, a]));
  return { ...scene, project: { ...scene.project, assets: { ...scene.project.assets, ...fonts } } };
}

interface PreviewProps {
  seq: Sequence;
  /** The moment without the title. Null until it is drawn. */
  base: ImageData | null;
  /** The next moment is on its way. */
  busy: boolean;
  title: CoverTitle | undefined;
  onMove: (x: number, y: number) => void;
}

export function Preview({ seq, base, busy, title, onMove }: PreviewProps) {
  const assets = useProject((p) => p.assets);
  const scene = useMemo(() => sceneFor(seq, assets, base, title), [seq.width, seq.height, assets, base, title]);
  const [shown, setShown] = useState<Scene | null>(null);
  const [held, setHeld] = useState(false);
  const from = useRef({ x: 0, y: 0, left: 0, top: 0 });
  const crop = gridCrop(seq);

  useEffect(() => {
    let live = true;
    // Without its font the title would be drawn in another one. If the font cannot be had, that is better than nothing.
    void loadFonts(scene.project, 'card').catch(() => {}).then(() => live && setShown(scene));
    return () => void (live = false);
  }, [scene]);

  const take = (e: PointerEvent<HTMLDivElement>) => {
    if (!title || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    from.current = { x: title.x, y: title.y, left: e.clientX, top: e.clientY };
    setHeld(true);
  };
  const drag = (e: PointerEvent<HTMLDivElement>) => {
    if (!held) return;
    const { width, height } = e.currentTarget.getBoundingClientRect();
    const { x, y, left, top } = from.current;
    const across = inside(x + (e.clientX - left) / width);
    onMove(Math.abs(across) < NEAR && !e.altKey ? 0 : across, inside(y + (e.clientY - top) / height));
  };
  const nudge = (e: KeyboardEvent) => {
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!title || !way) return;
    e.preventDefault();
    e.stopPropagation();
    const by = e.shiftKey ? STRIDE : STEP;
    onMove(inside(title.x + way[0]! * by), inside(title.y + way[1]! * by));
  };

  return (
    <div className={css.preview} data-wide={seq.width > seq.height || undefined} data-held={held || undefined} data-title={!!title || undefined} style={{ aspectRatio: `${seq.width} / ${seq.height}` }}
      role="group" tabIndex={title ? 0 : -1} aria-label={title ? 'The cover. Drag the words, or move them with the arrow keys.' : 'The cover'} aria-busy={busy}
      onPointerDown={take} onPointerMove={drag} onPointerUp={() => setHeld(false)} onPointerCancel={() => setHeld(false)} onKeyDown={nudge}
    >
      <LivePicture scene={shown} rest={0} length={0} active={false} />
      {held && title?.x === 0 && <i className={css.middle} />}
      {title && crop < 1 && <i className={css.page} style={{ inset: `${(1 - crop) * 50}% 0` }} />}
      {!base && <Spinner size={18} />}
    </div>
  );
}
