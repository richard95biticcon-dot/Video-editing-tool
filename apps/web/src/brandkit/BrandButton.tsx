import { Palette } from 'lucide-react';
import { useState } from 'react';
import { useProject } from '../state/project';
import { Button, Tip } from '../ui';
import { BrandKitDialog } from './BrandKitDialog';
import css from './brandkit.module.css';

/** Opens the brand kit from anywhere. Shows whose brand it is and its colours. */
export function BrandButton() {
  const [open, setOpen] = useState(false);
  const name = useProject((p) => p.brand.name);
  const colors = useProject((p) => p.brand.colors);
  return (
    <>
      <Tip label="Logo, colours, fonts and voice, used by titles, captions and the AI">
        <Button variant="ghost" size="sm" className={css.brandButton} icon={<Palette size={14} />} aria-label={name ? `Brand kit: ${name}` : 'Brand kit'} onClick={() => setOpen(true)}>
          <span>{name || 'Brand kit'}</span>
          <i aria-hidden>{colors.slice(0, 4).map((color, i) => <b key={i} style={{ background: color }} />)}</i>
        </Button>
      </Tip>
      <BrandKitDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}
