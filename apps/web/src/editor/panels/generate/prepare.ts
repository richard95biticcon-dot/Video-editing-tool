/** From a filled-in form to a request, or to what is still missing. */
import type { Asset, Capability, GenerateRequest, ModelInfo, Project } from '@cutroom/core';
import type { MakeRequest } from '../../../ai/generate';
import { lengthFor, ROLES, type Params } from '../../../ai/outcome';
import { unasked } from '../../../casting/consent';
import type { JobKind, Slot } from './jobs';

export type Inputs = Partial<Record<Exclude<Slot, 'references'>, string>> & { references?: string[] };

export interface Form {
  /** Null: the best one there is a key for. */
  modelId: string | null;
  prompt: string;
  inputs: Inputs;
  /** Only what the person has set. The rest follows from the project and the model. */
  values: Params;
  versions: number;
}
export const EMPTY: Form = { modelId: null, prompt: '', inputs: {}, values: {}, versions: 1 };

/** Files can be deleted while they are still filled in here. */
export function presentInputs(inputs: Inputs, assets: Project['assets']): Inputs {
  const { references, ...single } = inputs;
  const here = references?.filter((id) => assets[id]);
  return { ...Object.fromEntries(Object.entries(single).filter(([, id]) => id && assets[id])), ...(here?.length ? { references: here } : {}) };
}

/** What will run. Null while a job for pictures and videos does not know which it gets. */
export function capabilityOf(job: JobKind, inputs: Inputs, assets: Project['assets']): Capability | null {
  if (job.does.length === 1) return job.does[0];
  const source = inputs.image ? assets[inputs.image] : undefined;
  return source ? job.does[source.kind === 'video' ? 1 : 0] : null;
}

/** What the person has set, on top of what follows from the project, as far as this model has it. */
export function settingsFor(model: ModelInfo, values: Params, fitting: Params): Params {
  const settings = { ...fitting };
  for (const param of model.params) {
    const value = values[param.key];
    if (value === undefined) continue;
    // Lengths come from gaps and from other models, so they are fitted. Anything else must be on offer here too.
    if (param.key === 'seconds') settings.seconds = lengthFor(param, parseFloat(String(value)) || Number(param.default));
    else if (param.type === 'select' ? param.options?.some((o) => o.value === value) : typeof value === typeof param.default) settings[param.key] = value;
  }
  return settings;
}

const cutShort = (text: string, most: number): string => (text.length <= most ? text : `${text.slice(0, most).replace(/\s+\S*$/, '')}…`);

/** A name for what was made from a description: its first sentence. Empty when there is none. */
export const calledAfter = (prompt: string): string => cutShort(prompt.trim().split(/(?<=[.!?])\s|\n/)[0]!.replace(/[.,;:]+$/, ''), 60);

function nameFor(job: JobKind, prompt: string, source: Asset | undefined): string {
  const file = source?.name.replace(/\.[^.]{2,5}$/, '');
  if (job.suffix && file) return `${file}, ${job.suffix}`;
  return calledAfter(prompt) || file || job.label;
}

export interface Prepared {
  request: MakeRequest | null;
  /** What is still to do before it can start. */
  missing: string | null;
}

const NEEDS: Record<Slot, string> = { image: 'Choose a picture first', endImage: 'Choose the last picture first', video: 'Choose a video first', audio: 'Choose a recording first', references: 'Add the pictures it should use' };

/** Others of its kind are told what to paint. This one would not listen. */
export const wordless = ({ capability, needsPrompt }: ModelInfo): boolean => capability === 'outpaint-video' && !needsPrompt;

/** Turns the form into a request. `fitting` are the settings that follow from the project. */
export function prepare(job: JobKind, model: ModelInfo, { prompt, inputs, values }: Form, assets: Project['assets'], fitting: Params): Prepared {
  const files = presentInputs(inputs, assets);
  const both = job.does.length === 2;
  const given: NonNullable<GenerateRequest['inputs']> = {};
  for (const slot of [...model.inputs.required, ...model.inputs.optional]) {
    if (slot === 'mask') continue;
    // Jobs for both keep a video where a picture would be.
    const file = both ? files.image : files[slot];
    if (file) Object.assign(given, { [slot]: file });
    else if (model.inputs.required.includes(slot)) return { request: null, missing: slot === 'audio' && Object.keys(job.slots ?? {}).length > 1 ? 'Choose what they say first' : NEEDS[slot] };
  }
  const words = job.prompt && !wordless(model) ? prompt.trim() : '';
  // A presenter who reads a text needs either the text or a recording.
  if ((model.needsPrompt || (model.script && !given.audio)) && !words) return { request: null, missing: model.capability === 'voiceover' || model.script ? 'Write what should be said first' : 'Describe it first' };
  const source = assets[given.image ?? given.video ?? given.audio ?? ''];
  const role = ROLES[model.capability];
  const request: MakeRequest = {
    capability: model.capability, modelId: model.id, name: nameFor(job, words, source), params: settingsFor(model, values, fitting),
    ...(words ? { prompt: words } : {}), ...(Object.keys(given).length ? { inputs: given } : {}), ...(role ? { role } : {}),
  };
  return unasked([request], assets).length ? { request: null, missing: 'They have to agree first' } : { request, missing: null };
}
