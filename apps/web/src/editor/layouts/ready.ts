/** Which panels are open, what they show and how much room each gets. Five arrangements come with the app; the rest are a person's own. */
import type { ViewState } from '../../state/view';

/** What a layout decides. Zoom, tools and the like stay as they are. */
const PARTS = ['leftTab', 'leftOpen', 'leftWidth', 'rightTab', 'rightOpen', 'rightWidth', 'timelineHeight', 'scopes', 'clipList', 'clipListWidth', 'notes'] as const;

export type Arrangement = Pick<ViewState, (typeof PARTS)[number]> & {
  /** The page of the left panel, if it has several: the mixer of the audio panel. */
  page?: string;
};

/** The window it has to fit into, in pixels. */
export interface Room {
  width: number;
  height: number;
}

export interface ReadyLayout {
  id: string;
  name: string;
  about: string;
  /** Parts of the inspector that are open in it. The first one is brought into view. */
  parts?: readonly string[];
  arrange: (room: Room) => Arrangement;
}

/** A share of the window, and never less than a panel needs. */
const part = (whole: number, share: number, least: number): number => Math.max(least, Math.round(whole * share));

const ready = (id: string, name: string, about: string, own: (room: Room) => Partial<Arrangement>, parts?: readonly string[]): ReadyLayout => ({
  id, name, about, ...(parts ? { parts } : {}),
  arrange: (room) => ({
    leftTab: 'media', leftOpen: true, leftWidth: part(room.width, 0.236, 260), rightTab: 'inspector', rightOpen: true, rightWidth: part(room.width, 0.23, 280),
    timelineHeight: part(room.height, 0.38, 200), scopes: [], clipList: false, clipListWidth: 300, notes: false, ...own(room),
  }),
});

export const READY: readonly ReadyLayout[] = [
  ready('cut', 'Cutting', 'The library beside the picture, and a tall timeline.', ({ height }) => ({ page: 'library', timelineHeight: part(height, 0.46, 240) })),
  ready('words', 'Words and captions', 'The transcript, wide enough to read and cut in.', ({ width, height }) => ({ leftTab: 'transcript', leftWidth: part(width, 0.34, 400), rightWidth: part(width, 0.21, 280), timelineHeight: part(height, 0.28, 180) })),
  ready('colour', 'Colour', 'A large picture with its scopes, and wide colour settings.', ({ width, height }) => ({ leftOpen: false, rightWidth: part(width, 0.3, 340), timelineHeight: part(height, 0.24, 160), scopes: ['waveform', 'vectors'] }), ['color', 'color.wheels']),
  ready('sound', 'Sound', 'The mixer, and room for every track.', ({ width, height }) => ({ leftTab: 'audio', page: 'mixer', leftWidth: part(width, 0.3, 360), rightWidth: part(width, 0.21, 280), timelineHeight: part(height, 0.5, 280) }), ['sound']),
  ready('review', 'Review', 'The picture as large as it goes, with the notes beside it.', ({ height }) => ({ leftOpen: false, rightOpen: false, notes: true, timelineHeight: part(height, 0.18, 140) })),
];

export const partsOf = (view: ViewState): Arrangement => Object.fromEntries(PARTS.map((key) => [key, view[key]])) as unknown as Arrangement;

/** What is closed does not count: how wide it would be is not to be seen. */
export function looksLike(a: Arrangement, b: Arrangement): boolean {
  const seen = ({ leftOpen, leftTab, leftWidth, page, rightOpen, rightTab, rightWidth, timelineHeight, scopes, clipList, clipListWidth, notes }: Arrangement) =>
    JSON.stringify([leftOpen && [leftTab, leftWidth, page ?? null], rightOpen && [rightTab, rightWidth], timelineHeight, notes || scopes, clipList && clipListWidth, notes]);
  return seen(a) === seen(b);
}
