import { useMemo } from 'react';
import type { Catalog } from '@guild/shared';
import { Tag, pluralize } from '@/ui';
import { groupByCategory } from '../lib/catalog.ts';

export interface TrackPickerProps {
  catalog: Catalog;
  /** Selected track ids. */
  value: ReadonlyArray<string>;
  onChange: (next: string[]) => void;
  disabled?: boolean;
}

const LINK_BUTTON =
  'touch-target shrink-0 rounded-sm text-caption font-semibold text-brand-text underline decoration-brand-text/40 underline-offset-4 hover:decoration-current disabled:opacity-50';

/** A long track title wraps onto a second line on a narrow screen instead of being cut off. */
const CHIP = 'h-auto min-h-9 rounded-[1.125rem] py-1.5 text-left whitespace-normal [&>span]:whitespace-normal';

/**
 * Interests: every track of the library as a toggle, grouped by category. Each group is a fieldset,
 * each track a real toggle button, so the whole picker works with Tab, Space and a screen reader.
 */
export function TrackPicker({ catalog, value, onChange, disabled = false }: TrackPickerProps) {
  const groups = useMemo(() => groupByCategory(catalog), [catalog]);
  const selected = useMemo(() => new Set(value), [value]);

  // Keep the catalog's order, so the saved list reads the same whatever order it was picked in.
  // Ids the catalog no longer lists are kept as they are: the member's choice is not ours to drop.
  const commit = (next: ReadonlySet<string>) => {
    const known = catalog.tracks.filter((track) => next.has(track.id)).map((track) => track.id);
    const unknown = [...next].filter((id) => !catalog.tracks.some((track) => track.id === id));
    onChange([...known, ...unknown]);
  };

  const setTracks = (trackIds: ReadonlyArray<string>, on: boolean) => {
    const next = new Set(selected);
    for (const id of trackIds) {
      if (on) next.add(id);
      else next.delete(id);
    }
    commit(next);
  };

  return (
    <div className="flex flex-col gap-6">
      {groups.map((group) => {
        const ids = group.tracks.map((track) => track.id);
        const count = ids.filter((id) => selected.has(id)).length;
        const all = count === ids.length;
        return (
          <fieldset key={group.category.id} className="min-w-0" disabled={disabled}>
            <legend className="float-left mb-2.5 flex w-full items-baseline justify-between gap-3">
              <span className="min-w-0">
                <span className="block text-subheading text-fg">{group.category.title}</span>
                <span className="block text-caption text-muted">{count > 0 ? `${count} of ${ids.length} picked` : pluralize(ids.length, 'track')}</span>
              </span>
              <button
                type="button"
                className={LINK_BUTTON}
                onClick={() => setTracks(ids, !all)}
                aria-label={all ? `Clear all of ${group.category.title}` : `Pick all of ${group.category.title}`}
              >
                {all ? 'Clear' : 'Pick all'}
              </button>
            </legend>
            <div className="clear-both flex flex-wrap gap-2">
              {group.tracks.map((track) => (
                <Tag key={track.id} selected={selected.has(track.id)} onSelectedChange={(on) => setTracks([track.id], on)} disabled={disabled} className={CHIP}>
                  {track.title}
                </Tag>
              ))}
            </div>
          </fieldset>
        );
      })}
    </div>
  );
}
