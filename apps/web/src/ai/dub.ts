/**
 * A video in another language: its lines are spoken by other voices and laid onto a copy of the timeline, and single ones can be said again. What was
 * spoken once is used again, so that a second try only costs what is new. The dialog and the copilot use the same functions.
 */
import {
  BRISK, findClip, languageName, linesToDub, makeAsset, runCommand, secondsToSay, type Asset, type CommandInput, type CommandOutput, type DubLine, type ModelInfo, type Project, type Voice, type Written,
} from '@cutroom/core';
import { ApiFailure } from '../lib/api';
import { plural } from '../lib/format';
import { useApp } from '../state/app';
import { fetchTranscript, getProject, getSequence, run, runTogether, useProjectStore, type RunOptions } from '../state/project';
import { whenUsable } from '../state/uploads';
import { fittingSettings } from './fitting';
import { makeMany, mayCost, priceAll, type MakeOptions, type MakeRequest, type PriceLine } from './generate';
import { mouthsUnder, type Mouth } from './mouths';
import type { Params } from './outcome';
import { lastVoiceOf, mouthRequest, reserveMouth, voiceFor, voiceRequest, type VoiceChoice } from './repair';

export interface Translated extends DubLine {
  translation: string;
}

export interface Dub {
  sequenceId: string;
  /** A code, such as "de". */
  language: string;
  lines: Translated[];
  written: (Written & { translation: string })[];
  /** By speaker, "" for somebody without a name. */
  voices: Record<string, VoiceChoice>;
  /** What becomes of the old voices. "stays" is for new captions only. */
  old: 'gone' | 'quiet' | 'stays';
  captions: boolean;
  /** The model that makes the mouths match, or null when they stay as they are. */
  mouths: string | null;
  /** An older translation, whose place it takes. */
  insteadOf?: string;
}

type Laid = CommandOutput<'dub_sequence'>;
/** A line on the timeline, and the pictures of whoever says it. */
type Line = Pick<Laid['lines'][number], 'clipId' | 'speed' | 'late' | 'pictureIds'>;

// ---------------------------------------------------------------------------------------------------------------------
// Voices

/** Whether a model can be told the language. The others find it out from the text, which goes wrong with a name or a number alone. */
export const canBeTold = ({ params }: ModelInfo, language: string): boolean => params.find((p) => p.key === 'language')?.options?.some((o) => o.value === language) ?? false;

/** Whether somebody speaks a language without an accent. */
export const isAtHomeIn = ({ languages }: Pick<Voice, 'languages'>, language: string): boolean => languages?.some((l) => l.split(/[-_]/)[0] === language.split(/[-_]/)[0]) ?? false;

/** The models that speak, the surest one for a language first. The computer's own voice is only for trying out, so it comes last. */
export function modelsToSpeak(models: readonly ModelInfo[], language: string, favourite?: string): ModelInfo[] {
  const rank = (m: ModelInfo) => (m.available ? 0 : 8) + (m.free ? 4 : 0) + (canBeTold(m, language) ? 0 : 2) - (m.id === favourite ? 3 : 0);
  return [...models].sort((a, b) => rank(a) - rank(b));
}

/**
 * A voice for everybody who speaks. Whoever has had one keeps it where this model knows it. The others get different ones, because two people with one
 * voice are hard to follow, first those who are at home in the language.
 */
export function castVoices(project: Project, speakers: readonly string[], model: ModelInfo, voices: readonly Voice[], language: string): Record<string, VoiceChoice> {
  const setting = model.params.find((p) => p.key === 'voiceId');
  const params: Params = { ...fittingSettings(model), ...(canBeTold(model, language) ? { language } : {}) };
  const known = voices.filter((v) => v.provider === model.provider && (!v.labels.model || v.labels.model === model.id));
  const native = known.filter((v) => isAtHomeIn(v, language));
  const offered = known.map((v) => v.id);
  const cast = new Map<string, string>();
  for (const speaker of setting ? speakers : []) {
    const last = lastVoiceOf(project, speaker);
    const id = String(last?.params.voiceId ?? '');
    if (id && (last!.modelId === model.id || offered.includes(id))) cast.set(speaker, id);
  }
  const free = [...native.map((v) => v.id), String(params.voiceId ?? setting?.default ?? ''), ...offered].filter(Boolean);
  for (const speaker of setting ? speakers : []) {
    if (cast.has(speaker)) continue;
    const id = free.find((voice) => ![...cast.values()].includes(voice)) ?? free[0];
    if (id) cast.set(speaker, id);
  }
  return Object.fromEntries(speakers.map((speaker) => [speaker, { modelId: model.id, params: { ...params, ...(cast.has(speaker) ? { voiceId: cast.get(speaker)! } : {}) } }]));
}

