import type { Marker } from '@cutroom/core';

export const MARKER_KINDS: Record<Marker['kind'], string> = { note: 'Note', chapter: 'Chapter', beat: 'Beat', todo: 'To do', feedback: 'Feedback' };
/** What a marker can be turned into. Feedback carries words of its own, so it is none of them. */
export type PlainKind = Exclude<Marker['kind'], 'feedback'>;
export const PLAIN_KINDS = (['note', 'chapter', 'beat', 'todo'] as const).map((value) => ({ value, label: MARKER_KINDS[value] }));
