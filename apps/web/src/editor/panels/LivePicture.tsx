import { memo, useEffect, useRef } from 'react';
import { useFrames } from './motion';
import css from './parts.module.css';
import { useSize } from './parts';
import { paint, register, soon, type Scene } from './stage';

interface LivePictureProps {
  scene: Scene | null;
  /** Seconds into the scene that are shown while nothing moves. */
  rest: number;
  /** Seconds after which the scene starts again. Zero for one that never moves. */
  length: number;
  active: boolean;
}

/** A scene on a card, drawn by the engine. It plays while `active`. */
export const LivePicture = memo(function LivePicture({ scene, rest, length, active }: LivePictureProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { width, height } = useSize(canvas);
  const moving = active && length > 0;

  const draw = (seconds: number) => {
    const target = canvas.current;
    if (!target || !scene || !width) return;
    const ratio = Math.min(2, devicePixelRatio);
    const [w, h] = [Math.round(width * ratio), Math.round(height * ratio)];
    if (target.width !== w || target.height !== h) Object.assign(target, { width: w, height: h });
    paint(target, scene, seconds);
  };
  const latest = useRef(draw);
  latest.current = draw;

  useEffect(() => {
    if (moving || !scene || !width) return;
    const redraw = () => latest.current(rest);
    const forget = register(redraw);
    const cancel = soon(redraw);
    return () => {
      cancel();
      forget();
    };
  }, [scene, rest, width, height, moving]);
  useFrames(moving, (seconds) => seconds !== null && draw(seconds % length));

  return <canvas ref={canvas} className={css.live} />;
});
