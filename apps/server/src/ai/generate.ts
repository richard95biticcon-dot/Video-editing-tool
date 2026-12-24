/** Answers "what would this cost" and "make it": picks a model, checks the request, the price and the limits, reserves a place in the library and starts the job. */
import { facesIn, goingIn, type Asset, type AssetKind, type AssetRole, type Capability, type Estimate, type EstimateRequest, type GenerateRequest, type GenerateResponse, type ModelInfo } from '@cutroom/core';
import { z } from 'zod';
import { ServerError, type Services } from '../contracts';
import { toApiError } from '../errors';
import { Lock } from '../files';
import { hasSyntheticPerson, quote, readAsk, rightsOf, type Quote, type Reading } from './ask';
import { CAPABILITIES, describe, listModels, pickModel, vendorOf, type Troubled } from './catalog';
import type { Connections } from './connections';
import type { Ask, Model } from './model';
import type { SettingsStore } from './settings';
import { usd, type SpendLedger } from './spend';
import { shorten, spokenText } from './words';
import { newState } from './work';

const ROLES: Record<AssetRole, true> = {
  product: true, cutout: true, logo: true, 'talking-head': true, broll: true, testimonial: true, 'screen-recording': true, voiceover: true, music: true, sfx: true, reference: true, export: true,
};
const id = z.string().min(1).max(100);

export const Request = z.object({
  projectId: id,
  capability: z.enum(CAPABILITIES),
  modelId: id.optional(),
  prompt: z.string().max(100_000).optional(),
  inputs: z.strictObject({ image: id.optional(), endImage: id.optional(), video: id.optional(), audio: id.optional(), mask: id.optional(), references: z.array(id).max(50).optional() }).optional(),
  params: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
  name: z.string().trim().max(200).optional(),
  role: z.enum(Object.keys(ROLES) as [AssetRole, ...AssetRole[]]).optional(),
  tags: z.array(z.string().max(100)).max(100).optional(),
  binId: id.nullable().optional(),
  approvedUsd: z.number().min(0).optional(),
}) satisfies z.ZodType<GenerateRequest>;

export const Question = Request.extend({
  later: z.union([z.strictObject({ inputs: z.array(z.enum(['image', 'endImage'])).max(2), width: z.number().positive(), height: z.number().positive() }), z.strictObject({ audio: z.number().positive() })]).optional(),
}) satisfies z.ZodType<EstimateRequest>;

// ---------------------------------------------------------------------------------------------------------------------
// The library entry

interface Result {
  kind: AssetKind;
  /** Left out: the role of what went in. */
  role?: AssetRole;
  /** Follows the name of what went in ("Packshot in motion"), or stands before a description ("Music: calm piano"). */
  label: string;
  /** The description says more about the result than the name of what went in. */
  fromWords?: boolean;
  /** The same footage, only in a better state: what is known about it stays true. */
  same?: boolean;
}

const RESULTS: Partial<Record<Capability, Result>> = {
  'text-to-image': { kind: 'image', label: 'picture', fromWords: true },
  'edit-image': { kind: 'image', label: 'edited' },
  'remove-background': { kind: 'image', role: 'cutout', label: 'cut-out' },
  'upscale-image': { kind: 'image', label: 'enlarged' },
  'text-to-video': { kind: 'video', role: 'broll', label: 'clip', fromWords: true },
  'image-to-video': { kind: 'video', role: 'broll', label: 'in motion' },
  'edit-video': { kind: 'video', label: 'edited' },
  'outpaint-video': { kind: 'video', label: 'wider' },
  'erase-from-video': { kind: 'video', label: 'cleared' },
  'upscale-video': { kind: 'video', label: 'enlarged' },
  'remove-video-background': { kind: 'video', label: 'cut-out' },
  'repair-video': { kind: 'video', label: 'repaired', same: true },
  lipsync: { kind: 'video', role: 'talking-head', label: 'new voice' },
  avatar: { kind: 'video', role: 'talking-head', label: 'talking' },
  voiceover: { kind: 'audio', role: 'voiceover', label: 'voice', fromWords: true },
  'sound-effect': { kind: 'audio', role: 'sfx', label: 'sound', fromWords: true },
  music: { kind: 'audio', role: 'music', label: 'music', fromWords: true },
  'clean-voice': { kind: 'audio', label: 'clean' },
  'change-voice': { kind: 'audio', role: 'voiceover', label: 'in another voice' },
};
/** What people write there is spoken or an instruction, and does not say what can be seen or heard in the result. */
const TELLS_NOTHING = new Set<Capability>(['voiceover', 'avatar', 'edit-image', 'edit-video', 'outpaint-video', 'erase-from-video', 'remove-background']);
const MAX_NAME = 48;
const MAX_DESCRIPTION = 500;

