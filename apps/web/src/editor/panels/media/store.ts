/** What the media panel is showing. Kept outside the component, so that it is still there after a visit to another panel. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { NO_FILTERS, type Filters, type SortKey } from './listing';
import type { Marks } from './source';

export type MediaDialog = { type: 'details'; ids: string[] } | { type: 'delete'; ids: string[] } | { type: 'link' };

interface MediaState {
  tab: 'library' | 'stock';
  layout: 'grid' | 'list';
  /** Wished width of a picture in the grid. */
  size: number;
  sort: SortKey;
  viewerHeight: number;
  binId: string | null;
  query: string;
  filters: Filters;
  /** Files and folders. */
  picked: string[];
  /** Where the arrow keys are. */
  lead: string | null;
  /** Where a selection with shift began. */
  anchor: string | null;
  /** The file or folder whose name is being typed. */
  renaming: string | null;
  /** The file in the source viewer. */
  source: string | null;
  /** The viewer as a large window. */
  large: boolean;
  marks: Record<string, Marks>;
  dialog: MediaDialog | null;
}

export const useMedia = create<MediaState>()(
  persist(
    (): MediaState => ({
      tab: 'library', layout: 'grid', size: 100, sort: 'newest', viewerHeight: 300, binId: null, query: '', filters: NO_FILTERS,
      picked: [], lead: null, anchor: null, renaming: null, source: null, large: false, marks: {}, dialog: null,
    }),
    { name: 'cutroom.media', version: 1, partialize: ({ layout, size, sort, viewerHeight }) => ({ layout, size, sort, viewerHeight }) },
  ),
);
export const setMedia = useMedia.setState;

export function openFolder(binId: string | null): void {
  setMedia({ binId, query: '', filters: NO_FILTERS, picked: [], lead: null, anchor: null });
}

export function openSource(assetId: string | null): void {
  setMedia({ source: assetId, ...(assetId ? {} : { large: false }) });
}
