/**
 * The one way to make media with AI, for buttons, studios and the copilot alike: pick a model, say what it costs, ask when
 * that is more than the person allows without asking, then start it. Free models that run in this browser go the same way.
 */
import { clicksIn, clicksText, goingIn, picturesClicked, suitedFor, type Asset, type Capability, type Click, type Estimate, type EstimateRequest, type ModelInfo } from '@cutroom/core';
import { useMemo } from 'react';
import { create } from 'zustand';
import { unasked } from '../casting/consent';
import { api, ApiFailure } from '../lib/api';
import { cutOutFlat, cutOutObject, mattePerson, matteThing, transcribeHere, type CutPoint, type WhisperSize } from '../local';
import { jobDone, setJobs, useApp } from '../state/app';
import { fetchTranscript, getProject, importAssets, run } from '../state/project';
import { expectNumber, isLong, ownFailures, quietJobs, runTask, type Work } from '../state/tasks';
import { addCutout, cutoutName, whenUsable } from '../state/uploads';
import { addVoices } from './apart';

export type MakeRequest = Omit<EstimateRequest, 'projectId' | 'approvedUsd'>;

/** What each capability is called where people read it. */
export const CAPABILITY_NAMES: Record<Capability, string> = {
  'text-to-image': 'Image', 'edit-image': 'Edit an image', 'remove-background': 'Remove a background', 'upscale-image': 'Sharpen an image',
  'text-to-video': 'Video', 'image-to-video': 'Animate an image', 'edit-video': 'Restyle a video', 'upscale-video': 'Sharpen a video', 'remove-video-background': 'Remove a video background', 'repair-video': 'Repair a video',
  'outpaint-video': 'Paint beyond the edges', 'erase-from-video': 'Take something out',
  lipsync: 'Lip sync', avatar: 'Presenter', voiceover: 'Voiceover', transcribe: 'Transcript', 'sound-effect': 'Sound effect', music: 'Music', 'clean-voice': 'Clean up a voice', 'change-voice': 'Change a voice',
  'split-sound': 'Split a recording', 'clone-voice': 'Copy a voice',
};

// ---------------------------------------------------------------------------------------------------------------------
// Models

/** Best first: the person's favourite, then the default that has a key, then the rest that can run, then those that their service would refuse, then those that need a key. */
function ranked(models: ModelInfo[], capability: Capability, favourite: string | undefined): ModelInfo[] {
  const rank = (m: ModelInfo) => (m.available ? 0 : 100) + (m.trouble ? 50 : 0) + (m.id === favourite ? -10 : 0) + (m.isDefault ? 0 : 1) + (m.free ? 2 : 0);
  return models.filter((m) => m.capability === capability).sort((a, b) => rank(a) - rank(b));
}

export function modelsFor(capability: Capability): ModelInfo[] {
  const { models, settings } = useApp.getState();
  return ranked(models ?? [], capability, settings?.defaults[capability]);
}

/** For pickers. The first one is what runs when nobody chooses. */
export function useModels(capability: Capability): ModelInfo[] {
  const models = useApp((s) => s.models);
  const favourite = useApp((s) => s.settings?.defaults[capability]);
  return useMemo(() => ranked(models ?? [], capability, favourite), [models, capability, favourite]);
}

export const canMake = (capability: Capability): boolean => modelsFor(capability).some((m) => m.available);

/** Has to be shown in the picture what is meant, so it is only for forms that show one. */
export const needsClick = ({ params }: Pick<ModelInfo, 'params'>): boolean => params.some((p) => p.key === 'points' && !p.default);
/** Whether it can be shown that way at all. */
export const takesClicks = ({ params }: Pick<ModelInfo, 'params'>): boolean => params.some((p) => p.key === 'points');
/** What cuts out the thing somebody clicked on, here and for nothing. */
export const byClick = (kind: Asset['kind']): string => (kind === 'image' ? 'local/magic-cut' : 'local/thing-matte');

/** The first of these that can run from words alone and takes a recording of so many seconds. */
export const bestFor = (models: readonly ModelInfo[], seconds: number): ModelInfo | undefined => suitedFor(models.filter((m) => m.available && !needsClick(m)), seconds);

