/** What the person has filled in, for every job. Kept while the app is open, so that looking something up elsewhere loses nothing. */
import { create } from 'zustand';
import { reserve } from '../../../ai/fitting';
import { makeMany, type MakeRequest } from '../../../ai/generate';
import { showError } from '../../../state/app';
import { getProject, select } from '../../../state/project';
import { currentSeconds } from '../../../state/transport';
import { useMakeDraft, type MakeDraft } from '../../../state/view';
import { joinVersions } from '../../../takes/clip';
import { jobFor } from './jobs';
import { EMPTY, type Form } from './prepare';

interface Bench {
  projectId: string | null;
  job: string;
  forms: Record<string, Form>;
  /** Whether results go on the timeline, for jobs where the person has said so. */
  places: Record<string, boolean>;
  /** The result that is shown large. Null: the newest. */
  shown: string | null;
}
const START: Omit<Bench, 'projectId'> = { job: 'video-words', forms: {}, places: {}, shown: null };
export const useBench = create<Bench>(() => ({ projectId: null, ...START }));

export const useForm = (job: string): Form => useBench((s) => s.forms[job]) ?? EMPTY;
export const setForm = (job: string, change: Partial<Form>): void => useBench.setState((s) => ({ forms: { ...s.forms, [job]: { ...EMPTY, ...s.forms[job], ...change } } }));

/** Another project has other files, so what was filled in for the last one means nothing here. */
export function belongTo(projectId: string): void {
  if (useBench.getState().projectId !== projectId) useBench.setState({ projectId, ...START });
}

/** Opens a job with this filled in. */
export function fill({ capability, prompt = '', inputs = {}, params = {} }: MakeDraft, modelId: string | null = null): void {
  const job = jobFor(capability);
  if (!job) return;
  const { mask: _mask, ...known } = inputs;
  // Jobs for both keep a picture and a video in one place.
  const files = job.does.length === 2 && known.video ? { image: known.video } : known;
  useBench.setState((s) => ({ job: job.id, shown: null, forms: { ...s.forms, [job.id]: { ...EMPTY, modelId, prompt, inputs: files, values: params } } }));
}

export function takeDraft(): void {
  const { draft } = useMakeDraft.getState();
  if (!draft) return;
  useMakeDraft.setState({ draft: null });
  fill(draft);
}

// ---------------------------------------------------------------------------------------------------------------------

/** Starts it, once or in several versions, and keeps a place on the timeline for the first, with the others as its takes. `usd` is the price on the button. */
export async function begin(request: MakeRequest, versions: number, usd: number | null | undefined, places: boolean): Promise<void> {
  const requests = Array.from({ length: versions }, (_, i): MakeRequest => {
    const seed = Number(request.params?.seed);
    return versions === 1 ? request : { ...request, name: `${request.name}, ${i + 1}`, ...(seed > 0 ? { params: { ...request.params, seed: seed + i } } : {}) };
  });
  const at = currentSeconds();
  const { id: projectId } = getProject();
  const started = await makeMany(versions === 1 ? request.name! : `${versions} versions of "${request.name}"`, requests, typeof usd === 'number' ? { approvedUsd: usd * versions } : {});
  if (!started || getProject().id !== projectId) return;
  useBench.setState({ shown: null });
  const failed = started.find((s) => s.status === 'rejected');
  if (failed) showError(failed.reason);
  const first = started.findIndex((s) => s.status === 'fulfilled');
  if (!places || first < 0) return;
  const made = started.flatMap((s) => (s.status === 'fulfilled' ? [s.value] : []));
  const clipId = reserve(made[0]!, requests[first]!, at);
  if (!clipId) return;
  joinVersions(clipId, made);
  select([clipId]);
}

