/**
 * How Claude's calls reach the app's own edits: what is nearly right is taken as it was meant, an edit finds its timeline by the clips it names, and what a
 * button finds out before the same edit is found out here as well.
 */
import { allClips, audibleClips, checkedInput, commandDef, momentsToMake, musicOn, quote, type ClipCandidate, type CommandDef, type CommandInput, type CommandName, type Sequence } from '@cutroom/core';
import { z } from 'zod';
import { findPeople as findIn } from '../../editor/versions/update';
import { ApiFailure } from '../../lib/api';
import { getProject, getSequence } from '../../state/project';
import { combinationsOf } from '../../studios/ads/craft/due';
import { awaitWords, locatePeople } from '../../studios/ads/flow';
import { usedBy } from '../../studios/clips/cuts';
import { findCameras, findPeople, withoutPeople } from '../../studios/clips/produce';
import { awaitTranscripts, ensureBeats } from '../actions';
import { material, plainly } from '../claude';
import { ensureOther, ensureSubjects } from '../framing';
import { ensureLevels } from '../levels';
import { ensureRhythm } from '../rhythm';
import { ensureShots } from '../shots';
import { ensureWho, filmsOn } from '../who';
import { inSentences, planFirst, type Answer, type Hands } from './tool';

// ---------------------------------------------------------------------------------------------------------------------
// What was meant

