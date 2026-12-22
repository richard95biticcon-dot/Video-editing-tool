/** Which part of the frame stays visible once a platform draws its buttons and captions over it. */
import { aspectOf } from './defaults';
import { refScale } from './layout';
import { PLATFORMS } from './marketing/platforms';
import type { Placement } from './marketing/types';
import type { CaptionStyle, Project, Sequence } from './types';

/** Insets from each edge as fractions of the frame. */
export interface SafeArea {
  top: number;
  bottom: number;
  left: number;
  right: number;
  /** Placements the margins come from. */
  placements: Placement[];
}

type Shape = Pick<Sequence, 'width' | 'height' | 'placement'>;

/** Every placement that takes this shape of video, best match first. */
export function placementsFor(seq: Shape, platforms: readonly string[] = []): Placement[] {
  const shape = aspectOf(seq.width, seq.height);
  const all = PLATFORMS.flatMap((p) => p.placements.map((placement) => ({ placement, wanted: platforms.includes(p.id) }))).filter((x) => x.placement.aspect === shape);
  return [...all.filter((x) => x.wanted), ...all.filter((x) => !x.wanted)].map((x) => x.placement);
}

/** Where the project's videos are headed. Clips go to all three short-video feeds. */
export const targetPlatforms = (project: Pick<Project, 'kind' | 'ad'>): string[] => (project.kind === 'ad' ? project.ad.platforms : ['instagram', 'tiktok', 'youtube']);

/**
 * The chosen placement's margins, or, when none is chosen, the strictest margins among the platforms the video is for:
 * one file usually runs in several places. Null when no platform uses this shape.
 */
export function safeArea(seq: Shape, platforms: readonly string[] = []): SafeArea | null {
  const matching = placementsFor(seq, platforms);
  const chosen = seq.placement ? matching.filter((p) => p.id === seq.placement) : [];
  const wanted = matching.filter((p) => PLATFORMS.some((x) => platforms.includes(x.id) && x.placements.includes(p)));
  const placements = chosen.length ? chosen : wanted.length ? wanted : matching.slice(0, 1);
  if (!placements.length) return null;
  const most = (side: 'top' | 'bottom' | 'left' | 'right') => Math.max(...placements.map((p) => p.safe[side] / (side === 'top' || side === 'bottom' ? p.height : p.width)));
  return { top: most('top'), bottom: most('bottom'), left: most('left'), right: most('right'), placements };
}

/** Moves something that is `height` tall (a fraction of the frame) just far enough to be clear of the margins. */
export function keepSafe(y: number, height: number, area: SafeArea | null): number {
  if (!area) return y;
  const top = -0.5 + area.top + height / 2;
  const bottom = 0.5 - area.bottom - height / 2;
  return top > bottom ? (top + bottom) / 2 : Math.min(bottom, Math.max(top, y));
}

/** Height of a full caption block as a fraction of the frame. */
export function captionHeight(style: CaptionStyle, seq: Pick<Sequence, 'width' | 'height'>): number {
  const padding = style.box.mode === 'none' ? 0 : style.box.padY * 2;
  return ((style.size * style.lineHeight * style.maxLines + padding) * refScale(seq)) / seq.height;
}

/** Whether the captions would sit under the app's own buttons. */
export function captionsCovered(style: CaptionStyle, seq: Shape, area: SafeArea | null): boolean {
  return Math.abs(keepSafe(style.y, captionHeight(style, seq), area) - style.y) > 0.004;
}