export const speakersOf = (lines: readonly Pick<DubLine, 'speaker'>[]): string[] => [...new Set(lines.map((l) => l.speaker ?? ''))];

// ---------------------------------------------------------------------------------------------------------------------
// Speaking

/** A recording of exactly these words in exactly this voice, from an earlier try. */
export function spokenBefore({ assets }: Pick<Project, 'assets'>, { modelId, prompt, params = {} }: MakeRequest): Asset | undefined {
  return Object.values(assets).find(({ ai, status, duration }) =>
    status === 'ready' && duration > 0 && ai?.capability === 'voiceover' && ai.model === modelId && ai.prompt === prompt && Object.entries(params).every(([key, value]) => ai.params?.[key] === value));
}

const requestFor = ({ speaker, translation }: Translated, { voices, language }: Dub): MakeRequest =>
  ({ ...voiceRequest({ text: translation.trim(), ...(speaker ? { speaker } : {}) }, voices[speaker ?? '']!), tags: [languageName(language) || language] });

const toSay = (dub: Dub): Translated[] => (dub.old === 'stays' ? [] : dub.lines.filter((l) => l.translation.trim() && dub.voices[l.speaker ?? '']));

/** The lines that nobody has spoken yet, with what to order for each. What the same voice says twice is ordered once. */
export function unspoken(dub: Dub, project: Pick<Project, 'assets'> = getProject()): { line: Translated; request: MakeRequest }[] {
  const seen = new Set<string>();
  return toSay(dub).map((line) => ({ line, request: requestFor(line, dub) })).filter(({ request }) => {
    const key = JSON.stringify([request.modelId, request.params, request.prompt]);
    return !spokenBefore(project, request) && !seen.has(key) && seen.add(key);
  });
}

/** What there is to lay: a recording for each line that was spoken, now or in an earlier try. */
export const recordingsFor = (dub: Dub, project: Pick<Project, 'assets'> = getProject()): Map<string, Asset> => new Map(toSay(dub).flatMap((line) => {
  const voice = spokenBefore(project, requestFor(line, dub));
  return voice ? [[line.id, voice] as const] : [];
}));

/** Every model takes at least this many letters at once. */
const BUNDLE = 4000;

/** The same lines as a few long texts, only to ask for the price. That goes by the letter, and hundreds of questions would take their time. */
export function forThePrice(requests: readonly MakeRequest[]): MakeRequest[] {
  const bundles = new Map<string, MakeRequest[]>();
  for (const { capability, modelId, params, prompt = '' } of requests) {
    const key = JSON.stringify([modelId, params]);
    const all = bundles.get(key) ?? [];
    const last = all.at(-1);
    if (last && last.prompt!.length + prompt.length <= BUNDLE) last.prompt += prompt;
    else all.push({ capability, prompt, ...(modelId ? { modelId } : {}), ...(params ? { params } : {}) });
    bundles.set(key, all);
  }
  return [...bundles.values()].flat();
}

/** By the id of a line: its recording, or why there is none. */
interface Spoken {
  voices: Map<string, Asset>;
  failed: Map<string, string>;
}

type Speaking = MakeOptions & { onSpoken?: (done: number, of: number) => void };

const reason = (error: unknown): string => {
  const { message, hint } = error as Partial<ApiFailure>;
  return [message, hint].filter(Boolean).join(' ');
};

