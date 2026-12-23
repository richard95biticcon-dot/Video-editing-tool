/** What the media panel is showing. Kept outside the component, so that it is still there after a visit to another panel. */
import type { Feed, SavedSearch } from '@cutroom/core';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { perProject } from '../../../state/perProject';
import { getProject } from '../../../state/project';
import { filtered, NO_FILTERS, questionOf, type Filters, type SortKey } from './listing';
import type { Marks } from './source';

export type MediaDialog = { type: 'details'; ids: string[] } | { type: 'delete'; ids: string[] } | { type: 'link'; feeds?: Feed[] } | { type: 'doubles'; ids: string[] } | { type: 'roles'; ids: string[] } | { type: 'layers'; id: string };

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
  /** The saved search that is open. */
  search: string | null;
  /** Files, folders and saved searches. */
  picked: string[];
  /** Where the arrow keys are. */
  lead: string | null;
  /** Where a selection with shift began. */
  anchor: string | null;
  /** The file or folder whose name is being typed. */
  renaming: string | null;
  /** The file in the source viewer. */
  source: string | null;
  /** A moment the viewer should go to, in seconds. It clears this once it is there. */
  moment: number | null;
  /** The viewer as a large window. */
  large: boolean;
  marks: Record<string, Marks>;
  dialog: MediaDialog | null;
}

export const useMedia = create<MediaState>()(
  persist(
    (): MediaState => ({
      tab: 'library', layout: 'grid', size: 100, sort: 'newest', viewerHeight: 300, binId: null, query: '', filters: NO_FILTERS, search: null,
      picked: [], lead: null, anchor: null, renaming: null, source: null, moment: null, large: false, marks: {}, dialog: null,
    }),
    { name: 'cutroom.media', version: 1, partialize: ({ layout, size, sort, viewerHeight }) => ({ layout, size, sort, viewerHeight }) },
  ),
);
export const setMedia = useMedia.setState;
perProject(useMedia, 'binId', 'query', 'filters', 'search', 'picked', 'lead', 'anchor', 'renaming', 'source', 'moment', 'large', 'dialog');
// Whoever empties the field has left the saved search. What is typed next is another one, and no change to it.
useMedia.subscribe(({ search, query, filters }) => {
  if (search && !query.trim() && !filtered(filters)) setMedia({ search: null });
});

export function openFolder(binId: string | null): void {
  setMedia({ binId, query: '', filters: NO_FILTERS, search: null, picked: [], lead: null, anchor: null });
}

export function openSearch(search: SavedSearch): void {
  setMedia({ ...questionOf(search, getProject().bins), search: search.id, picked: [], lead: null, anchor: null });
}

/** Where the source viewer stood in each file, in seconds, so that coming back to one goes on from there. */
export const places = new Map<string, number>();

export function openSource(assetId: string | null, moment: number | null = null): void {
  setMedia({ source: assetId, moment, ...(assetId ? {} : { large: false }) });
}
