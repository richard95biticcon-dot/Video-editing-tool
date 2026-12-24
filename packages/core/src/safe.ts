/** Which part of the frame stays visible once a platform draws its buttons and captions over it. */
import { aspectOf } from './defaults';
import { refScale, type Box } from './layout';
import { PLATFORMS } from './marketing/platforms';
import type { Placement } from './marketing/types';
import type { CaptionStyle, Project, Sequence } from './types';

/** Insets from each edge as fractions of the frame. */
export interface SafeArea {
  top: number;
  bottom: number;
  left: number;
  right: number;
  /** Placements the margins come from. None where no app lies over the picture. */
  placements: Placement[];
}

/** What stays free where nothing covers a post: the outer edge, which some screens cut off. */
const EDGE = 0.05;

type Shape = Pick<Sequence, 'width' | 'height' | 'placement' | 'clearOf'>;

/** Every placement that takes this shape of video, best match first. */
export function placementsFor(seq: Shape, platforms: readonly string[] = []): Placement[] {
  const shape = aspectOf(seq.width, seq.height);
  const all = PLATFORMS.flatMap((p) => p.placements.map((placement) => ({ placement, wanted: platforms.includes(p.id) }))).filter((x) => x.placement.aspect === shape);
  return [...all.filter((x) => x.wanted), ...all.filter((x) => !x.wanted)].map((x) => x.placement);
}

/** "TikTok In-Feed ads": what a place is called where its platform is not named beside it. */
export const placeName = (placement: Placement): string =>
  `${PLATFORMS.find((p) => p.placements.some((x) => x.id === placement.id))!.name.replace(/ (ads|organic)$/, '')} ${placement.name}`;

/** Where normal posts go: to all three short-video feeds. */
const FEEDS = ['instagram', 'tiktok', 'youtube'];

/** Where the project's videos are headed. */
export const targetPlatforms = (project: Pick<Project, 'kind' | 'ad'>): string[] => (project.kind === 'ad' ? project.ad.platforms : FEEDS);

/** Whether a video is a clip that was cut from a longer recording in the Clips studio, or another version of one. */
export const fromMoment = ({ clip }: Pick<Project, 'clip'>, { id, madeFrom }: Pick<Sequence, 'id' | 'madeFrom'>): boolean =>
  clip.candidates.some(({ sequenceId }) => sequenceId && (sequenceId === id || sequenceId === madeFrom));

/** Whether a video runs as an ad. Unless somebody said so, that is what an ads project holds, but for the clips that were cut from a recording there. */
export const runsAsAd = (project: Pick<Project, 'kind' | 'clip'>, seq: Pick<Sequence, 'id' | 'runsAs' | 'madeFrom' | 'variant'>): boolean =>
  seq.runsAs ? seq.runsAs === 'ad' : !!seq.variant || (project.kind === 'ad' && !fromMoment(project, seq));

/** Where this one video is headed. */
export const platformsFor = (project: Pick<Project, 'kind' | 'ad' | 'clip'>, seq: Sequence): string[] => (runsAsAd(project, seq) ? targetPlatforms(project) : FEEDS);

/**
 * The chosen placement's margins, or, when none is chosen, the strictest margins among the platforms the video is for:
 * one file usually runs in several places. Null when no platform uses this shape.
 */
export const safeArea = (seq: Shape, platforms: readonly string[] = [], posts = false): SafeArea | null =>
  (seq.clearOf ?? []).map((id) => areaOn(seq, id, posts)).reduce(strictest, marginsOf(seq, platforms, posts));

/** What one platform leaves visible, whatever else the video is for. A file for Meta is for ads, whatever it was made as. */
export function areaOn({ width, height, placement }: Shape, platform: string, posts: boolean): SafeArea | null {
  const chosen = PLATFORMS.find((p) => p.id === platform)?.placements.some((p) => p.id === placement);
  return marginsOf({ width, height, ...(placement && chosen ? { placement } : {}) }, [platform], posts && platform !== 'meta');
}

const strictest = (a: SafeArea | null, b: SafeArea | null): SafeArea | null => (a && b
  ? { top: Math.max(a.top, b.top), bottom: Math.max(a.bottom, b.bottom), left: Math.max(a.left, b.left), right: Math.max(a.right, b.right), placements: [...new Set([...a.placements, ...b.placements])] }
  : a ?? b);

/** Whether what keeps clear of the one is clear of the other as well. */
export const isWithin = (inner: SafeArea | null, outer: SafeArea | null): boolean =>
  !outer || (!!inner && (['top', 'bottom', 'left', 'right'] as const).every((side) => inner[side] >= outer[side]));

function marginsOf(seq: Shape, platforms: readonly string[], posts: boolean): SafeArea | null {
  const matching = placementsFor(seq, platforms);
  const chosen = seq.placement ? matching.filter((p) => p.id === seq.placement) : [];
  const wanted = matching.filter((p) => PLATFORMS.some((x) => platforms.includes(x.id) && x.placements.includes(p)));
  // Upright, every app draws over a post as well. Where only its margins for ads are known, those count.
  const known = wanted.filter((p) => p.posts);
  const forPosts = known.length || aspectOf(seq.width, seq.height) !== '9:16' ? known : wanted;
  const placements = chosen.length ? chosen : posts ? forPosts : wanted.length ? wanted : matching.slice(0, 1);
  if (!placements.length) return posts && matching.length ? { top: EDGE, bottom: EDGE, left: EDGE, right: EDGE, placements } : null;
  const most = (side: 'top' | 'bottom' | 'left' | 'right') =>
    Math.max(...placements.map((p) => ((posts && p.posts) || p.safe)[side] / (side === 'top' || side === 'bottom' ? p.height : p.width)));
  return { top: most('top'), bottom: most('bottom'), left: most('left'), right: most('right'), placements };
}

/** What the apps leave visible of a video, where it is headed. */
export const areaFor = (project: Pick<Project, 'kind' | 'ad' | 'clip'>, seq: Sequence): SafeArea | null => safeArea(seq, platformsFor(project, seq), !runsAsAd(project, seq));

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

/** The strip that captions of this style change in, in pixels of the frame. Lines are seldom as wide as they may be. */
export const captionBand = (style: CaptionStyle, seq: Pick<Sequence, 'width' | 'height'>): Box =>
  ({ cx: seq.width / 2, cy: (0.5 + style.y) * seq.height, width: style.width * 0.8 * seq.width, height: captionHeight(style, seq) * seq.height, rotation: 0 });

/** Whether the captions would sit under the app's own buttons. */
export function captionsCovered(style: CaptionStyle, seq: Shape, area: SafeArea | null): boolean {
  return Math.abs(keepSafe(style.y, captionHeight(style, seq), area) - style.y) > 0.004;
}