function nameFor({ prompt, params, model }: Ask, { label, fromWords }: Result, [source]: Asset[]): string {
  const picked = model.params.find((p) => p.key === 'sound' || p.key === 'mood')?.options?.find((o) => o.value === (params.sound ?? params.mood) && o.value !== 'auto');
  const about = picked?.label.split(':')[0] ?? shorten(spokenText(prompt), MAX_NAME);
  if (source && !(fromWords && about)) return `${source.name.replace(/\.[^.]{1,5}$/, '')} ${label}`;
  const what = label[0]!.toUpperCase() + label.slice(1);
  return about ? `${what}: ${about}` : what;
}

/** What is known about some footage and stays true when a part of it is brought into a better state. */
function knownOf({ description, filmedFor, filmedAt, inset, label, faces, duration }: Asset, { from = 0, to = 0 }: Ask['params']): Partial<Asset> {
  return {
    ...(description && { description }), ...(filmedFor && { filmedFor }), ...(filmedAt && { filmedAt }), ...(inset && { inset }), ...(label && { label }),
    ...(faces && { faces: facesIn(faces, { start: Number(from), end: Number(to) || duration }) }),
  };
}

function entryFor(request: GenerateRequest, { ask, sources }: Reading, result: Result): Partial<Asset> & Pick<Asset, 'kind' | 'name'> {
  const { model, prompt, params } = ask;
  const { provider, capability } = model;
  const role = request.role ?? result.role ?? sources[0]?.role;
  const rights = rightsOf(ask, sources);
  return {
    kind: result.kind,
    name: request.name || nameFor(ask, result, sources),
    tags: request.tags ?? [],
    binId: request.binId === undefined ? (sources[0]?.binId ?? null) : request.binId,
    ...(role && { role }),
    ...(result.same && sources[0] && knownOf(sources[0], params)),
    ...(prompt && !TELLS_NOTHING.has(capability) && { description: shorten(prompt, MAX_DESCRIPTION) }),
    ...(rights && { rights }),
    ...(hasSyntheticPerson(ask, sources) && { syntheticPerson: true }),
    ai: { provider, model: model.id, capability, ...(prompt && { prompt }), params },
  };
}

// ---------------------------------------------------------------------------------------------------------------------

/** How far the price may move between the question and the start. */
const PRICE_SLACK = 1.1;
const SMALL_CHANGE = 0.01;

function checkApproval(price: number | null, approved: number | undefined, askAbove: number): void {
  if (!price || (approved === undefined && price <= askAbove)) return;
  if (approved === undefined) throw new ServerError('conflict', `This costs about ${usd(price)}, and nobody has agreed to that yet.`, 'Look at the price first, then confirm it.', 409);
  if (price > approved * PRICE_SLACK + SMALL_CHANGE) throw new ServerError('conflict', `This now costs about ${usd(price)}, which is more than the ${usd(approved)} you agreed to.`, 'Look at the new price and confirm it again.', 409);
}

