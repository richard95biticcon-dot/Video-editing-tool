/** Selling angles written by Claude. */
import type { AdAngle, Project } from '@cutroom/core';
import { getAngle, type Awareness } from '@cutroom/core/marketing';
import { z } from 'zod';
import { ask, askCost } from '../../../ai/claude';
import { sameLine } from '../craft/wording';
import { ANGLE_LIST, angleCraft, awarenessGuide, factSheet, stageText } from './craft';

const SYSTEM = `You find the arguments a product can be sold with. An angle is the one reason to buy that an ad is built on. The hook, the script and the pictures all follow from it.

${angleCraft}

How much people know
${awarenessGuide}

Arguments that have worked, by id
${ANGLE_LIST}

How to write them
- pattern_id: the entry of this list that comes closest.
- title: two to five words, the way a team would call it in a meeting. Specific to this product: "Eggs without the scrubbing", not "Convenience".
- premise: one or two sentences a buyer could repeat to a friend. It says who, what goes wrong today and why this is different.
- awareness: whom it is for.
- people: the name of the group it is for, exactly as in the facts, or null for all of them.
- proof: what from the facts it stands on, in a few words. Empty when the facts contain nothing. Never fill the gap yourself.
- Every angle must be a different kind of reason: cost, time, trust, identity, fear of choosing wrong, how it works. Two that share a reason are one.
- At least one should be an argument the competition would not dare to make.
- Put the one you would test first at the top.`;

const awareness = z.enum(['unaware', 'problem', 'solution', 'product', 'most']);
const angle = z.object({ pattern_id: z.string(), title: z.string(), premise: z.string(), awareness, people: z.string().nullable(), proof: z.string() });
const schema = z.object({ angles: z.array(angle) });

export type AngleDraft = Pick<AdAngle, 'patternId' | 'title' | 'premise' | 'awareness' | 'audienceId' | 'proof'>;

export function readAngle(item: unknown, audiences: readonly { id: string; name: string }[]): AngleDraft | null {
  const { data } = angle.safeParse(item);
  if (!data?.title.trim() || !data.premise.trim()) return null;
  return {
    patternId: getAngle(data.pattern_id.trim())?.id ?? 'custom', title: data.title.trim().slice(0, 200), premise: data.premise.trim().slice(0, 1500), awareness: data.awareness, proof: data.proof.trim().slice(0, 1000),
    audienceId: audiences.find((a) => sameLine(a.name) === sameLine(data.people ?? ''))?.id ?? null,
  };
}

export interface AngleWish {
  project: Pick<Project, 'ad' | 'brand'>;
  stage: Awareness;
  count: number;
  wish?: string;
}

const promptFor = ({ project, stage, count, wish }: AngleWish): string => {
  const { angles } = project.ad;
  return [
    factSheet(project), stageText(stage),
    angles.length ? `These are there already. Find others:\n${angles.map((a) => `- ${a.title}: ${a.premise}`).join('\n')}` : '',
    wish?.trim() ? `The person adds: ${wish.trim()}` : '', `Write ${count} angles.`,
  ].filter(Boolean).join('\n\n');
};

export const anglesCost = (wish: AngleWish): number => askCost({ system: SYSTEM, prompts: [promptFor(wish)], answer: wish.count * 480 });

export async function askForAngles(wish: AngleWish, { signal, onAngle }: { signal: AbortSignal; onAngle: (angle: AngleDraft) => void }): Promise<number> {
  const { angles, product } = wish.project.ad;
  const seen = new Set(angles.map((a) => sameLine(a.title)));
  let done = 0;
  const take = (items: unknown[]) => {
    for (const item of items) {
      const found = readAngle(item, product.audiences);
      if (!found || seen.has(sameLine(found.title))) continue;
      seen.add(sameLine(found.title));
      done++;
      onAngle(found);
    }
  };
  const reply = await ask({ purpose: 'ads-angles', system: SYSTEM, prompt: promptFor(wish), schema, signal, onItems: take });
  take(reply.angles);
  return done;
}
