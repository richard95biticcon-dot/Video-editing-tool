/** Room for what stands in the wrong place. A repair must not put one thing on top of another. */
import { clearPlace, coveredBy, inTheWay, shotAt, shotParts, takenBy, type Clip, type StagedShot, type WantedPlace } from '@cutroom/core';
import type { Edit } from '../state/project';
import type { Context, Placed } from './context';
import type { Finding } from './finding';
import { listed } from './say';

export const move = (clip: Clip, y: number): Edit => ({ name: 'set_clip', input: { clipIds: [clip.id], y: Math.round(y * 1000) / 1000 } });
export const canMove = (clip: Clip): boolean => !clip.keyframes['transform.y'];

/** How much it matters that words are that close to the edge: the apps always cover it, but only some screens cut it off. */
export const atEdge = ({ area }: Pick<Context, 'area'>): Pick<Finding, 'severity' | 'title'> =>
  (area?.placements.length ? { severity: 'problem', title: 'Text sits under the app\'s own buttons' } : { severity: 'tip', title: 'Text is very close to the edge' });

/** What is drawn over the edge that something is too close to, as a sentence. */
export function drawnThere({ area, apps }: Pick<Context, 'area' | 'apps'>, below: boolean): string {
  if (!area?.placements.length) return 'Some screens cut the edge of the picture off.';
  return `${listed(apps)} ${apps.length > 1 ? 'draw' : 'draws'} ${below ? 'the caption and buttons' : 'a menu'} there.`;
}

/** The product shot or closing card that a clip is a part of. What is on it belongs together and is arranged together. */
export function cardOf(c: Context, clip: Clip): StagedShot | null {
  const shot = shotAt(c.project, c.seq, clip.start + Math.floor(clip.duration / 2));
  return shot?.ground.kind === 'solid' && shotParts(shot).some(({ id }) => id === clip.id) ? shot : null;
}

export function arrangeCard(c: Context, shot: StagedShot): Pick<Finding, 'fix'> {
  const parts = new Set([shot.ground, ...shotParts(shot)].map(({ id }) => id));
  return c.fix('Arrange the card', [{ name: 'arrange_shot', input: { at: c.seconds(shot.ground.start) } }], c.seq.tracks.filter((t) => t.clips.some(({ id }) => parts.has(id))));
}

/** How much of the eyes, the nose or the mouth of somebody a clip hides for a good part of its time. */
export function hidesFace(c: Context, clip: Clip): 'some' | 'much' | null {
  const { share, time } = coveredBy(c.project, c.seq, clip, ['face']);
  return share < 0.35 || time < 0.3 ? null : share < 0.6 ? 'some' : 'much';
}

/** Of its time, something may spend this much on top of something else after a repair. */
const MUCH = 0.12;

/** Moves something to the nearest place that is free for as long as it is shown. Offers nothing when there is none. */
export function putRight(c: Context, { clip, track }: Placed, taken: (WantedPlace & { y: number }) | null = takenBy(c.project, c.seq, clip)): Pick<Finding, 'fix'> {
  const card = cardOf(c, clip);
  if (card) return arrangeCard(c, card);
  if (!taken || !canMove(clip)) return {};
  const own = new Set([clip.id]);
  const by = clearPlace(c.project, c.seq, taken, taken.y, own) - taken.y;
  if (Math.abs(by) < 0.004 || inTheWay(c.project, c.seq, taken, taken.y + by, own) > MUCH) return {};
  return c.fix(by < 0 ? 'Move it up' : 'Move it down', [move(clip, clip.transform.y + by)], [track]);
}