async function speakAll(title: string, requests: readonly { id: string; request: MakeRequest }[], { onSpoken, ...options }: Speaking): Promise<Spoken | null> {
  const spoken: Spoken = { voices: new Map(), failed: new Map() };
  if (!requests.length) return spoken;
  const started = await makeMany(title, requests.map((r) => r.request), { ...options, quiet: 'also failures' });
  if (!started) return null;
  let done = 0;
  onSpoken?.(done, started.length);
  await Promise.all(started.map(async (one, i) => {
    const { id } = requests[i]!;
    try {
      if (one.status === 'rejected') throw one.reason;
      const { id: assetId } = await one.value.done;
      // How loud it is and where it is silent is known a moment after its length.
      spoken.voices.set(id, await whenUsable(assetId, options.signal, (asset) => asset.status === 'ready'));
    } catch (error) {
      options.signal?.throwIfAborted();
      spoken.failed.set(id, reason(error));
    }
    onSpoken?.(++done, started.length);
  }));
  return spoken;
}

/** Has every line spoken that was not spoken before. Tells why some could not be, or null when the person said no to the price. */
export async function speakLines(dub: Dub, options: Speaking = {}): Promise<Map<string, string> | null> {
  const missing = unspoken(dub);
  const spoken = await speakAll(`${plural(missing.length, 'line')} in ${languageName(dub.language) || dub.language}`, missing.map(({ line, request }) => ({ id: line.id, request })), options);
  return spoken && spoken.failed;
}

// ---------------------------------------------------------------------------------------------------------------------
// Laying

/** What the edit needs, by the timeline as it is now. Lines that were cut out or changed in the meantime are left out. */
function inputFor(dub: Dub, project: Project, voices: ReadonlyMap<string, string>): CommandInput<'dub_sequence'> {
  const source = project.sequences[dub.sequenceId];
  if (!source) throw new ApiFailure('not_found', 'The timeline that was translated is gone.', 'What was spoken is in your library.', 404);
  const now = new Map(linesToDub(project, source, useProjectStore.getState().transcripts).map((line) => [line.id, line]));
  const lines = dub.lines.flatMap(({ id, text, translation }) => {
    const line = now.get(id);
    if (line?.text !== text) return [];
    const { id: _id, text: original, ...place } = line;
    const assetId = voices.get(id);
    return [{ ...place, original, text: translation.trim(), ...(assetId ? { assetId } : {}) }];
  });
  const { sequenceId, language, old, captions, insteadOf = '' } = dub;
  const written = dub.written.filter((w) => w.translation.trim()).map(({ translation, places }) => ({ text: translation.trim(), places: places.filter((p) => findClip(source, p.clipId)) }));
  return { sequenceId, language, old, captions, lines, written, ...(project.sequences[insteadOf] ? { insteadOf } : {}) };
}

/** Makes the new timeline out of what is spoken, and opens it. Throws, with a reason for the person, when that is not possible any more. */
export async function layDub(dub: Dub, how?: RunOptions): Promise<Laid & { notes: string[] }> {
  const voices = recordingsFor(dub);
  // The captions and the fit go by the words of the new voices.
  await Promise.all([...voices.values()].map((voice) => fetchTranscript(voice.id).catch(() => null)));
  const input = inputFor(dub, getProject(), new Map([...voices].map(([id, voice]) => [id, voice.id])));
  const { output, notes } = run('dub_sequence', input, { ...how, strict: true });
  const lost = dub.lines.length - input.lines.length;
  return { ...output, notes: [...(lost ? [`${lost === 1 ? 'One line was' : `${lost} lines were`} changed on the original in the meantime, and left out.`] : []), ...notes] };
}

/** Whether a line plays faster than sounds natural, so that shorter words would do it good. */
export const isHurried = ({ speed }: Pick<Line, 'speed'>): boolean => speed > BRISK;

/** In words, how lines fit into their time. */
export function howTheyFit(lines: readonly Pick<Line, 'speed' | 'late'>[]): string {
  if (!lines.length) return '';
  const say = (count: number, one: string, more: string) => count > 0 && (count === 1 ? `${lines.length === 1 ? 'The' : 'One'} line ${one}` : `${count} lines ${more}`);
  const late = lines.filter((l) => l.late).length;
  return [
    say(late, 'is too long even for a fast voice, and runs into what comes next.', 'are too long even for a fast voice, and run into what comes next.'),
    say(lines.filter(isHurried).length - late, 'has to hurry to end in time.', 'have to hurry to end in time.'),
  ].filter(Boolean).join(' ') || `${lines.length === 1 ? 'The' : 'Every'} line fits into its time.`;
}

// ---------------------------------------------------------------------------------------------------------------------
// Mouths

