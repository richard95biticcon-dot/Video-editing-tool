/** Titles written by the AI from the product, from what is said, and from what the person typed. */
import { describeProduct, describeSpoken, timelineWords } from '@cutroom/core';
import { z } from 'zod';
import { ask, material } from '../../../ai/claude';
import { showError, toast } from '../../../state/app';
import { getProject, getSequence, useProjectStore } from '../../../state/project';
import type { Idea, Purpose } from './ideas';
import { setText, useText } from './store';

const Option = z.object({
  text: z.string().describe('The title. One line break at most. One to three words in *asterisks*.'),
  why: z.string().describe('What makes it work, eight words or fewer.'),
  check: z.string().describe('What has to be true and is not in the material. Empty when there is nothing to check.'),
});
const Reply = z.object({ options: z.array(Option) });

const SYSTEM = `You write the titles that stand on the picture of a short video. You are told what the title has to do, what is known about the product, what is said in the video, and sometimes what the editor wants. Write 6 options, strongest first.

- Nine words or fewer. Five strong words beat nine. Break the line, at most once, where a person would pause.
- Put *asterisks* around the one to three words that carry the title; they get the accent colour.
- Every option takes a different way in. Six versions of one sentence are one option.
- What the editor typed comes first: if it names a topic, a product or a mood, all six are about that.
- Never write a placeholder such as [product]. When a fact is missing, write a title that does not need it.
- No full stop at the end, no quotation marks unless somebody is quoted word for word.`;

const JOBS: Record<Purpose, string> = {
  hook: `A headline for the first three seconds. It has to make the right people stay: name their problem the way they would say it, show that something surprising follows, or say what most people get wrong. It adds to the first spoken line instead of repeating it, and the video has to keep what it promises.`,
  offer: `A title that states the offer: what they get, for how much, until when, and what takes the risk away. Only terms that are in the material or that the editor typed. Numbers go in the first line. If no offer is known, write what makes trying it easy or safe according to the material, and say in "check" what would have to be true.`,
  cta: `The last title, which says what to do next. One action, starting with a verb, tied to what the viewer just saw. A button holds one to four words; an ending for a clip that sells nothing asks a question people disagree on, or points to what comes next.`,
};

export const keyOf = (purpose: Purpose): string => `${getProject().id} ${purpose}`;
const toIdea = ({ text, why, check }: z.infer<typeof Option>): Idea => ({ text: text.trim().replace(/\\n/g, '\n'), note: (check || why).trim(), sure: !check.trim() });

let running: AbortController | null = null;
export const stopWriting = (): void => running?.abort();

/** True when it began. False when there is nothing to write about yet. */
export function writeTitles(purpose: Purpose): boolean {
  const project = getProject();
  const seq = getSequence();
  const { transcripts } = useProjectStore.getState();
  const { about, written } = useText.getState();
  const spoken = timelineWords(project, seq, transcripts).length > 0;
  const { product } = project.ad;
  if (!about.trim() && !spoken && !product.name.trim() && !product.description.trim()) {
    toast('Say in a few words what the video is about first.', { detail: 'There is no product and no transcript yet that a title could be written from.' });
    return false;
  }
  const key = keyOf(purpose);
  const before = written[key] ?? [];
  const show = (ideas: Idea[]) => setText((s) => ({ written: { ...s.written, [key]: [...ideas, ...before] } }));
  running?.abort();
  const control = new AbortController();
  running = control;
  setText({ writing: key });
  void ask({
    purpose: 'titles', system: SYSTEM, schema: Reply, effort: 'low', signal: control.signal,
    prompt: [
      `What the title has to do: ${JOBS[purpose]}`,
      `The video is ${project.kind === 'ad' ? 'an ad' : 'a clip that should be watched to the end and shared'}, ${seq.width}x${seq.height}.`,
      material('product and brand', describeProduct(project)),
      ...(spoken ? [material('what is said in the video', describeSpoken(project, seq, transcripts))] : []),
      ...(before.length ? [material('titles that are already there; write different ones', before.map((i) => i.text.replace(/\n/g, ' / ')).join('\n'))] : []),
      ...(about.trim() ? [`The editor typed: ${about.trim()}`] : []),
    ].join('\n\n'),
    onItems: (items) => show(items.flatMap((item) => {
      const { data } = Option.safeParse(item);
      return data?.text.trim() ? [toIdea(data)] : [];
    })),
  }).then(({ options }) => show(options.filter((o) => o.text.trim()).map(toIdea)))
    .catch((error: Error) => {
      if (!control.signal.aborted) showError(error);
    })
    .finally(() => {
      if (running !== control) return;
      running = null;
      setText({ writing: null });
    });
  return true;
}
