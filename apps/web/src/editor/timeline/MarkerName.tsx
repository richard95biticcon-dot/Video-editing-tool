/** What a marker is called and what it stands for, in a small window at its flag. */
import type { Marker } from '@cutroom/core';
import { Trash2 } from 'lucide-react';
import { useRef, type ReactElement, type SyntheticEvent } from 'react';
import { endLive, liveEdit, run } from '../../state/project';
import { IconButton, Input, Popover, Segmented } from '../../ui';
import { PLAIN_KINDS, type PlainKind } from '../inspector/marks';
import { stopNaming } from './naming';
import css from './timeline.module.css';

/** React hands what is pressed in the window on to the ruler it hangs from, which would move the playhead or open its menu. */
const keep = (e: SyntheticEvent<HTMLElement>): void => {
  if (!e.currentTarget.contains(e.target as Node)) e.stopPropagation();
};

/** `children` is the flag. */
export function MarkerName({ marker: { id: markerId, name, kind }, children }: { marker: Marker; children: ReactElement }) {
  /** The key that opened this is still down, and would fill the field. */
  const held = useRef(true);
  const remove = () => {
    stopNaming();
    run('remove_markers', { markerIds: [markerId] });
  };
  return (
    <div className={css.named} onPointerDown={keep} onContextMenu={keep}>
      <Popover open width={272} onOpenChange={(open) => !open && stopNaming()} trigger={children}>
        <form
          className={css.naming}
          onSubmit={(e) => {
            e.preventDefault();
            stopNaming();
          }}
        >
          <div>
            <Input
              autoFocus value={name} maxLength={300} aria-label="Name of the marker" placeholder={kind === 'chapter' ? 'What this chapter is about' : 'What happens here'}
              onFocus={(e) => e.currentTarget.select()} onBlur={endLive}
              onChange={(e) => liveEdit(`marker ${markerId} name`, [{ name: 'set_marker', input: { markerId, name: e.target.value } }])}
              onKeyDown={(e) => {
                e.stopPropagation();
                held.current &&= e.repeat;
                if (held.current) e.preventDefault();
              }}
            />
            <IconButton size="sm" label="Delete the marker" icon={<Trash2 size={13} />} onClick={remove} />
          </div>
          <Segmented<PlainKind> label="What it is" value={kind as PlainKind} options={PLAIN_KINDS} onChange={(next) => run('set_marker', { markerId, kind: next })} />
          {kind === 'chapter' && <p>Goes into the file you export. The export window has the times and names of all of them, to copy for under the video.</p>}
        </form>
      </Popover>
    </div>
  );
}
