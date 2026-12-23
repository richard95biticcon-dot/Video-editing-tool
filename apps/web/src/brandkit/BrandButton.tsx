import { Palette } from 'lucide-react';
import { create } from 'zustand';
import { useProject } from '../state/project';
import { Button, Tip } from '../ui';
import css from './brandkit.module.css';

/** The top bar draws the window, so that it opens on every page. */
export const useBrandKit = create<{ open: boolean; /** The part to begin at. */ at?: string | undefined }>(() => ({ open: false }));
export const openBrandKit = (at?: 'learned'): void => useBrandKit.setState({ open: true, at });
export const closeBrandKit = (): void => useBrandKit.setState({ open: false });

/** Opens the brand kit from anywhere. Shows whose brand it is and its colours. */
export function BrandButton() {
  const name = useProject((p) => p.brand.name);
  const colors = useProject((p) => p.brand.colors);
  return (
    <Tip label="Logo, colours, fonts and voice, used by titles, captions and the AI">
      <Button variant="ghost" size="sm" className={css.brandButton} icon={<Palette size={14} />} aria-label={name ? `Brand kit: ${name}` : 'Brand kit'} onClick={() => openBrandKit()}>
        <span>{name || 'Brand kit'}</span>
        <i aria-hidden>{colors.slice(0, 4).map((color, i) => <b key={i} style={{ background: color }} />)}</i>
      </Button>
    </Tip>
  );
}