/** The model somebody chose, or the best one that can run and takes a recording of so many seconds. */
export function pickModel(capability: Capability, modelId?: string, seconds = 0): ModelInfo {
  const models = modelsFor(capability);
  const model = modelId ? models.find((m) => m.id === modelId) : (bestFor(models, seconds) ?? models[0]);
  const names = [...new Set(models.map((m) => useApp.getState().settings?.providers.find((p) => p.id === m.provider)?.name ?? m.provider))];
  if (!model) {
    throw modelId && models.length
      ? new ApiFailure('not_found', `There is no model "${modelId}" for this.`, `Use one of: ${models.map((m) => m.id).join(', ')}.`, 404)
      : new ApiFailure('unsupported', `Nothing here can do this yet: ${CAPABILITY_NAMES[capability].toLowerCase()}.`, undefined, 404);
  }
  if (!model.available) throw new ApiFailure('no_key', `${CAPABILITY_NAMES[capability]} needs a key.`, `Connect ${names.join(' or ')} in settings.`, 401);
  return model;
}

// ---------------------------------------------------------------------------------------------------------------------
// Price

/** Seconds of a recording that a request sends along. 0 when there is none. */
export function secondsSent({ inputs, params }: Pick<MakeRequest, 'inputs' | 'params'>): number {
  const recording = getProject().assets[inputs?.video ?? inputs?.audio ?? ''];
  return recording ? goingIn(params, recording.duration) : 0;
}

export async function estimate(request: MakeRequest): Promise<Estimate> {
  const model = pickModel(request.capability, request.modelId, secondsSent(request));
  if (model.inBrowser) return { model, usd: 0, explain: 'Free: this runs in your browser.' };
  return api.estimate({ ...request, modelId: model.id, projectId: getProject().id });
}

export interface PriceLine {
  name: string;
  usd: number | null;
  explain: string;
}

interface PriceQuestion {
  title: string;
  lines: PriceLine[];
  answer: (yes: boolean) => void;
}

export const usePriceQuestion = create<{ question: PriceQuestion | null }>(() => ({ question: null }));

/** Shows the price and waits for a yes or no. Several at once are one question with a total. */
export function askPrice(title: string, lines: PriceLine[], signal?: AbortSignal): Promise<boolean> {
  return new Promise((resolve) => {
    usePriceQuestion.getState().question?.answer(false);
    const answer = (yes: boolean) => {
      signal?.removeEventListener('abort', no);
      usePriceQuestion.setState({ question: null });
      resolve(yes);
    };
    const no = () => answer(false);
    signal?.addEventListener('abort', no, { once: true });
    usePriceQuestion.setState({ question: { title, lines, answer } });
  });
}

/** Asks about a price in another way than with the dialog. `before`: what was already spent without a question. */
export interface Approve {
  (title: string, lines: PriceLine[], before?: number): Promise<boolean>;
  /** What an assistant has made without asking since it last got a yes. Small things add up, so they count together. */
  tab?: { usd: number };
  /** Asks whether whoever is in a picture agreed to be shown with AI, and notes a yes. Without it, only the switch in the app says so. */
  mayShow?: (picture: Asset) => Promise<boolean>;
}

/** Whether something may be made for this: agreed on beforehand, small enough to go without asking, or agreed on now. A price nobody knows is always asked about. */
export async function mayCost(title: string, lines: PriceLine[], { approvedUsd, signal, approve }: Pick<MakeOptions, 'approvedUsd' | 'signal' | 'approve'> = {}): Promise<boolean> {
  const total = lines.some((line) => line.usd === null) ? null : lines.reduce((sum, line) => sum + line.usd!, 0);
  if (total === 0 || (total !== null && approvedUsd !== undefined && total <= approvedUsd * 1.05 + 0.005)) return true;
  const tab = approve?.tab ?? { usd: 0 };
  if (total !== null && tab.usd + total <= (useApp.getState().settings?.askAbove ?? 0)) {
    tab.usd += total;
    return true;
  }
  const yes = await (approve ? approve(title, lines, tab.usd) : askPrice(title, lines, signal));
  signal?.throwIfAborted();
  if (yes) tab.usd = 0;
  return yes;
}

// ---------------------------------------------------------------------------------------------------------------------
// Making

export interface MakeOptions {
  /** The price on the button that was pressed. Skips the question unless the real price turned out noticeably higher. */
  approvedUsd?: number;
  signal?: AbortSignal;
  /** The result is put to use right away, or whoever started this says so when it is ready. "also failures": and shows what went wrong as well. */
  quiet?: boolean | 'also failures';
  /** Asks in another way than with the dialog. The copilot asks inside the chat. */
  approve?: Approve;
  /** Makes what the request still needs, see its `later`. Called once the price is agreed, so that a no leaves nothing behind. */
  prepare?: (request: MakeRequest) => Promise<MakeRequest>;
}

