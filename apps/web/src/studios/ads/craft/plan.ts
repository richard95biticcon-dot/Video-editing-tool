/** What to test, and what a test can teach. */
import { ASPECTS, type Project } from '@cutroom/core';
import { PLATFORMS, type HookFamily } from '@cutroom/core/marketing';
import { FAMILY_NAMES, patternOf } from './patterns';

/** What it means when a kind of opening wins, and what to make next. */
export const LESSONS: Record<HookFamily, { wins: string; next: string }> = {
  negative: { wins: 'A warning stops them. They are more afraid of choosing wrong than keen to choose.', next: 'Warn about the next thing: what not to buy, what to stop doing, what the listing leaves out.' },
  curiosity: { wins: 'An open question holds them.', next: 'Keep it open for longer, and answer it with a picture in the demo.' },
  contrarian: { wins: 'They are tired of the usual advice.', next: 'Argue with two more things everybody says, one hook each.' },
  callout: { wins: 'They stop when they recognise themselves.', next: 'Describe other people and other moments just as closely.' },
  question: { wins: 'They answer in their head, and then they want to know if they were right.', next: 'Ask it in other words, and put the answers people give on screen.' },
  proof: { wins: 'Other customers convince them more than you do.', next: 'Read out more reviews, by different people, on camera.' },
  demo: { wins: 'Seeing it happen is enough.', next: 'Film three more tests of the same promise, one harder than the last.' },
  story: { wins: 'They follow a person, not a product.', next: 'Let a customer or the founder carry the whole ad.' },
  comparison: { wins: 'They are choosing between you and something else.', next: 'Build a whole ad around the comparison, filmed the same way on both.' },
  authority: { wins: 'They want to hear it from somebody who knows.', next: 'Put that person in the demo as well, not only in the first line.' },
  listicle: { wins: 'They like to know how much is coming.', next: 'Try three reasons against one mistake.' },
  offer: { wins: 'They were waiting for a reason to buy now.', next: 'Show it to people who have visited the page. Strangers rarely stop for a discount.' },
  visual: { wins: 'The picture stops them, not the words.', next: 'Put this first frame in front of your other hooks.' },
  trend: { wins: 'It looks like something a friend posted.', next: 'Make the rest of the ad just as plain: no logo, no polish, phone sound.' },
};

export interface HookIdea {
  id: string;
  patternId: string | null;
}

export const familyOf = (hook: Pick<HookIdea, 'patternId'>): HookFamily | null => patternOf(hook.patternId)?.family ?? null;
export const familyName = (hook: Pick<HookIdea, 'patternId'>): string => {
  const family = familyOf(hook);
  return family ? FAMILY_NAMES[family] : 'Your own';
};

/** The angle that most of these hooks open, the stronger ones deciding when it is even. Null when none of them has one. */
export function angleOfMost<T extends { angleId: string | null }>(hooks: readonly T[], strength: (hook: T) => number): string | null {
  const angles = new Map<string, { hooks: number; strength: number }>();
  for (const hook of hooks) {
    if (!hook.angleId) continue;
    const so = angles.get(hook.angleId) ?? { hooks: 0, strength: 0 };
    angles.set(hook.angleId, { hooks: so.hooks + 1, strength: so.strength + strength(hook) });
  }
  return [...angles].sort(([, a], [, b]) => b.hooks - a.hooks || b.strength - a.strength)[0]?.[0] ?? null;
}

/** More than this at once, and none of them gets enough views to say anything. */
export const MOST_AT_ONCE = 6;

export interface PlanAdvice {
  tone: 'good' | 'warn';
  title: string;
  text: string;
}

/** Judges a choice of hooks, scripts and shapes the way somebody would who has to read the numbers later. */
export function judgePlan(hooks: HookIdea[], scripts: number, shapes: number): PlanAdvice {
  const ads = Math.max(1, hooks.length) * scripts;
  const kinds = new Set(hooks.map((h) => familyOf(h) ?? h.id));
  if (!scripts) return { tone: 'warn', title: 'Pick a script', text: 'Every ad needs one. The hooks go in front of it.' };
  if (!hooks.length) return { tone: 'warn', title: 'No hooks picked', text: 'The script keeps its own first line, so there is nothing to compare. Pick three to six hooks.' };
  if (hooks.length === 1) return { tone: 'warn', title: 'One hook teaches nothing', text: 'With nothing beside it, you will not know whether it did well. Add two or three that open in another way.' };
  if (hooks.length > MOST_AT_ONCE) return { tone: 'warn', title: `${hooks.length} hooks are a lot at once`, text: `The budget gets spread so thin that none of them is seen often enough. Run the best ${MOST_AT_ONCE - 1} first and keep the rest for the next round.` };
  if (kinds.size === 1) return { tone: 'warn', title: `All of them open the same way`, text: `${familyName(hooks[0]!)} against ${familyName(hooks[0]!).toLowerCase()} only tells you which wording is better. Mix in another kind to learn what these people stop for.` };
  if (scripts > 1) return { tone: 'warn', title: `${ads} ads, two things tested at once`, text: 'It works, because every hook runs with every script, but it takes far more views. Usually: find the hook with one script first, then try the winner with the others.' };
  return { tone: 'good', title: `${hooks.length} hooks, ${kinds.size} ways to open`, text: `Everything after the hook is the same${shapes > 1 ? ', and each shape is compared with itself' : ''}, so the numbers can only be about the opening.` };
}

export interface Shape {
  aspect: string;
  label: string;
  /** The places it can run in, of the platforms that were chosen. */
  places: string[];
  /** Enough on its own for at least one chosen platform. */
  needed: boolean;
}

/** The shapes the chosen platforms take, the ones worth making first. One vertical master covers most of them. */
export function shapesFor(platformIds: readonly string[]): Shape[] {
  const chosen = PLATFORMS.filter((p) => platformIds.includes(p.id));
  const shapes = Object.entries(ASPECTS).map(([aspect, { label }]) => {
    const places = chosen.flatMap((p) => p.placements.filter((x) => x.aspect === aspect).map((x) => x.name));
    const needed = chosen.some((p) => p.placements[0]?.aspect === aspect);
    return { aspect, label, places: [...new Set(places)], needed };
  });
  return shapes.sort((a, b) => Number(b.needed) - Number(a.needed) || b.places.length - a.places.length);
}

/** The shapes that are ticked. Until somebody does that, those of the ads that are there already. */
export function shapesOf({ ad, sequences }: Pick<Project, 'ad' | 'sequences'>): string[] {
  const built = ad.variants.filter((v) => sequences[v.sequenceId]).map((v) => v.aspect);
  return ad.aspects ?? (built.length ? [...new Set(built)] : ['9:16']);
}

/** The tallest of them, in which previews are shown and pictures are made: the others can show a part of a tall picture. */
export function leadingShape(project: Pick<Project, 'ad' | 'sequences'>): string {
  const tall = (aspect: string): number => ASPECTS[aspect]!.height / ASPECTS[aspect]!.width;
  return [...shapesOf(project)].sort((a, b) => tall(b) - tall(a))[0] ?? '9:16';
}
