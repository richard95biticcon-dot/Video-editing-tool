import type { BeatRole } from '@cutroom/core/marketing';
import { cx } from '../../../lib/format';
import { ROLE_NAMES } from '../craft/script';
import css from './parts.module.css';

/** What a beat does for the ad. The balance between these is what separates one structure from another. */
export const TONES: Record<BeatRole, 'hook' | 'trouble' | 'product' | 'proof' | 'ask'> = {
  hook: 'hook', problem: 'trouble', agitate: 'trouble', story: 'trouble', turn: 'product', mechanism: 'product', demo: 'product', benefit: 'product', comparison: 'product', proof: 'proof', objection: 'proof', offer: 'ask', cta: 'ask',
};

interface Part {
  id: string;
  role: BeatRole;
  name: string;
  seconds: number;
}

/** The script as a strip: how long every beat takes, and what it is there for. */
export function BeatBar({ beats, openId, playingId, onOpen, className }: { beats: Part[]; openId?: string | null; playingId?: string | null; onOpen?: (id: string) => void; className?: string }) {
  let at = 0;
  return (
    <div className={cx(css.strip, className)} data-still={!onOpen || undefined}>
      {beats.map((b) => {
        const from = at;
        at += b.seconds;
        const label = b.name || ROLE_NAMES[b.role];
        const title = `${label}, ${from.toFixed(1)} to ${at.toFixed(1)} s`;
        return onOpen
          ? <button key={b.id} type="button" style={{ flexGrow: b.seconds }} data-tone={TONES[b.role]} data-open={b.id === openId || undefined} data-playing={b.id === playingId || undefined} title={title} aria-label={title} onClick={() => onOpen(b.id)}><span>{label}</span><small>{b.seconds.toFixed(1)}</small></button>
          : <i key={b.id} style={{ flexGrow: b.seconds }} data-tone={TONES[b.role]} />;
      })}
    </div>
  );
}
