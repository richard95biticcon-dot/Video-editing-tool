import type { Marker } from '@cutroom/core';

export const MARKER_KINDS: Record<Marker['kind'], string> = { note: 'Note', chapter: 'Chapter', beat: 'Beat', todo: 'To do' };
