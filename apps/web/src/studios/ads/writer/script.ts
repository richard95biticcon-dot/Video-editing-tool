/** Scripts, single beats and endings written by Claude. */
import { isSilent, readableWords, type AdAngle, type AdHook, type AdScript, type BeatSource, type Project, type ScriptBeat } from '@cutroom/core';
import { getShot, nobodySpeaks, type AdStructure, type Awareness, type BeatRole } from '@cutroom/core/marketing';
import { z } from 'zod';
import { ask, askCost, material } from '../../../ai/claude';
import { openingWords, readingRoom, sourceForShot, wordBudget, type BeatDraft } from '../craft/script';
import { angleText, bodyCraft, ctaCraft, factSheet, RULE_LIST, scriptCraft, SHOT_LIST, SOURCE_LIST, stageText, structureText, visualCraft } from './craft';

export const ROLES = ['hook', 'problem', 'agitate', 'turn', 'mechanism', 'demo', 'benefit', 'proof', 'objection', 'comparison', 'story', 'offer', 'cta'] as const satisfies BeatRole[];
const SOURCES = Object.keys(SOURCE_LIST) as [BeatSource, ...BeatSource[]];

const SYSTEM = `You write the scripts of performance ads, beat by beat: what is said, what stands on the picture, and what we see.

${scriptCraft}

${bodyCraft}

${ctaCraft}

${visualCraft}

Shots, by id
${SHOT_LIST}

Where a picture can come from
${Object.entries(SOURCE_LIST).map(([id, text]) => `- ${id}: ${text}`).join('\n')}

What gets an ad rejected
${RULE_LIST}

Format of a beat
- role and name: from the structure you are given.
- voice: the spoken words, ready to read aloud. No stage directions, no brackets.
- on_screen: at most 7 words that add to the voice, or empty when the picture is enough. No full stop.
- picture: one sentence somebody could film or generate. One action. Name the place, the hands and the object. No text in the picture.
- shot_id: the closest shot from the list.
- source: where this picture should come from.
- The voice may be a computer's. Nobody says they bought, used or tested the product unless the facts contain that person. Reviews are quoted word for word and called reviews.`;

const beat = z.object({ role: z.enum(ROLES), name: z.string(), voice: z.string(), on_screen: z.string(), picture: z.string(), shot_id: z.string(), source: z.enum(SOURCES) });
const schema = z.object({ beats: z.array(beat), title: z.string().describe('What the script is called in a list, up to six words.') });

export function readBeat(item: unknown, seconds: number): BeatDraft | null {
  const { data } = beat.safeParse(item);
  if (!data) return null;
  const shotId = getShot(data.shot_id.trim())?.id ?? null;
  return {
    role: data.role, name: data.name.trim().slice(0, 100), vo: data.voice.trim().slice(0, 2000), overlay: data.on_screen.trim().replace(/\.$/, '').slice(0, 300), visual: data.picture.trim().slice(0, 1500), shotId,
    seconds: Math.max(0.5, seconds), source: data.source ?? sourceForShot(shotId),
  };
}

export interface ScriptWish {
  project: Pick<Project, 'ad' | 'brand'>;
  angle: Pick<AdAngle, 'title' | 'premise' | 'proof' | 'audienceId'> | null;
  awareness: Awareness;
  structure: AdStructure;
  seconds: number;
  /** Words a second of the voice that will read it. */
  pace: number;
  /** The first one opens the script. The body has to work after each of them. */
  hooks: Pick<AdHook, 'verbal' | 'onScreen' | 'visual'>[];
  wish?: string;
}

/** Takes the place of what the rules say about a voice. */
const NOBODY_SPEAKS = 'Nobody speaks in this ad. Leave voice empty in every beat, whatever is said above about a voice. The words on the screen carry it alone, so each beat has a text that is clear without hearing anything: one thought, nine words at most, never only a reaction such as "sound familiar?".';
/** A line written into the wrong field is still the line. */
const unspoken = <T extends { vo: string; overlay: string }>(line: T): T => ({ ...line, vo: '', overlay: line.overlay || line.vo.replace(/\.$/, '').slice(0, 300) });

