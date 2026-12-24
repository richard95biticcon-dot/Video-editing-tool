/** Small print stands at the foot of a card, below the button and the address, and never between a promise and the button that goes with it. */
import { inTheWay, takenBy } from '../clearPlace';
import { areaFor, keepSafe } from '../safe';
import { shotAt, shotParts } from '../stage';
import type { Clip } from '../types';
import type { CommandContext } from './define';

/** Between small print and what stands above it, as a part of the frame's height. */
const AIR = 0.012;
/** What stays free at the edges where no app covers anything. */
const EDGE = 0.05;

/** Pixels from left to right, fractions of the frame's height from its middle. */
interface Edges { left: number; right: number; top: number; bottom: number }

function edgesOf({ project, seq }: CommandContext, clip: Clip): Edges | null {
  const taken = takenBy(project, seq, clip);
  if (!taken) return null;
  const [wide, tall] = [taken.width / 2, taken.height / seq.height / 2];
  return { left: taken.cx - wide, right: taken.cx + wide, top: taken.y - tall, bottom: taken.y + tall };
}

/**
 * Puts new small print as low on its card as the apps let it be seen. What stands there already moves up as far as it has to, together with what it would
 * run into. Where there is no room for that, everything stays where it was.
 */
export function atTheFoot(ctx: CommandContext, clip: Clip, wish: number): void {
  const { project, seq } = ctx;
  const [shot, mine] = [shotAt(project, seq, clip.start), edgesOf(ctx, clip)];
  if (shot?.ground.kind !== 'solid' || !mine) return;
  const others = shotParts(shot).filter((part) => part !== clip).flatMap((part) => { const at = edgesOf(ctx, part); return at ? [{ part, at }] : []; });
  if (!others.some(({ at }) => at.bottom > mine.top)) return;

  const [area, half] = [areaFor(project, seq) ?? { top: EDGE, bottom: EDGE, left: EDGE, right: EDGE, placements: [] }, (mine.bottom - mine.top) / 2];
  const y = keepSafe(Math.max(wish, ...others.map(({ at }) => at.bottom + AIR + half)), half * 2, area);
  const placed: { was?: Edges; now: Edges }[] = [{ now: { ...mine, top: y - half, bottom: y + half } }];
  const moves: { part: Clip; up: number; top: number }[] = [];
  for (const { part, at } of others.toSorted((a, b) => b.at.bottom - a.at.bottom)) {
    const below = placed.filter(({ now }) => now.left < at.right && now.right > at.left);
    // Things that were closer together than usual, or on each other, stay so.
    const up = Math.max(0, ...below.map(({ was, now }) => at.bottom + (was ? Math.min(AIR, was.top - at.bottom) : AIR) - now.top));
    placed.push({ was: at, now: { ...at, top: at.top - up, bottom: at.bottom - up } });
    if (up > 0) moves.push({ part, up, top: at.top - up });
  }
  if (moves.some(({ part, top }) => top < area.top - 0.5 || !ctx.canEdit(ctx.clip(part.id).track))) return;
  const taken = takenBy(project, seq, clip)!;
  if (inTheWay(project, seq, taken, y, new Set([clip, ...others.map(({ part }) => part)].map((c) => c.id)))) return;

  clip.transform.y += y - taken.y;
  for (const { part, up } of moves) {
    part.transform.y -= up;
    for (const key of part.keyframes['transform.y'] ?? []) key.v -= up;
  }
  if (moves.length) ctx.note('What stood at the foot of the card moved up a little, so that the small print fits below it.');
}
