import { displayWords, type CaptionStyle, type TextStyle } from '@cutroom/core';
import { useEffect, useState, type CSSProperties } from 'react';
import { cx } from '../lib/format';
import css from './kit.module.css';

const cast = ({ shadow }: TextStyle, scale: number): string | null => (shadow.enabled ? `${shadow.x * scale}px ${shadow.y * scale}px ${shadow.blur * scale}px ${shadow.color}` : null);

/** Text styles drawn with CSS, close enough to choose by. The real thing is drawn by the engine. */
function letters(style: TextStyle, scale: number): CSSProperties {
  const { stroke } = style;
  const shadow = cast(style, scale);
  return {
    fontFamily: `'${style.font}'`, fontWeight: style.weight, fontStyle: style.italic ? 'italic' : 'normal', fontSize: style.size * scale, lineHeight: style.lineHeight,
    letterSpacing: `${style.tracking / 1000}em`, textAlign: style.align, textTransform: style.uppercase ? 'uppercase' : 'none',
    ...(style.fillTo ? { backgroundImage: `linear-gradient(${style.fill}, ${style.fillTo})`, backgroundClip: 'text', color: 'transparent' } : { color: style.fill }),
    ...(stroke.width ? { WebkitTextStroke: `${stroke.width * 2 * scale}px ${stroke.color}`, paintOrder: 'stroke fill' } : {}),
    // With a box behind the letters, the box is what casts the shadow.
    ...(shadow && style.box.mode === 'none' ? { textShadow: shadow } : {}),
  };
}

function boxed(style: TextStyle, scale: number): CSSProperties {
  const { box } = style;
  const shadow = cast(style, scale);
  if (box.mode === 'none') return {};
  return { background: box.color, padding: `${box.padY * scale}px ${box.padX * scale}px`, borderRadius: Math.min(999, box.radius * scale), ...(shadow ? { boxShadow: shadow } : {}) };
}

/** `scale` is screen pixels per style pixel; styles are written for a 1080px wide picture. */
export function TextSample({ style, text, scale, className }: { style: TextStyle; text: string; scale: number; className?: string | undefined }) {
  const lines = text.split('\n').map((line, i) => (
    <span key={i} className={css.sampleLine} style={{ marginInline: style.align === 'left' ? '0 auto' : style.align === 'right' ? 'auto 0' : 'auto', ...(style.box.mode === 'line' ? boxed(style, scale) : {}) }}>
      {line.split(/(\*[^*]+\*)/).map((part, k) => (part.startsWith('*') && part.endsWith('*') && part.length > 2 ? <b key={k} style={{ color: style.accent }}>{part.slice(1, -1)}</b> : part))}
    </span>
  ));
  return (
    <span className={cx(css.sample, className)} style={{ ...letters(style, scale), ...(style.box.mode === 'block' ? boxed(style, scale) : {}) }}>
      {lines}
    </span>
  );
}

const SAMPLE = ['this', 'is', 'how', 'it', 'looks'];

/** How much larger a word gets while it is spoken: as in the film, less when it is long, or it would run into the ones beside it. */
const popOf = (word: string): number => 1 + Math.min(0.13, Math.max(0.05, 0.24 / (0.6 * Math.max(1, word.length))));

/** A caption style the way it behaves: with `playing`, the spoken word moves along. */
export function CaptionSample({ style, words = SAMPLE, scale, playing = false, className }: { style: CaptionStyle; words?: string[]; scale: number; playing?: boolean; className?: string | undefined }) {
  const page = words.slice(0, Math.max(1, Math.min(style.maxWords, words.length)));
  const [active, setActive] = useState(0);
  const count = style.animation === 'single' ? words.length : page.length;
  useEffect(() => {
    if (!playing) {
      // At rest the words that come one by one are all there, and half of those that light up are lit.
      setActive(style.animation === 'none' ? -1 : style.animation === 'reveal' ? count - 1 : style.animation === 'karaoke' ? Math.ceil(count / 2) - 1 : Math.min(1, count - 1));
      return;
    }
    const timer = setInterval(() => setActive((n) => (n + 1) % count), 380);
    return () => clearInterval(timer);
  }, [playing, count, style.animation]);
  const spoken = (i: number): CSSProperties => {
    if (i > active && style.animation === 'reveal') return { opacity: 0 };
    if (i > active && style.animation === 'karaoke') return { opacity: 0.5 };
    if (i !== active) return {};
    if (style.animation === 'highlight') return { color: style.activeColor };
    if (style.animation === 'pop') return { color: style.activeColor, transform: `scale(${popOf(shown[i]!)})` };
    // The box takes the place of the outline.
    if (style.animation === 'box') return { color: style.activeColor, background: style.activeBox, borderRadius: Math.max(3, style.box.radius * scale), boxShadow: `0 0 0 ${8 * scale}px ${style.activeBox}`, WebkitTextStrokeWidth: 0, textShadow: 'none' };
    return {};
  };
  // Right after a change of the style, `active` can still count the words of the one before.
  const shown = style.animation === 'single' ? [words[Math.max(0, active)] ?? words[0] ?? ''] : page;
  return (
    <span className={cx(css.sample, className)} style={{ ...letters(style, scale), ...(style.box.mode === 'none' ? {} : boxed(style, scale)) }}>
      {displayWords(shown, style.uppercase).map((word, i) => (
        <span key={i} className={css.sampleWord} style={style.animation === 'single' ? { color: style.activeColor } : spoken(i)}>{word}</span>
      ))}
    </span>
  );
}
