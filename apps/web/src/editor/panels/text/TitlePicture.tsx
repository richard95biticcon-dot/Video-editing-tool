import { STILL, motionPreset, type BrandKit, type TextStyle, type TitlePreset } from '@cutroom/core';
import { memo, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { brandedTitle } from '../../../brandkit';
import { TextSample } from '../../../kit';
import { motionStyle, movesAt, useFrames, type Moves } from '../motion';
import { useSize } from '../parts';
import css from './text.module.css';
import { revealed } from './words';

/** Screen pixels per style pixel while measuring. The result is then scaled to the card. */
const DRAWN = 0.2;
/** Parts of the preset's own line width that may be tried to fill a small card better. */
const WRAPS = [1, 0.7, 0.45];

/** Counts finished font downloads: text measured before its font was there has to be measured again. */
export function useFontLoads(): number {
  const [count, setCount] = useState(0);
  useLayoutEffect(() => {
    const loaded = () => setCount((n) => n + 1);
    document.fonts.addEventListener('loadingdone', loaded);
    return () => document.fonts.removeEventListener('loadingdone', loaded);
  }, []);
  return count;
}

const timed = (id: string | undefined) => (id ? { id, seconds: motionPreset(id)?.seconds ?? 0 } : undefined);

interface TitlePictureProps {
  preset: TitlePreset;
  text: string;
  brand: BrandKit;
  fonts: number;
  active: boolean;
}

/** A title preset with these words in the brand's look. */
export const TitlePicture = memo(function TitlePicture({ preset, brand, ...rest }: TitlePictureProps) {
  const style = useMemo(() => brandedTitle(preset.id, brand), [preset.id, brand]);
  const moves = useMemo(() => ({ in: timed(preset.motionIn), loop: timed(preset.motionLoop) }), [preset]);
  return <StyledTitle style={style} wrap={preset.width} moves={moves} {...rest} />;
});

interface StyledTitleProps extends Omit<TitlePictureProps, 'preset' | 'brand'> {
  style: TextStyle;
  /** The width of its lines, as a fraction of the frame. */
  wrap: number;
  moves: Moves;
}

/** A title as large as its card allows. While `active` it plays the way it enters. */
export const StyledTitle = memo(function StyledTitle({ style, wrap: across, moves, text, fonts, active }: StyledTitleProps) {
  const stage = useRef<HTMLSpanElement>(null);
  const mover = useRef<HTMLSpanElement>(null);
  const fit = useRef<HTMLSpanElement>(null);
  const { width, height } = useSize(stage);
  const [part, setPart] = useState<string | null>(null);

  useLayoutEffect(() => {
    const box = fit.current;
    const title = box?.firstElementChild as HTMLElement | null | undefined;
    if (!box || !title || !width) return;
    // Large styles look larger than small ones, but small print stays readable.
    const limit = (8 + style.size * 0.12) / (style.size * DRAWN);
    const wrap = (share: number) => {
      box.style.width = `${across * 1080 * DRAWN * share}px`;
      return { share, scale: Math.min(limit, (width * 0.88) / title.offsetWidth, (height * 0.8) / title.offsetHeight) };
    };
    const best = WRAPS.map(wrap).reduce((a, b) => (b.scale > a.scale * 1.12 ? b : a));
    wrap(best.share);
    box.style.transform = `scale(${best.scale})`;
  }, [width, height, style, across, text, fonts]);

  useFrames(active, (seconds) => {
    const length = (moves.in?.seconds ?? 0) + 1.8;
    const state = seconds === null ? STILL : movesAt(moves, seconds % length, length);
    if (mover.current) Object.assign(mover.current.style, motionStyle(state));
    setPart(state.chars < 1 ? revealed(text, 'chars', state.chars) : state.words < 1 ? revealed(text, 'words', state.words) : null);
  });

  return (
    <span ref={stage} className={css.stage}>
      <span ref={mover}>
        <span ref={fit} className={css.fit}>
          <TextSample style={part === null ? style : { ...style, accent: 'transparent', shadow: { ...style.shadow, enabled: false } }} text={part ?? text} scale={DRAWN} />
        </span>
      </span>
    </span>
  );
});
