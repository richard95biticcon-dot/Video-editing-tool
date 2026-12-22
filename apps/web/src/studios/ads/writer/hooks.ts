/** Hooks written, varied and judged by Claude. */
import type { AdAngle, AdHook, Project } from '@cutroom/core';
import type { Awareness } from '@cutroom/core/marketing';
import { z } from 'zod';
import { ask, material } from '../../../ai/claude';
import type { Direction, HookDraft } from '../craft/hooks';
import { patternOf } from '../craft/patterns';
import { packNote, PARTS } from '../craft/score';
import { countWords, sameLine } from '../craft/wording';
import { angleText, factSheet, hookCraft, PATTERN_LIST, RULE_LIST, SHOT_LIST, stageText } from './craft';

const SYSTEM = `You write the opening of performance ads: what is heard, read and seen in the first two seconds. Most people never get further, so the hook decides what the rest of the ad is worth.

A hook has three layers that land at the same moment
- spoken: the first words of the voice.
- on_screen: the text on the picture, for the many who watch without sound.
- first_frame: what the camera sees before anybody has said a word.

${hookCraft}

Patterns that have worked, by id. Take the mechanism, never the wording: the examples were written for other products.
${PATTERN_LIST}

How to choose
- Every hook follows one pattern from this list and names it in pattern_id.
- Use a different pattern for each hook, from as many different families (in square brackets) as you can. Five wordings of one idea teach nothing in a test.
- "Truth" says what has to be true before the pattern may be used. If the facts do not show it, choose another pattern.
- The voice may be a computer's, or an actor's. So nobody claims to have bought, used, tested, compared or returned anything, unless the facts contain that person. Quoting a real review word for word is fine. Noticing, asking, doubting and showing are always fine.

Shots for the first frame, by id
${SHOT_LIST}

What gets an ad rejected
${RULE_LIST}

Writing
- spoken: at most 12 words. The first three already have to be odd, specific or unfinished. No greeting, no "are you tired of", no "introducing".
- on_screen: at most 7 words. Something the voice leaves out. No full stop.
- first_frame: one sentence that somebody could film today with a phone. Something is already happening. Name the place, the hands, the object. No text in it.
- shot_id: the shot from the list that comes closest.
- Put the strongest hook first.`;

const written = z.object({
  pattern_id: z.string().describe('Id of the pattern it follows.'),
  spoken: z.string(),
  on_screen: z.string(),
  first_frame: z.string(),
  shot_id: z.string(),
});
const schema = z.object({ hooks: z.array(written) });

/** One finished entry of the reply, or null when it cannot be used. */
export function readHook(item: unknown): HookDraft | null {
  const { data } = written.safeParse(item);
  if (!data?.spoken.trim()) return null;
  const pattern = patternOf(data.pattern_id.trim());
  return {
    patternId: pattern?.id ?? null, verbal: data.spoken.trim().replace(/^"(.*)"$/s, '$1').slice(0, 600), onScreen: data.on_screen.trim().replace(/\.$/, '').slice(0, 200),
    visual: data.first_frame.trim().slice(0, 1000), shotId: data.shot_id.trim() || pattern?.shot || null,
  };
}

interface Asking {
  signal: AbortSignal;
  onHook: (hook: HookDraft) => void;
}

/** Hands over every hook once, as soon as it is complete, and leaves out what is there already. */
async function stream(purpose: string, prompt: string, existing: readonly string[], { signal, onHook }: Asking, max: number): Promise<number> {
  const seen = new Set(existing.map(sameLine));
  let done = 0;
  const take = (items: unknown[]) => {
    for (const item of items) {
      const hook = readHook(item);
      if (!hook || done >= max || seen.has(sameLine(hook.verbal))) continue;
      seen.add(sameLine(hook.verbal));
      done++;
      onHook(hook);
    }
  };
  const reply = await ask({ purpose, system: SYSTEM, prompt, schema, signal, onItems: take });
  take(reply.hooks);
  return done;
}

type Angle = Pick<AdAngle, 'title' | 'premise' | 'proof' | 'awareness' | 'audienceId'>;
const quoted = (hook: HookDraft): string => `spoken: "${hook.verbal}"\non screen: "${hook.onScreen}"\nfirst frame: ${hook.visual || 'not decided'}${hook.patternId ? `\npattern: ${hook.patternId}` : ''}`;
const taken = (existing: readonly string[]): string => (existing.length ? `Already written, so do not repeat them or their idea:\n${existing.slice(-40).map((h) => `- ${h}`).join('\n')}` : '');

export interface HookWish {
  project: Pick<Project, 'ad' | 'brand'>;
  angle: Angle | null;
  awareness: Awareness;
  count: number;
  existing: readonly string[];
  /** What the person typed, if anything. */
  wish?: string;
}

export function askForHooks({ project, angle, awareness, count, existing, wish }: HookWish, asking: Asking): Promise<number> {
  const prompt = [
    factSheet(project, angle?.audienceId), stageText(awareness), angleText(angle), taken(existing),
    wish?.trim() ? `The person adds: ${wish.trim()}` : '', `Write ${count} hooks for this ad.`,
  ].filter(Boolean).join('\n\n');
  return stream('ads-hooks', prompt, existing, asking, count);
}

