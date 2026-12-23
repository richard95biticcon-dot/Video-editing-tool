/** Claude chooses what a shorter version keeps. The lengths are added up here, because models are bad at sums. */
import { z } from 'zod';
import { ask, material } from '../../ai/claude';
import { getProject } from '../../state/project';
import { fit, kept, lengthOf, type Part } from './parts';

const SYSTEM = `You cut finished videos down to a set length. You get the video as numbered parts in order: lines somebody says, and shots in which nobody speaks. You choose which parts stay. The parts keep their order and their wording.

What makes a good short version
- The first part that stays is the new opening. It has to stop a stranger and make sense without anything before it. It does not have to be the old opening.
- One idea, carried to its end. Leave out whole side thoughts instead of thinning everything out evenly.
- Nothing hangs in the air: when a line says "it", "that", "she" or "the second one", the line that explains it stays too, or both go.
- In an ad: the hook, the one strongest proof or demonstration, and the offer with the call to action. Conditions and legal notices that belong to a claim or a price stay with it.
- In a clip: the setup only as far as it is needed, then the point, then the line people will quote. End on that line and not on a goodbye.
- No line may mean something else than in the full version once its neighbours are gone.
- Whatever the person says must stay, stays.

Aim for the length you are given, or a little less. Every part comes with its length in seconds; add up what you keep.`;

const answer = z.object({
  keep: z.array(z.string()).describe('Ids of the parts that stay, in order.'),
  dropFirst: z.array(z.string()).describe('Ids out of keep that could go if it is still too long, least important first.'),
  why: z.string().describe('One or two plain sentences for the person: what the short version is about now, and what was given up.'),
});

export async function pick(parts: Part[], target: number, length: number, wish: string, signal: AbortSignal): Promise<{ keep: Set<string>; why: string }> {
  const project = getProject();
  // The name of a file says nothing about a shot. What is known about its picture does.
  const seen = (p: Part) => (p.said ? '' : (project.assets[p.shot?.assetId ?? '']?.description ?? '').slice(0, 200));
  const list = parts.map((p) => `${p.id} (${(p.end - p.start).toFixed(1)} s${p.role ? `, ${p.role}` : ''}${p.said ? '' : ', nobody speaks'}): ${p.text}${seen(p) && `. Seen: ${seen(p)}`}`).join('\n');
  const question = (note: string) => [
    material('the video, part by part', list),
    `This is ${project.kind === 'ad' ? 'an ad' : project.kind === 'clip' ? 'a clip from a longer recording' : 'a short video'} of ${length.toFixed(1)} seconds. Cut it down to ${target} seconds.`,
    wish && `The person says about it: ${wish}`,
    note,
  ].filter(Boolean).join('\n\n');
  const request = (note = '') => ask({ purpose: 'shorter', system: SYSTEM, prompt: question(note), schema: answer, signal });
  const sum = (keep: string[]) => lengthOf(kept(parts, new Set(keep), length));

  let reply = await request();
  const first = sum(reply.keep);
  // Far off, another try gives a better story than trimming the first one mechanically.
  if (first > target * 1.35 || first < target * 0.6) reply = await request(`An earlier try kept ${reply.keep.join(', ')}, which is ${first.toFixed(1)} seconds. That is ${first > target ? 'too long' : 'much shorter than it could be'}.`);
  return { keep: fit(parts, reply.keep, reply.dropFirst, target, length), why: reply.why };
}