/** A list or an object that was written as a text. */
function unpacked(value: unknown): unknown {
  if (typeof value !== 'string' || !/^\s*[[{]/.test(value)) return value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return value;
  }
}

/** The value the way a field takes it: a list where it wants several things, one thing where it wants one. */
function fitting(field: z.ZodType, value: unknown): unknown {
  const inner = unpacked(value);
  return [value, inner, [value], ...(Array.isArray(inner) && inner.length === 1 ? (inner as unknown[]) : [])].find((way) => field.safeParse(way).success) ?? value;
}

/** Corrects what can only be meant in one way, such as clipId where a tool takes clipIds. Everything else stays as it is, and the check says what is wrong with it. */
export function meant(schema: z.ZodType, input: unknown): unknown {
  const given = unpacked(input) ?? {};
  if (!(schema instanceof z.ZodObject) || typeof given !== 'object' || Array.isArray(given)) return given;
  const fields = schema.shape as Record<string, z.ZodType>;
  return Object.fromEntries(Object.entries(given).map(([key, value]) => {
    if (fields[key]) return [key, fitting(fields[key], value)];
    const other = key.endsWith('s') ? key.slice(0, -1) : `${key}s`;
    const field = other in given ? undefined : fields[other];
    const fit = field && fitting(field, value);
    return field?.safeParse(fit).success ? [other, fit] : [key, value];
  }));
}

// ---------------------------------------------------------------------------------------------------------------------
// Where it is

const NAMED = /\b(?:clp|trk|mrk)_[A-Za-z0-9]+/g;

interface Place {
  seq: Sequence;
  ids: string[];
}

/** The timelines that hold what an edit names. What is nowhere is left to the edit, which says what is closest. */
function placesOf(input: unknown): Place[] {
  const named = new Set(JSON.stringify(input).match(NAMED));
  if (!named.size) return [];
  return Object.values(getProject().sequences).flatMap((seq) => {
    const ids = [...seq.tracks.flatMap((t) => [t.id, ...t.clips.map((c) => c.id)]), ...seq.markers.map((m) => m.id)].filter((id) => named.has(id));
    return ids.length ? [{ seq, ids }] : [];
  });
}

/** An edit of clips on several timelines, as one for each. Only a plain list of clips can be divided. Each gets the ids that are nowhere, and refuses them. */
function divided(def: CommandDef, input: unknown, places: readonly Place[]): Share[] {
  const { clipIds, ...rest } = input as { clipIds?: string[] };
  if (!clipIds || JSON.stringify(rest).match(NAMED)) {
    throw new ApiFailure('invalid', 'These are on several timelines, and one call works on one of them.', `Make one call for each: ${places.map(({ seq, ids }) => `${ids.slice(0, 20).join(', ')} on ${seq.id}`).join('; ')}.`, 422);
  }
  const held = new Set(places.flatMap(({ ids }) => ids));
  return places.map(({ seq, ids }) => ({ seq, steps: [{ def, input: { ...rest, clipIds: clipIds.filter((id) => ids.includes(id) || !held.has(id)) } }] }));
}

// ---------------------------------------------------------------------------------------------------------------------
// What has to be known first

type Before = { [N in CommandName]?: (input: CommandInput<N>, seq: Sequence, signal: AbortSignal) => Promise<unknown> };

const heard = (_: unknown, seq: Sequence, signal: AbortSignal) => awaitTranscripts(audibleClips(getProject(), seq).map((c) => c.asset.id), signal);
const say = () => {};

/** All of it is free. Words that are being written down are waited for, but none are ordered: that can cost money. */
const BEFORE: Before = {
  add_captions: heard, tighten_speech: heard, keep_pauses: heard, pick_out_words: heard, punch_ins: heard,
  cut_words: ({ everywhere }, seq, signal) => Promise.all((everywhere ? Object.values(getProject().sequences) : [seq]).map((s) => heard(null, s, signal))),
  copy_passage: ({ sequenceId }, seq, signal) => heard(null, getProject().sequences[sequenceId ?? ''] ?? seq, signal),
  studio_voice: ({ clipIds }, seq, signal) => ensureLevels(allClips(seq).flatMap(({ clip }) => (clip.assetId && clipIds.includes(clip.id) ? clip.assetId : [])), signal),
  snap_cuts_to_beat: (_, seq, signal) => (seq.id === getSequence().id ? ensureBeats(signal) : Promise.resolve()),
  cut_to_music: ({ shots, songId }, seq, signal) => ensureRhythm([...(songId ? [songId] : musicOn(getProject(), seq).map((m) => m.asset.id)), ...shots.map((s) => s.assetId)], { signal }),
  auto_reframe: ({ clipIds }, seq, signal) => ensureSubjects(seq, clipIds, signal),
  split_screen: ({ clipIds }, seq, signal) => ensureSubjects(seq, clipIds, signal),
  show_camera: (input, seq, signal) => ensureOther(input, seq, signal),
  add_name_labels: (_, seq, signal) => ensureWho(filmsOn(seq), signal),
  async update_versions({ from, to }, seq, signal) {
    const { sequences } = getProject();
    await findIn(sequences[from ?? seq.id] ?? seq, to.flatMap((id) => sequences[id] ?? []), signal);
  },
  async build_ads({ scriptIds, hookIds = [], aspects = getProject().ad.aspects ?? ['9:16'] }, _, signal) {
    const wanted = combinationsOf({ scriptIds, hookIds, aspects });
    await locatePeople(wanted, signal);
    await awaitWords(wanted, { signal, say });
  },
  async renew_ads({ sequenceIds, only }, _, signal) {
    const wanted = getProject().ad.variants.filter((v) => sequenceIds.includes(v.sequenceId));
    if (!only) await locatePeople(wanted, signal);
    await awaitWords(wanted, { signal, say });
  },
  build_clips({ candidateIds }, _, signal) {
    const wanted = momentsToMake(getProject(), candidateIds);
    return readMoments((c) => wanted.includes(c.id), signal);
  },
  renew_clips: ({ sequenceIds }, _, signal) => readMoments((c) => c.sequenceId !== null && sequenceIds.includes(c.sequenceId), signal),
};

/** The words, levels, shots and faces of these moments. A moment that was moved reaches into a part that nobody has looked at. */
async function readMoments(which: (moment: ClipCandidate) => boolean, signal: AbortSignal): Promise<void> {
  const chosen = getProject().clip.candidates.filter(which);
  const { films, sounds } = usedBy(getProject(), chosen);
  await awaitTranscripts(sounds, signal);
  await ensureLevels(sounds, signal);
  await ensureShots(films.map((f) => f.assetId), signal);
  await findPeople(withoutPeople(getProject(), chosen), signal);
  await findCameras(chosen, signal);
}

/** Where the studio goes on after what the button of a step does, so that the person sees the results. */
const AFTER: { [N in CommandName]?: readonly [CommandName, unknown] } = {
  build_ads: ['set_ad_settings', { step: 'variants' }],
  build_clips: ['set_clip_settings', { step: 'review' }],
};

// ---------------------------------------------------------------------------------------------------------------------

const CLIP_ID = /\bclp_[A-Za-z0-9]+/g;

/** Makes one of the app's own edits, on the timeline `on` or on the one that holds the clips it names. */
export async function edit(def: CommandDef, given: unknown, hands: Hands, on?: string): Promise<Answer> {
  if (hands.held()) throw planFirst();
  const input = meant(def.input, given);
  const wanted = checkedInput(def, input);
  const { activeSequenceId, sequences } = getProject();
  const places = on === undefined ? placesOf(input) : [];
  if (places.length > 1) return editEach(divided(def, input, places), hands);
  const holds = on === undefined ? places[0]?.seq : sequences[on];
  const place = holds?.id === activeSequenceId ? undefined : holds;
  const name = def.name as CommandName;
  const find = BEFORE[name] as ((input: unknown, seq: Sequence, signal: AbortSignal) => Promise<unknown>) | undefined;
  // Without it the edit does what it can, and says what was missing.
  await find?.(wanted, place ?? getSequence(), hands.signal).catch(() => {});
  hands.signal.throwIfAborted();
  const { output, notes } = hands.edit(name, input, place?.id);
  const next = AFTER[name];
  if (next) hands.edit(...next);
  const answer = output === undefined ? 'Done.' : JSON.stringify(output);
  const result = def.quotes ? material(def.quotes, answer) : answer;
  return {
    text: plainly([place && on === undefined ? `On ${place.id} ${quote(place.name)}, which is not open:` : '', result, ...notes.map((note) => `Note: ${note}`)].filter(Boolean).join('\n')),
    clipIds: [...new Set(`${result} ${JSON.stringify(input)}`.match(CLIP_ID) ?? [])], ...(place ? { sequenceId: place.id } : {}),
  };
}

interface Share {
  seq: Sequence;
  steps: readonly { def: CommandDef; input: unknown }[];
}

/** Edits of several timelines, with a line for each. One that does not take them keeps none of the others from theirs. */
export async function editEach(shares: readonly Share[], hands: Hands): Promise<Answer> {
  const lines: string[] = [];
  let done = 0;
  for (const { seq, steps } of shares) {
    const said: string[] = [];
    try {
      for (const { def, input } of steps) {
        said.push((await edit(def, input, hands, seq.id)).text);
        done++;
      }
    } catch (error) {
      hands.signal.throwIfAborted();
      said.push(`${steps[said.length]!.def.name} failed: ${inSentences(error as Partial<ApiFailure>)}`);
    }
    lines.push(`${seq.id} ${quote(seq.name)}: ${said.join(' | ')}`);
  }
  if (!done) throw new ApiFailure('invalid', `Nothing was changed. ${lines.slice(0, 3).join('\n')}`, undefined, 422);
  return { text: lines.join('\n') };
}

export const editCalled = (name: string): CommandDef | undefined => {
  const def = commandDef(name);
  return def?.ai ? def : undefined;
};