export interface Made {
  /** For add_placeholder and progress. */
  jobId: string;
  /** Already in the library, its file still on the way. Null while the browser itself is making it. */
  asset: Asset | null;
  estimate: Estimate;
  /** Resolves when the file is there and can be used. Rejects with a reason a person can read. */
  done: Promise<Asset>;
  /** Everything that came of it: the parts of a recording that was taken apart, and otherwise the one file. */
  all: Promise<Asset[]>;
}

const titleOf = (request: MakeRequest): string => request.name || CAPABILITY_NAMES[request.capability];

/** What several cost, each and together. Throws when the budget does not allow them. */
export async function priceAll(requests: MakeRequest[]): Promise<{ quotes: Estimate[]; total: number | null }> {
  const quotes = await Promise.all(requests.map(estimate));
  const stopped = quotes.find((q) => q.blocked)?.blocked;
  if (stopped) throw new ApiFailure(stopped.code, stopped.message, stopped.hint, 402);
  return { quotes, total: quotes.some((q) => q.usd === null) ? null : quotes.reduce((sum, q) => sum + q.usd!, 0) };
}

/** Prices everything and gets one yes or no for the total. Null when the person said no. Throws when it would show somebody who has not agreed. */
export async function agree(title: string, requests: MakeRequest[], options: MakeOptions): Promise<Estimate[] | null> {
  for (const somebody of unasked(requests, getProject().assets)) {
    if (await options.approve?.mayShow?.(somebody)) continue;
    options.signal?.throwIfAborted();
    throw new ApiFailure('consent', `"${somebody.name}" shows somebody who exists, and nobody has said that they agreed.`, 'Once they have, switch on "This is me, or an adult who agreed" in the details of the picture. Or take somebody who is made up.', 403);
  }
  const { quotes } = await priceAll(requests);
  options.signal?.throwIfAborted();
  const lines = quotes.map((q, i) => ({ name: `${titleOf(requests[i]!)}, ${q.model.name}`, usd: q.usd, explain: q.explain }));
  return (await mayCost(title, lines, options)) ? quotes : null;
}

/** For what was agreed on in one go and starts in steps. Whoever said yes to a price that nobody knows is not asked about it again; one that grew in the meantime is a new question. */
export const asAgreed = (quotes: readonly Estimate[], { approvedUsd: _, ...options }: MakeOptions = {}): MakeOptions =>
  quotes.some((q) => q.usd === null) ? { ...options, approve: async () => true } : { ...options, approvedUsd: quotes.reduce((sum, q) => sum + q.usd!, 0) };

/** Starts one generation. Null when the person said no to the price. Throws when it cannot start. */
export async function make(request: MakeRequest, options: MakeOptions = {}): Promise<Made | null> {
  const quotes = await agree(titleOf(request), [request], options);
  return quotes && start(request, quotes[0]!, options);
}

/**
 * Starts several after one question about the total. One that cannot start does not stop the others: it comes back as
 * "rejected", in the same place. Null when the person said no.
 */
export async function makeMany(title: string, requests: MakeRequest[], options: MakeOptions = {}): Promise<PromiseSettledResult<Made>[] | null> {
  const quotes = await agree(title, requests, options);
  return quotes && Promise.allSettled(requests.map((request, i) => start(request, quotes[i]!, options)));
}

async function start(planned: MakeRequest, quote: Estimate, { signal, quiet, prepare }: MakeOptions): Promise<Made> {
  const { model, usd } = quote;
  const request = prepare ? await prepare(planned) : planned;
  const full: MakeRequest = { ...request, modelId: model.id };
  if (model.inBrowser) {
    const task = makeHere(model.id, full, titleOf(request), signal);
    if (quiet) quietJobs.add(task.jobId);
    if (quiet === 'also failures') ownFailures.add(task.jobId);
    return { ...task, all: task.done.then((made) => [made]), asset: null, estimate: quote };
  }

  const projectId = getProject().id;
  const { job, asset } = await expectNumber(api.generate({ ...full, projectId, ...(usd === null ? {} : { approvedUsd: usd }) }));
  if (quiet) quietJobs.add(job.id);
  if (quiet === 'also failures') ownFailures.add(job.id);
  setJobs([job]);
  importAssets([asset], []);
  const all = jobDone(job.id, signal).then(async ({ assetIds = [asset.id] }) => {
    if (request.capability === 'transcribe') await fetchTranscript(asset.id);
    return Promise.all(assetIds.map((id) => whenUsable(id, signal)));
  });
  const done = all.then(([first]) => first!);
  // Whoever does not wait for it still sees the failure in the task list.
  done.catch(() => {});
  return { jobId: job.id, asset, estimate: quote, done, all };
}

