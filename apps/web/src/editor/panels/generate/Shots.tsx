import { fillSlots, SHOTS, type ShotType } from '@cutroom/core/marketing';
import { Clapperboard } from 'lucide-react';
import { useState } from 'react';
import { getProject } from '../../../state/project';
import { Button, Popover } from '../../../ui';
import { SearchBox } from '../parts';
import css from './generate.module.css';

/** What is known fills the gaps; the rest stays in [brackets] for the person or Claude. */
function describe(shot: ShotType): string {
  const { product } = getProject().ad;
  return fillSlots(shot.prompt, { product: product.callIt || product.name, audience: product.audiences[0]?.name });
}

/** Proven shots for ads and clips, written out for a generator. */
export function Shots({ onPick }: { onPick: (prompt: string, seconds: number) => void }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = SHOTS.filter((s) => words.every((w) => `${s.name} ${s.description} ${s.camera} ${s.stock.join(' ')}`.toLowerCase().includes(w)));
  return (
    <Popover open={open} onOpenChange={setOpen} width={320} trigger={<Button size="sm" icon={<Clapperboard size={13} />}>Shots</Button>}>
      <SearchBox value={query} onChange={setQuery} label="Find a shot: unboxing, macro, reaction…" autoFocus />
      <div className={css.shots}>
        {shown.map((shot) => (
          <button key={shot.id} type="button" onClick={() => { onPick(describe(shot), shot.seconds[1]); setOpen(false); }}>
            <b>{shot.name}</b>
            <small>{shot.description}</small>
          </button>
        ))}
        {!shown.length && <p>No shot fits these words.</p>}
      </div>
    </Popover>
  );
}