export interface GeneratorOptions {
  services: Services;
  connections: Connections;
  spend: SpendLedger;
  settings: SettingsStore;
  troubled: Troubled;
}

export class Generator {
  private readonly starts = new Lock();

  constructor(private readonly options: GeneratorOptions) {}

  models(capability?: Capability): ModelInfo[] {
    return listModels(this.options.connections.has, capability, this.options.troubled);
  }

  async estimate(request: EstimateRequest): Promise<Estimate> {
    const model = await this.pick(request);
    const { reading, price } = await this.read(model, request);
    const described = describe(model, this.options.connections.has, this.options.troubled);
    const estimate = { model: described, usd: price.usd, explain: [described.trouble, price.explain, ...reading.notes].filter(Boolean).join(' ') };
    try {
      this.allow(model, price);
      return estimate;
    } catch (error) {
      return { ...estimate, blocked: toApiError(error) };
    }
  }

  async generate(request: GenerateRequest): Promise<GenerateResponse> {
    const model = await this.pick(request);
    if (model.inBrowser) throw new ServerError('unsupported', `${model.name} runs in the browser, not on the server.`, 'Start it from the Cutroom window. The result is added to your library like any other file.', 422);
    if (model.capability === 'clone-voice') throw new ServerError('unsupported', 'Copying a voice makes a voice, not a file.', 'Use “Copy a voice” in the voice picker (POST /api/ai/voices).', 422);
    const { reading, price } = await this.read(model, request);
    // One after the other, so that each sees what the one before it is going to cost.
    return this.starts.run('start', async () => {
      this.allow(model, price);
      checkApproval(price.usd, request.approvedUsd, this.options.settings.value.askAbove);
      return this.start({ ...request, modelId: model.id }, model, reading, price);
    });
  }

  private async pick(request: GenerateRequest): Promise<Model> {
    const { capability, modelId } = request;
    const { connections, settings, troubled } = this.options;
    return pickModel(capability, modelId, settings.value.defaults[capability], connections.has, modelId ? 0 : await this.secondsIn(request), troubled);
  }

  /** How much of a recording goes in. */
  private async secondsIn({ projectId, inputs, params }: GenerateRequest): Promise<number> {
    const recording = inputs?.video ?? inputs?.audio;
    if (!recording) return 0;
    return goingIn(params, (await this.options.services.media.asset(projectId, recording)).duration);
  }

  private async read(model: Model, request: EstimateRequest): Promise<{ reading: Reading; price: Quote }> {
    const reading = await readAsk(model, request, this.options.services.media);
    return { reading, price: quote(reading.ask) };
  }

  /** Throws when a key is missing or the monthly limit would be passed. */
  private allow(model: Model, price: Quote): void {
    this.options.connections.open(vendorOf(model.provider)!);
    this.options.spend.check(price.usd ?? 0);
  }

  private async start(request: GenerateRequest, model: Model, reading: Reading, price: Quote): Promise<GenerateResponse> {
    const { jobs, media } = this.options.services;
    const { projectId } = request;
    const result = RESULTS[model.capability];
    const asset = result ? await media.reserve(projectId, entryFor(request, reading, result)) : reading.sources[0]!;
    const fields = { projectId, assetId: asset.id, provider: model.provider, modelId: model.id, request, ...(price.usd !== null && { estimateUsd: price.usd }) };
    const state = newState(reading.ask, reading.notes);
    if (!result) {
      const doing = model.capability === 'split-sound' ? ({ kind: 'split', title: `Taking "${asset.name}" apart` } as const) : ({ kind: 'transcribe', title: `Transcribing "${asset.name}"` } as const);
      return { job: await jobs.start({ ...fields, ...doing }, state), asset };
    }
    try {
      return { job: await jobs.start({ ...fields, kind: 'generate', title: `Making "${asset.name}"` }, state), asset };
    } catch (error) {
      await media.fail(projectId, asset.id, 'This could not be started. Remove it and try again.');
      throw error;
    }
  }
}