const mouthsOf = (project: Project, lines: readonly Line[]): Mouth[] => lines.flatMap(({ clipId, pictureIds }) => (pictureIds.length ? mouthsUnder(project, clipId, pictureIds) : []));

/**
 * What matching the mouths would order, for its price. It is tried out on a draft, with silent files in place of the voices that do not exist yet: as
 * long as it takes to say their words, and a little longer, so that the price does not turn out higher.
 */
export function mouthsFor(dub: Dub, modelId: string): MakeRequest[] {
  const project = getProject();
  const { transcripts } = useProjectStore.getState();
  const drafts = toSay(dub).map((line, i) => {
    const had = spokenBefore(project, requestFor(line, dub));
    return { line, voice: had ?? makeAsset({ id: `ast_draft${i}`, kind: 'audio', name: 'Voice', hasAudio: true, duration: Math.max(1, secondsToSay(line.translation) * 1.1) }) };
  });
  if (!drafts.length) return [];
  const input = inputFor(dub, project, new Map(drafts.map(({ line, voice }) => [line.id, voice.id])));
  if (!input.lines.length) return [];
  const assets = { ...project.assets, ...Object.fromEntries(drafts.map(({ voice }) => [voice.id, voice])) };
  const { project: draft, output } = runCommand({ ...project, assets }, 'dub_sequence', input, { transcripts });
  const seq = draft.sequences[draft.activeSequenceId]!;
  return mouthsOf(draft, (output as Laid).lines).map((mouth) => {
    const { inputs, params, ...request } = mouthRequest(mouth, seq);
    return { ...request, modelId, inputs: { video: inputs!.video! }, params: params!, later: { audio: Math.max(0.1, assets[inputs!.audio!]!.duration) } };
  });
}

const mouthOrders = (lines: readonly Line[], modelId: string): { mouth: Mouth; request: MakeRequest }[] => mouthsOf(getProject(), lines).map((mouth) => ({ mouth, request: { ...mouthRequest(mouth), modelId } }));

/** What it costs to match the mouths to lines that are on the timeline. Null when nobody knows. */
export const priceOfMouths = async (lines: readonly Line[], modelId: string): Promise<number | null> => (await priceAll(mouthOrders(lines, modelId).map((o) => o.request))).total;

/**
 * Orders footage in which the mouths say the new lines. Each piece has its place over the original while it is being made and shows itself when it is
 * ready. `done` tells how many that were in the end, and why others failed. Null when the person said no to the price.
 */
export async function matchMouths(lines: readonly Line[], modelId: string, { how, ...options }: MakeOptions & { how?: RunOptions } = {}): Promise<{ ordered: number; done: Promise<{ ready: number; failed: string[] }> } | null> {
  const orders = mouthOrders(lines, modelId);
  const started = orders.length ? await makeMany('Match the mouths', orders.map((o) => o.request), { quiet: true, ...options }) : [];
  if (!started) return null;
  const place = (group?: RunOptions) => started.forEach((one, i) => one.status === 'fulfilled' && reserveMouth(orders[i]!.mouth, one.value, orders[i]!.request.name!, group));
  if (how) place(how);
  else if (started.length) runTogether('Match the mouths', place);
  const done = Promise.allSettled(started.map((one) => (one.status === 'fulfilled' ? one.value.done : Promise.reject(one.reason as Error)))).then((ends) => {
    const failed = ends.flatMap((end) => (end.status === 'rejected' ? [reason(end.reason)] : []));
    return { ready: ends.length - failed.length, failed };
  });
  return { ordered: started.length, done };
}

// ---------------------------------------------------------------------------------------------------------------------
// The price of all of it

/**
 * One question about everything that is going to be made: the voices, and the mouths when they are wanted. What comes back goes with the orders, so that
 * nobody is asked twice. Null when the person said no.
 */
