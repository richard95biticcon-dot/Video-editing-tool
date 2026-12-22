import { CAPTION_PRESETS, displayWord, type CaptionStyle } from '@cutroom/core';
import { useMemo, useState } from 'react';
import { CaptionSample } from '../../../kit';
import css from './captions.module.css';

const ROOM = { width: 112, height: 50 };
/** Width of an average letter as a share of the font size. The rest are close to 0.58. */
const LETTER: Record<string, number> = { Anton: 0.44, Bangers: 0.47, 'Archivo Black': 0.72, 'Playfair Display': 0.5, 'JetBrains Mono': 0.62 };

/** How large a style can be drawn in a tile without its longest line running over the edge. */
export function fitCaption(style: CaptionStyle, words: string[]): number {
  const shown = words.slice(0, style.maxWords);
  const lines = Math.min(style.maxLines, shown.length > 3 ? 2 : 1);
  const longest = style.animation === 'single' ? Math.max(...words.map((w) => w.length)) : Math.max(Math.ceil(shown.join(' ').length / lines) + 2, ...shown.map((w) => displayWord(w, false).length));
  const padding = style.box.mode === 'none' ? 0 : style.box.padX * 2;
  return Math.min(0.24, ROOM.width / (longest * style.size * (LETTER[style.font] ?? 0.58) * (style.uppercase ? 1.14 : 1) + padding), ROOM.height / (lines * style.size * style.lineHeight + style.box.padY * 2));
}

/** All caption styles in their real look. The one under the pointer plays. */
export function PresetGrid({ value, onChange, words }: { value: string | null; onChange: (id: string) => void; words: string[] }) {
  const [over, setOver] = useState<string | null>(null);
  const sizes = useMemo(() => new Map(CAPTION_PRESETS.map((p) => [p.id, fitCaption(p.style, words)])), [words]);
  return (
    <div className={css.presets} role="radiogroup" aria-label="Caption style">
      {CAPTION_PRESETS.map((p) => (
        <button
          key={p.id}
          type="button"
          role="radio"
          aria-checked={p.id === value}
          title={p.use}
          onClick={() => onChange(p.id)}
          onPointerEnter={() => setOver(p.id)}
          onPointerLeave={() => setOver(null)}
          onFocus={() => setOver(p.id)}
          onBlur={() => setOver(null)}
        >
          <span><CaptionSample style={p.style} words={words.slice(0, Math.max(4, p.style.maxWords))} scale={sizes.get(p.id)!} playing={over === p.id} className={css.sample} /></span>
          <small>{p.name}</small>
        </button>
      ))}
    </div>
  );
}