const scriptPrompt = ({ project, angle, awareness, structure, seconds, pace, hooks: [first, ...others], wish }: ScriptWish): string => [
  factSheet(project, angle?.audienceId), stageText(awareness), angleText(angle),
  `Structure: ${structure.name}. ${structure.summary}\n${structureText(structure)}`,
  nobodySpeaks(structure) ? NOBODY_SPEAKS : '',
  first ? `The ad opens with this hook. Make it the first beat, word for word:\n${nobodySpeaks(structure) ? '' : `spoken: "${first.verbal}"\n`}on screen: "${openingWords(first, nobodySpeaks(structure)).overlay}"\npicture: ${first.visual}` : 'Write the hook yourself, as the first beat.',
  others.length ? `The same body will also run after these hooks. So the second beat must follow on naturally from every one of them, without repeating any:\n${others.map((h) => `- ${h.verbal}`).join('\n')}` : '',
  !nobodySpeaks(structure) && structure.beats.some((b) => b.counted?.words === 0) ? 'Where the ad that the structure was read from has no spoken words, leave voice empty here too. The picture and the text on it carry that beat.' : '',
  wish?.trim() ? `The person adds: ${wish.trim()}` : '',
  `Length: ${seconds} seconds, at most ${nobodySpeaks(structure) ? `${readingRoom(structure.beats.map((b) => b.share * seconds))} words on the screen` : `${wordBudget(seconds, pace)} spoken words`} in total. Write one entry for each of the ${structure.beats.length} beats, in this order.`,
].filter(Boolean).join('\n\n');

/** Letters of one beat in an answer. */
const BEAT = 420;

export const scriptCost = (wish: ScriptWish): number => askCost({ system: SYSTEM, prompts: [scriptPrompt(wish)], answer: wish.structure.beats.length * BEAT });

export async function askForScript(wish: ScriptWish, { signal, count }: { signal: AbortSignal; count: (n: number) => void }): Promise<{ title: string; beats: BeatDraft[] }> {
  const { structure, seconds, hooks: [first] } = wish;
  const reply = await ask({ purpose: 'ads-script', system: SYSTEM, prompt: scriptPrompt(wish), schema, signal, onItems: (items) => count(items.length) });
  const silent = nobodySpeaks(structure);
  const beats = reply.beats.flatMap((b, i) => readBeat(b, (structure.beats[i]?.share ?? 1 / reply.beats.length) * seconds) ?? []).map((b) => (silent ? unspoken(b) : b));
  // The hook is the person's choice, so it stays exactly as it was picked.
  if (first && beats[0]) Object.assign(beats[0], { role: 'hook', ...openingWords(first, silent), ...(first.visual ? { visual: first.visual } : {}) });
  return { title: reply.title.trim().slice(0, 200) || structure.name, beats };
}

export interface Version {
  vo: string;
  overlay: string;
  visual: string;
  shotId: string | null;
}
const version = z.object({ voice: z.string(), on_screen: z.string(), picture: z.string(), shot_id: z.string() });
const versions = z.object({ versions: z.array(version) });

export function readVersion(item: unknown): Version | null {
  const { data } = version.safeParse(item);
  if (!data || !(data.voice.trim() || data.on_screen.trim())) return null;
  return { vo: data.voice.trim().slice(0, 2000), overlay: data.on_screen.trim().replace(/\.$/, '').slice(0, 300), visual: data.picture.trim().slice(0, 1500), shotId: getShot(data.shot_id.trim())?.id ?? null };
}

export interface VersionWish extends Pick<ScriptWish, 'project' | 'awareness' | 'angle' | 'pace'> {
  script: AdScript;
  at: ScriptBeat;
  wish: string;
}

const versionsPrompt = ({ project, script, at, awareness, angle, wish, pace }: VersionWish): string => {
  const text = script.beats.map((b, i) => `${i + 1}. ${b.role} "${b.name}"\nvoice: ${b.vo}\non screen: ${b.overlay}\npicture: ${b.visual}`).join('\n\n');
  const number = script.beats.indexOf(at) + 1;
  const silent = isSilent(script);
  return [
    factSheet(project, angle?.audienceId), stageText(awareness), angleText(angle), material('script', text),
    ...(silent ? [NOBODY_SPEAKS] : []),
    `Write four other versions of beat ${number} (${at.role}). ${wish}`,
    `Each fits between the beats around it without repeating them, and holds at most ${silent ? `${Math.max(4, readableWords(at.seconds))} words on the screen` : `${Math.max(4, wordBudget(at.seconds, pace))} spoken words`}. The four should differ in idea, not only in wording.`,
  ].join('\n\n');
};

export const versionsCost = (wish: VersionWish): number => askCost({ system: SYSTEM, prompts: [versionsPrompt(wish)], answer: 4 * BEAT });

/** Other versions of one beat, in the context of the whole script. */
export async function askForVersions(wish: VersionWish, { signal, onVersion }: { signal: AbortSignal; onVersion: (version: Version) => void }): Promise<void> {
  let done = 0;
  const silent = isSilent(wish.script);
  const take = (items: unknown[]) => {
    for (const item of items.slice(done)) {
      done++;
      const found = readVersion(item);
      if (found) onVersion(silent ? unspoken(found) : found);
    }
  };
  const reply = await ask({ purpose: 'ads-beat', system: SYSTEM, prompt: versionsPrompt(wish), schema: versions, signal, onItems: take });
  take(reply.versions);
}