export const DIRECTIONS: Record<Direction, { name: string; about: string; ask: string }> = {
  like: { name: 'More like this', about: 'Same pattern, other details', ask: 'Write more that work the same way: the same mechanism and the same tension, with other details, moments and words.' },
  sharper: { name: 'Sharper', about: 'More tension, more precise', ask: 'Write sharper versions. More precise, not louder: a more specific detail, a stronger contrast or a more uncomfortable question. Cut any run-up.' },
  colder: { name: 'For colder people', about: 'They have never heard of you', ask: 'Write versions for people who have never heard of the product and are not looking for one. No product name, no price. Open on a scene or a small annoyance they recognise.' },
  warmer: { name: 'For warmer people', about: 'They know you and hesitate', ask: 'Write versions for people who know the product and have not bought it. Name the product. Use the price, the proof or their doubt.' },
  shorter: { name: 'Shorter', about: 'Out in one breath', ask: 'Write versions of eight words or fewer. Keep the part that makes people stop and drop everything else.' },
};

export function askForVariations({ project, angle, awareness, count, existing, wish }: HookWish, hook: HookDraft, direction: Direction | null, asking: Asking): Promise<number> {
  const prompt = [
    factSheet(project, angle?.audienceId), stageText(awareness), angleText(angle), taken(existing),
    `Take this hook further:\n${quoted(hook)}`,
    direction ? DIRECTIONS[direction].ask : `The person wants: ${wish?.trim()}`,
    `Write ${count}. Here they may share a pattern, but each has to differ from the others in more than a word or two. Change the text on screen and the first frame with the line.`,
  ].filter(Boolean).join('\n\n');
  return stream('ads-vary', prompt, [...existing, hook.verbal], asking, count);
}

// ---------------------------------------------------------------------------------------------------------------------
// Judging

const JUDGE = `You judge the openings of performance ads before any money is spent on them. First you are the viewer: tired, thumb moving, no interest in the brand. Then you are the strategist who has read the results of thousands of tests.

${hookCraft}

Points, by part
${PARTS.map((p) => `- ${p.id}, 0 to ${p.max}: ${p.label}. ${p.about}`).join('\n')}

How to judge
- Compare the hooks with each other before you give points. Use the whole range. In an ordinary batch one or two end up above 80, most between 45 and 70, and some below 40.
- "stop" is about the first three words and the first frame together. A line that could stand in any advert gets less than 12.
- "true" is 0 when a platform would reject it or when it claims something the facts do not contain.
- A clever line that hides what it is about loses points for the right viewer.
- reason: one sentence of at most 18 words for the person who will edit it. Say what works and what holds it back. Name the word or the picture you mean. No praise without a cause.`;

const verdict = z.object({
  number: z.number().describe('The number of the hook.'),
  stop: z.number(), specific: z.number(), viewer: z.number(), spoken: z.number(), layers: z.number(), true: z.number(),
  reason: z.string(),
});
const verdicts = z.object({ verdicts: z.array(verdict) });

export interface Verdict {
  hookId: string;
  score: number;
  /** Reason and points in one string, the way hooks keep them. */
  note: string;
}

/** One finished judgement, or null. */
export function readVerdict(item: unknown, hooks: readonly Pick<AdHook, 'id'>[]): Verdict | null {
  const { data } = verdict.safeParse(item);
  const hook = data && hooks[Math.round(data.number) - 1];
  if (!hook) return null;
  const points = PARTS.map((p) => Math.round(Math.min(p.max, Math.max(0, data[p.id]))));
  return { hookId: hook.id, score: points.reduce((a, b) => a + b, 0), note: packNote(data.reason.trim().slice(0, 400), points) };
}

export async function askForVerdicts({ project, angle, awareness }: Pick<HookWish, 'project' | 'angle' | 'awareness'>, hooks: readonly AdHook[], { signal, onVerdict }: { signal: AbortSignal; onVerdict: (verdict: Verdict) => void }): Promise<void> {
  const seen = new Set<string>();
  const take = (items: unknown[]) => {
    for (const item of items) {
      const found = readVerdict(item, hooks);
      if (!found || seen.has(found.hookId)) continue;
      seen.add(found.hookId);
      onVerdict(found);
    }
  };
  const list = hooks.map((h, i) => `${i + 1}. ${quoted({ ...h })}`).join('\n\n');
  const prompt = [factSheet(project, angle?.audienceId), stageText(awareness), angleText(angle), material('hooks', list), `Judge all ${hooks.length}, in their order.`].join('\n\n');
  const reply = await ask({ purpose: 'ads-judge', system: JUDGE, prompt, schema: verdicts, signal, effort: 'low', onItems: take });
  take(reply.verdicts);
}

/** Too long to say in two seconds. */
export const isLong = (verbal: string): boolean => countWords(verbal) > 14;