export async function agreeOnDub(dub: Dub, approve: NonNullable<MakeOptions['approve']>): Promise<Record<'voices' | 'mouths', MakeOptions> | null> {
  const language = languageName(dub.language) || dub.language;
  const price = async (name: string, requests: MakeRequest[]): Promise<PriceLine | null> => {
    if (!requests.length) return null;
    const { quotes, total } = await priceAll(requests);
    const each = [...new Set(quotes.map((q) => q.explain))];
    return { name: `${name}, ${quotes[0]!.model.name}`, usd: total, explain: each.length > 4 ? '' : each.join(' ') };
  };
  const [orders, lips] = [unspoken(dub).map((o) => o.request), dub.mouths ? mouthsFor(dub, dub.mouths) : []];
  const [voices, mouths] = await Promise.all([price(`${plural(orders.length, 'line')} in ${language}`, forThePrice(orders)), price(`${plural(lips.length, 'mouth')} to match`, lips)]);
  const lines = [voices, mouths].filter((line) => line !== null);
  if (!(await mayCost(`Make it in ${language}`, lines, { approve }))) return null;
  // Whoever said yes to a price that nobody knows is not asked about it again. One that grew in the meantime is a new question.
  const go = (line: PriceLine | null): MakeOptions => (line?.usd === null ? { approve: async () => true } : { approve, approvedUsd: line?.usd ?? 0 });
  return { voices: go(voices), mouths: go(mouths) };
}

// ---------------------------------------------------------------------------------------------------------------------
// Saying single lines again

export interface Correction {
  clipId: string;
  text: string;
}

/**
 * What to order so that lines of the open timeline are said with other words, in the voices that say them now. `had` is a recording of these words from
 * before. The words a line has already are meant as another try, so they are always spoken anew.
 */
export function correctionRequests(corrections: readonly Correction[], project = getProject()): { id: string; request: MakeRequest; had?: Asset }[] {
  const seq = project.sequences[project.activeSequenceId]!;
  return corrections.flatMap(({ clipId, text }) => {
    const clip = findClip(seq, clipId)?.clip;
    if (!clip?.line || !text.trim()) return [];
    const { ai, tags } = project.assets[clip.assetId ?? ''] ?? {};
    const { speaker } = clip.line;
    const voice = ai?.capability === 'voiceover' ? { modelId: ai.model, params: (ai.params ?? {}) as Params } : voiceFor(project, speaker);
    if (!voice) return [];
    const request: MakeRequest = { ...voiceRequest({ text: text.trim(), ...(speaker ? { speaker } : {}) }, voice), ...(tags?.length ? { tags } : {}) };
    const had = text.trim() === clip.line.text ? undefined : spokenBefore(project, request);
    return [{ id: clipId, request, ...(had ? { had } : {}) }];
  });
}

/** Mouths that are still being made for a voice. */
const mouthJobs = (voiceId: string | undefined): string[] => Object.values(useApp.getState().jobs).flatMap(({ id, request }) => (request?.capability === 'lipsync' && request.inputs?.audio === voiceId ? [id] : []));

/**
 * Has lines said again and puts them into their places, as one step. The `pictureIds` of a line are those whose mouth had been matched to the old words:
 * the original is seen there again. Null when the person said no to the price.
 */
export async function correctLines(corrections: readonly Correction[], { how, ...options }: Speaking & { how?: RunOptions } = {}): Promise<{ lines: Line[]; failed: Map<string, string> } | null> {
  const { id: sequenceId } = getSequence();
  const requests = correctionRequests(corrections);
  const title = requests.length === 1 ? 'Say a line again' : `Say ${requests.length} lines again`;
  const spoken = await speakAll(title, requests.filter((r) => !r.had), options);
  if (!spoken) return null;
  for (const { id, had } of requests) if (had) spoken.voices.set(id, had);
  await Promise.all([...spoken.voices.values()].map((voice) => fetchTranscript(voice.id).catch(() => null)));
  if (getSequence().id !== sequenceId) throw new ApiFailure('invalid', 'The new lines are in your library, but another timeline is open now.', 'Open the translated one and say them again: what is spoken already costs nothing.', 0);
  const lines: Line[] = [];
  const place = (group?: RunOptions) => {
    for (const { clipId, text } of corrections) {
      const voice = spoken.voices.get(clipId);
      const jobIds = mouthJobs(findClip(getSequence(), clipId)?.clip.assetId);
      const done = voice && run('say_line_again', { clipId, text: text.trim(), assetId: voice.id, jobIds }, group);
      if (done) lines.push({ clipId, speed: done.output.speed, late: done.output.late, pictureIds: done.output.pictureIds });
    }
  };
  if (how) place(how);
  else runTogether(title, place);
  return { lines, failed: spoken.failed };
}