/** Starts one generation and waits for the result. */
export async function makeAndWait(request: MakeRequest, options: MakeOptions = {}): Promise<Asset | null> {
  return (await (await make(request, options))?.done) ?? null;
}

/** "0.5,0.4; -0.1,0.9": points to keep, and with a minus in front, points to leave out. */
const asPoint = ({ x, y, meant }: Click): CutPoint => ({ x, y, keep: meant });
export const parsePoints = (text: string): CutPoint[] => clicksIn(text).map(asPoint);

function source(request: MakeRequest): Asset {
  const { image, video, audio } = request.inputs ?? {};
  const id = image ?? video ?? audio;
  const asset = id ? getProject().assets[id] : undefined;
  if (!asset) throw new ApiFailure('invalid', 'This needs something to work on.', 'Pick it from your library first.', 422);
  return asset;
}

function makeHere(modelId: string, request: MakeRequest, title: string, signal?: AbortSignal): Pick<Made, 'jobId' | 'done'> {
  const asset = source(request);
  const { params = {} } = request;
  const keepPicture = async (picture: Blob, { signal }: Work): Promise<Asset> => {
    const by = { model: modelId, ...(params.points ? { points: String(params.points) } : {}) };
    const made = await addCutout(asset, picture, by, { name: request.name, role: request.role ?? 'cutout', binId: request.binId ?? asset.binId, signal });
    if (!made) throw new ApiFailure('browser', 'The cutout could not be saved.', undefined, 0);
    return made;
  };
  const work = async (tools: Work): Promise<Asset> => {
    switch (modelId) {
      case 'local/whisper': {
        const transcript = await transcribeHere(asset, { ...(params.language && params.language !== 'auto' ? { language: String(params.language) } : {}), ...(params.size ? { size: params.size as WhisperSize } : {}) }, tools);
        await api.saveTranscript(getProject().id, asset.id, transcript);
        await fetchTranscript(asset.id);
        // The words are there either way. Without voices, the card that shows them says so and offers it again.
        if (params.people !== '1') await addVoices(asset, transcript, Number(params.people) || undefined, tools).catch((error: unknown) => tools.signal.aborted && Promise.reject(error as Error));
        return getProject().assets[asset.id] ?? asset;
      }
      case 'local/flat-background':
        return keepPicture(await cutOutFlat(asset, params.tolerance === undefined ? {} : { tolerance: Number(params.tolerance) }, tools), tools);
      case 'local/magic-cut':
        return keepPicture(await cutOutObject(asset, parsePoints(String(params.points ?? '0.5,0.5')), tools), tools);
      case 'local/person-matte':
      case 'local/thing-matte': {
        // The file is as long as the whole video either way. With a part asked for it is empty beyond that.
        const part = params.to ? { from: Number(params.from) || 0, to: Math.min(asset.duration, Number(params.to)) } : undefined;
        const range = part && { start: part.from, end: part.to };
        const pictures = picturesClicked(String(params.points ?? '')).map((p) => ({ ...p, at: p.at ?? part?.from ?? 0 }));
        const matte = modelId === 'local/person-matte' ? await mattePerson(asset, tools, range) : await matteThing(asset, pictures.map(({ at, clicks }) => ({ at, points: clicks.map(asPoint) })), tools, range);
        const made = { model: modelId, ...part, ...(pictures.length ? { points: clicksText(pictures) } : {}) };
        const result = await api.cutout(getProject().id, asset.id, matte, request.name ?? cutoutName(asset), made, { signal: tools.signal });
        importAssets(result.assets, result.bins);
        return whenUsable(result.assets[0]!.id, tools.signal);
      }
      default:
        throw new ApiFailure('unsupported', `"${modelId}" cannot run in this browser.`, undefined, 0);
    }
  };
  const listens = request.capability === 'transcribe';
  const task = runTask({ title, kind: listens ? 'transcribe' : 'generate', modelId, long: listens ? isLong(asset.duration) : asset.kind === 'video', ...(signal ? { signal } : {}) }, work, (made) => made.id);
  const done = task.done.then((made) => {
    if (request.tags?.length) run('set_asset', { assetIds: [made.id], tags: [...new Set([...made.tags, ...request.tags])] });
    return made;
  });
  done.catch(() => {});
  return { jobId: task.jobId, done };
}
