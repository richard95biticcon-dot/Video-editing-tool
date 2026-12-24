/** The two studios' working documents: what is being sold, the angles, hooks and scripts, and the clip candidates. */
import { isDraft, original } from 'immer';
import { z } from 'zod';
import { beatTimes, totalSeconds } from '../beatTimes';
import { CAPTION_PRESETS } from '../captions';
import { ASPECTS } from '../defaults';
import { isSpokenInShot } from '../filmed';
import { cutInUse, heardOn, saidFor, type Spoken } from '../fromCut';
import { totalScore } from '../marketing/clips';
import { reviewOf } from '../reviews';
import { correctedWords, snapToSentences } from '../transcripts';
import type { AdHook, AdScript, ClipCandidate, Project, ProofPoint, ScriptBeat } from '../types';
import { listenerFirst, whoIsIn } from '../who';
import { finishedClips } from './clipLook';
import { command, CommandError, type CommandContext } from './define';
import { changeHeadline, followMoment, headlineChange } from './headline';
import { cameraLook } from './pieces';
import { within } from './scenes';
import { beat as beatRole, hex } from './schemas';

const awareness = z.enum(['unaware', 'problem', 'solution', 'product', 'most']).describe('How much the viewer already knows, coldest to warmest.');
const text = (max: number) => z.string().max(max);
const warnings = z.array(text(200)).max(8).describe('What a person should check before posting: missing context, a claim, somebody else\'s music.');
const opening = z.object({ start: z.number().min(0), end: z.number().min(0) }).refine((o) => o.end > o.start, 'the end must be after the start').nullable().describe('A stronger line from inside the moment, played first as a teaser. Seconds in the source file.');
const list = (max = 30) => z.array(text(600)).max(max);
const captionPresetId = z.enum(CAPTION_PRESETS.map((p) => p.id) as [string, ...string[]]);
const beatSource = z.enum(['footage', 'product', 'ai-image', 'ai-video', 'stock', 'avatar', 'text']).describe('Where the picture comes from. Prefer real footage; "text" is a plain card.');

// Kept apart from the defaults: a default inside a partial schema would silently reset every field not mentioned.
const beatFields = {
  role: beatRole,
  name: text(120),
  vo: text(2000).describe('What the voice says, word for word.'),
  overlay: text(300).describe('On-screen text, 9 words or fewer. Empty for none.'),
  button: text(40).optional().describe('Only for the last beat: the words on its button, such as "Shop now". Left out, they are chosen from the offer and the language. Empty for no button.'),
  review: text(1000).nullable().optional().describe('Shows a review on a card for as long as the beat lasts: the id of a testimonial in the product\'s proof, or its exact words. overlay is then the small line under the name. Not for the hook and the last beat. null for no card.'),
  visual: text(1500).describe('What we see, concrete enough to film or generate.'),
  shotId: z.string().nullable(),
  seconds: z.number().min(0.3).max(120).describe('How long it is planned to last. Once the line is recorded or filmed, the recording decides instead.'),
  source: beatSource,
  assetId: z.string().nullable(),
  sourceIn: z.number().min(0),
};

const beatInput = z.object({
  ...beatFields,
  name: beatFields.name.default(''),
  vo: beatFields.vo.default(''),
  overlay: beatFields.overlay.default(''),
  visual: beatFields.visual.default(''),
  shotId: beatFields.shotId.default(null),
  seconds: beatFields.seconds.default(3),
  source: beatFields.source.default('footage'),
  assetId: beatFields.assetId.default(null),
  sourceIn: beatFields.sourceIn.default(0),
});

const hookInput = z.object({
  angleId: z.string().nullable().default(null),
  patternId: z.string().nullable().default(null),
  verbal: text(600).describe('The spoken opening line.'),
  onScreen: text(200).default('').describe('Text on screen in the first second; complements the line, does not repeat it.'),
  visual: text(1000).default('').describe('What frame one shows.'),
  assetId: z.string().nullable().default(null).describe('The video or picture it opens on. null: the first shot of the script.'),
  sourceIn: z.number().min(0).default(0).describe('Where that begins in the file, seconds.'),
  shotId: z.string().nullable().default(null),
  score: z.number().min(0).max(100).nullable().default(null),
  scoreNote: text(600).default(''),
  picked: z.boolean().default(false),
});

const script = (ctx: CommandContext, id: string): AdScript => {
  const found = ctx.project.ad.scripts.find((s) => s.id === id);
  if (!found) throw new CommandError(`No script "${id}".`, `Scripts: ${ctx.project.ad.scripts.map((s) => `${s.id} (${s.title})`).join(', ') || 'none yet; use add_script'}.`);
  return found;
};

const scriptBeat = (s: AdScript, id: string): ScriptBeat => {
  const found = s.beats.find((b) => b.id === id);
  if (!found) throw new CommandError(`No beat "${id}" in "${s.title}".`, `Beats: ${s.beats.map((b) => `${b.id} (${b.role})`).join(', ')}.`);
  return found;
};

/** A card says that a customer wrote this, so it only takes what is there. */
const reviewFor = (ctx: CommandContext, wanted: string | null | undefined): { review?: string | null } => {
  if (!wanted) return wanted === undefined ? {} : { review: null };
  const { product } = ctx.project.ad;
  const found = reviewOf(product, wanted);
  if (found) return { review: found.id };
  const all = product.proof.filter((p) => p.kind === 'testimonial');
  throw new CommandError('The product has no such review.', all.length ? `Reviews: ${all.map((p) => `${p.id} ("${p.text.slice(0, 60)}")`).join(', ')}.` : 'It has none yet. Only a customer can write one.');
};

const makeBeat = (ctx: CommandContext, input: z.output<typeof beatInput>): ScriptBeat => {
  if (input.assetId) ctx.asset(input.assetId);
  return { ...input, ...reviewFor(ctx, input.review), id: ctx.newId('bea'), voAssetId: null, jobId: null };
};

/** What is typed about a product is sent whole at every change. A review that is still there, or was only corrected, keeps its id, because scripts show it. */
function sameProof(ctx: CommandContext, old: readonly ProofPoint[], proof: readonly Omit<ProofPoint, 'id'>[]): ProofPoint[] {
  const free = new Set(old);
  const take = (found: ProofPoint | undefined) => { if (found) free.delete(found); return found?.id; };
  const exact = proof.map((p) => take([...free].find((o) => o.kind === p.kind && o.text === p.text)));
  return proof.map((p, i) => ({ ...p, id: exact[i] ?? take(old.length === proof.length && free.has(old[i]!) && old[i]!.kind === p.kind ? old[i] : undefined) ?? ctx.newId('prf') }));
}

const tenth = (seconds: number) => Math.round(seconds * 10) / 10;
const timesOf = ({ project }: CommandContext, s: AdScript) => beatTimes(project.ad, project.assets, s, null);
const total = (ctx: CommandContext, s: AdScript) => tenth(totalSeconds(timesOf(ctx, s)));

/** A line has lost its voice. A person sees that on its card. */
function tellSilent(ctx: CommandContext, { voAssetId, sourceIn, sourceOut }: AdHook | ScriptBeat, newWords: boolean): void {
  const shot = ctx.project.assets[voAssetId ?? ''];
  if (ctx.actor !== 'ai' || !shot) return;
  const part = JSON.stringify({ assetId: shot.id, start: sourceIn, end: sourceOut ?? shot.duration });
  ctx.note(newWords ? 'It has no voice now: what was recorded says the old words.' : `It has no voice now, because the shot that was there said the line. To hear that voice under the new picture, call this again with voAssetId "${shot.id}" and voPart ${part}.`);
}

/**
 * What was recorded for a hook or beat before a change. New words need a new voice, unless the line was filmed: then the shot
 * says the old words either way. A new shot takes the voice of the old one with it.
 */
const keepRecording = (ctx: CommandContext, idea: AdHook | ScriptBeat, v: { assetId?: string | null | undefined; sourceOut?: number | null | undefined; sourceNext?: number | null | undefined; voAssetId?: string | null | undefined; voPart?: object | null | undefined; jobId?: string | null | undefined }, newWords: boolean) => {
  const filmed = isSpokenInShot(idea);
  const newShot = v.assetId !== undefined && v.assetId !== idea.assetId;
  if (v.voAssetId === undefined && (filmed ? newShot : newWords)) {
    tellSilent(ctx, idea, newWords);
    idea.voAssetId = null;
  }
  if (newShot && v.sourceOut === undefined) delete idea.sourceOut;
  if ((newShot || v.sourceOut !== undefined) && v.sourceNext === undefined) delete idea.sourceNext;
  if (v.voAssetId !== undefined && v.voPart === undefined) delete idea.voPart;
  if (v.jobId !== undefined) delete idea.rewritten;
  else if (newWords && idea.jobId) idea.rewritten = true;
};

/** Lines of the plan that have other words now. Returns how many of them lost the voice that says the old ones. */
export function reworded(ctx: CommandContext, ideas: readonly (AdHook | ScriptBeat)[]): number {
  const voiced = ideas.filter((idea) => idea.voAssetId && !isSpokenInShot(idea)).length;
  for (const idea of ideas) keepRecording(ctx, idea, {}, true);
  for (const s of ctx.project.ad.scripts) if (s.beats.some((b) => ideas.some((idea) => idea.id === b.id))) s.seconds = total(ctx, s);
  return voiced;
}

const FILMED = 'When the line is spoken in the shot itself, give the same file as assetId and voAssetId: the shot then keeps its sound, gets captions, and is shown from sourceIn until sourceOut.';
const recorded = {
  sourceOut: z.number().min(0).nullable().optional().describe('Where the line ends in a shot in which it is spoken, in seconds of the file.'),
  sourceNext: z.number().min(0).nullable().optional().describe('Where the next words begin in that shot, when they follow soon. The shot ends before them.'),
  voAssetId: z.string().nullable().optional(),
  voPart: z.object({ assetId: z.string(), start: z.number().min(0), end: z.number().min(0) }).refine((p) => p.end > p.start, 'the end must be after the start').nullable().optional().describe('The part of the voice recording that says this line, in seconds, when the recording holds more. Its assetId is that of voAssetId.'),
};

/** Assigns only the given fields. */
const merge = (target: object, fields: Record<string, unknown>) => {
  for (const [key, value] of Object.entries(fields)) if (value !== undefined) (target as Record<string, unknown>)[key] = value;
};

/** The marks that are about one end of a moment. */
const ABOUT = { start: ['hook', 'standalone'], end: ['payoff'] };

/** Before the ends of a moment move: what is said about it is about the words it began and ended with, so where others take their place that goes. */
function follow(c: ClipCandidate, to: Partial<Pick<ClipCandidate, 'start' | 'end'>>, said: Spoken): void {
  const moved = (['start', 'end'] as const).filter((edge) => {
    const [from, until] = [Math.min(c[edge], to[edge] ?? c[edge]), Math.max(c[edge], to[edge] ?? c[edge])];
    return said.words.some((w) => (w.start + w.end) / 2 > from && (w.start + w.end) / 2 < until);
  });
  if (to.start !== undefined && to.start !== c.start) {
    c.hookLine = said.line(to.start).slice(0, 500) || c.hookLine;
    // It would be heard twice in a row.
    if (c.opening && Math.abs(c.opening.start - to.start) < 0.05) c.opening = null;
  }
  if (!moved.length || !Object.keys(c.scores).length) return;
  for (const edge of moved) for (const id of ABOUT[edge]) delete c.scores[id];
  c.score = totalScore(c.scores);
  c.warnings = [...new Set([...moved.map((edge) => `Its ${edge} was moved after this was written.`), ...c.warnings])].slice(0, 8);
}

/** What is said in a recording, read off the project as it was before the edit: these edits change moments, not words, and a draft is slow to read. */
const saidIn = ({ project, transcripts }: CommandContext, assetId: string): Spoken | undefined => saidFor(isDraft(project) ? original(project)! : project, assetId, transcripts);

/**
 * The AI chooses by the words and does not see whose face goes with the first ones, so the answer to it says so. It is no note, because a note pops up
 * when the studio lets the AI look for moments, and people have it beside the moment.
 */
function firstFace(ctx: CommandContext, assetId: string): (moment: ClipCandidate) => { opensOn?: string } {
  const said = ctx.transcripts[assetId];
  // On a finished cut another camera may be on.
  if (ctx.actor !== 'ai' || !said || cutInUse(ctx.project)?.assetId === assetId) return () => ({});
  const [who, words] = [whoIsIn(ctx.project, assetId, ctx.transcripts), correctedWords(ctx.project, assetId, said.words)];
  return ({ start, end, opening }) => {
    const first = listenerFirst(who, words, opening ?? { start, end });
    if (!first) return {};
    const [seen, listens] = [first.seen.join(' and '), first.seen.length > 1 ? 'only listen' : 'only listens'];
    return { opensOn: `${seen}, who ${listens}. Until second ${first.until.toFixed(1)} ${first.speaks} is heard and not seen. Choose another start if the line allows it, or mention it.` };
  };
}

export const studioCommands = [
  command({
    name: 'set_product', title: 'Product details', group: 'ads',
    description: 'Fills in what is being sold and to whom. Lists replace the old list. Only write facts the user or their website gave you; never invent proof, numbers or testimonials.',
    input: z.object({
      name: text(200), callIt: text(80).describe('What people call it in the middle of a sentence, e.g. "the Halden pan".'), url: text(1000), category: text(200), description: text(6000), price: text(100), offer: text(500),
      occasion: text(200).describe('What people buy it for on a date, with the last day to order when it is known: "Christmas, last orders 18 December". Empty when there is none.'),
      benefits: list(), features: list(), objections: list(), competitors: list(),
      proof: z.array(z.object({ kind: z.enum(['testimonial', 'stat', 'award', 'study', 'press', 'guarantee']), text: text(1000), source: text(500).default('') })).max(60),
      audiences: z.array(z.object({ name: text(200), pains: list().default([]), desires: list().default([]), language: list().default([]).describe('Phrases these people really use.'), awareness: awareness.default('problem') })).max(12),
      imageAssetIds: z.array(z.string()).max(60),
    }).partial(),
    run(ctx, { proof, audiences, imageAssetIds, ...v }) {
      const { product } = ctx.project.ad;
      merge(product, v);
      if (proof) product.proof = sameProof(ctx, product.proof, proof);
      if (audiences) product.audiences = audiences.map((a) => ({ ...a, id: product.audiences.find((old) => old.name === a.name)?.id ?? ctx.newId('aud') }));
      if (imageAssetIds) {
        const film = imageAssetIds.map((id) => ctx.asset(id)).find((a) => a.kind !== 'image' && !product.imageAssetIds.includes(a.id));
        if (film) throw new CommandError(`"${film.name}" is not a picture.`, 'The storyboard finds films and sounds in the library by themselves.');
        product.imageAssetIds = [...new Set(imageAssetIds)].filter((id) => ctx.asset(id).kind === 'image');
      }
      return { audiences: product.audiences.map((a) => ({ id: a.id, name: a.name })) };
    },
  }),

  command({
    name: 'add_angles', title: 'Add angles', group: 'ads',
    description: 'Adds selling angles: the one argument an ad makes. Ground each in the product\'s real proof.',
    input: z.object({ angles: z.array(z.object({ patternId: z.string().default('custom').describe('Its id in get_craft angles, when it is one of those.'), title: text(200), premise: text(1500), audienceId: z.string().nullable().default(null), awareness: awareness.default('problem'), proof: text(1000).default(''), picked: z.boolean().default(false) })).min(1).max(30), replace: z.boolean().default(false).describe('Drops existing angles that were not picked.') }),
    run(ctx, input) {
      const { ad } = ctx.project;
      if (input.replace) ad.angles = ad.angles.filter((a) => a.picked);
      const added = input.angles.map((a) => ({ ...a, id: ctx.newId('ang'), origin: ctx.actor }));
      ad.angles.push(...added);
      return { angles: added.map((a) => ({ id: a.id, title: a.title })) };
    },
  }),

  command({
    name: 'set_angle', title: 'Edit angle', group: 'ads',
    description: 'Changes an angle, or picks it for the campaign.',
    input: z.object({ angleId: z.string(), title: text(200).optional(), premise: text(1500).optional(), proof: text(1000).optional(), awareness: awareness.optional(), audienceId: z.string().nullable().optional(), picked: z.boolean().optional() }),
    run(ctx, { angleId, ...v }) {
      const angle = ctx.project.ad.angles.find((a) => a.id === angleId);
      if (!angle) throw new CommandError(`No angle "${angleId}".`, `Angles: ${ctx.project.ad.angles.map((a) => a.id).join(', ') || 'none yet; use add_angles'}.`);
      merge(angle, v);
      return { angleId };
    },
  }),

  command({
    name: 'add_hooks', title: 'Add hooks', group: 'ads',
    description: 'Adds hook ideas: the first one to three seconds. A hook has three parts that work together: the spoken line, the text on screen, and what frame one shows. Vary the pattern, not just the wording.',
    input: z.object({ hooks: z.array(hookInput).min(1).max(60), replace: z.boolean().default(false).describe('Drops existing hooks that were not picked.') }),
    run(ctx, input) {
      const { ad } = ctx.project;
      if (input.replace) ad.hooks = ad.hooks.filter((h) => h.picked);
      for (const { assetId } of input.hooks) if (assetId) ctx.asset(assetId);
      const added: AdHook[] = input.hooks.map((h) => ({ ...h, id: ctx.newId('hok'), voAssetId: null, jobId: null, origin: ctx.actor }));
      ad.hooks.push(...added);
      return { hooks: added.map((h) => ({ id: h.id, verbal: h.verbal })) };
    },
  }),

  command({
    name: 'set_hook', title: 'Edit hook', group: 'ads',
    description: `Changes a hook: its spoken words, its text on the screen, its opening shot and first frame, its voice take, or whether it is picked for the variants. ${FILMED}`,
    input: z.object({ hookId: z.string(), assetId: z.string().nullable().optional(), sourceIn: z.number().min(0).optional(), ...recorded, jobId: z.string().nullable().optional(), angleId: z.string().nullable().optional(), patternId: z.string().nullable().optional(), verbal: text(600).optional(), onScreen: text(200).optional(), visual: text(1000).optional(), shotId: z.string().nullable().optional(), score: z.number().min(0).max(100).nullable().optional(), scoreNote: text(600).optional(), picked: z.boolean().optional() }),
    run(ctx, { hookId, ...v }) {
      const hook = ctx.project.ad.hooks.find((h) => h.id === hookId);
      if (!hook) throw new CommandError(`No hook "${hookId}".`, `Hooks: ${ctx.project.ad.hooks.map((h) => h.id).join(', ') || 'none yet; use add_hooks'}.`);
      if (v.assetId) ctx.asset(v.assetId);
      if (v.voAssetId) ctx.asset(v.voAssetId);
      if (v.angleId && !ctx.project.ad.angles.some((a) => a.id === v.angleId)) throw new CommandError(`No angle "${v.angleId}".`, `Angles: ${ctx.project.ad.angles.map((a) => a.id).join(', ') || 'none yet; use add_angles'}.`);
      keepRecording(ctx, hook, v, v.verbal !== undefined && v.verbal !== hook.verbal);
      merge(hook, v);
      return { hookId };
    },
  }),

  command({
    name: 'remove_ideas', title: 'Remove ideas', group: 'ads',
    description: 'Removes angles, hooks, scripts, structures of other ads or clip suggestions by id.',
    input: z.object({ ids: z.array(z.string()).min(1) }),
    run(ctx, { ids }) {
      const { ad, clip } = ctx.project;
      const gone = new Set(ids);
      ad.angles = ad.angles.filter((a) => !gone.has(a.id));
      ad.hooks = ad.hooks.filter((h) => !gone.has(h.id));
      ad.scripts = ad.scripts.filter((s) => !gone.has(s.id));
      if (ad.structures) ad.structures = ad.structures.filter((s) => !gone.has(s.id));
      clip.candidates = clip.candidates.filter((c) => !gone.has(c.id));
      return { ok: true };
    },
  }),

  command({
    name: 'add_script', title: 'Add script', group: 'ads',
    description: 'Adds a full ad script as a list of beats. The first beat must be the hook. Speech runs at about 2.5 words a second, so a 30 second ad holds about 75 spoken words.',
    input: z.object({ title: text(200), structureId: z.string().default('custom'), angleId: z.string().nullable().default(null), beats: z.array(beatInput).min(1).max(40) }),
    run(ctx, input) {
      const s: AdScript = { id: ctx.newId('scr'), title: input.title, structureId: input.structureId, angleId: input.angleId, seconds: 0, beats: input.beats.map((b) => makeBeat(ctx, b)), origin: ctx.actor };
      s.seconds = total(ctx, s);
      ctx.project.ad.scripts.push(s);
      return { scriptId: s.id, seconds: s.seconds, beats: s.beats.map((b) => ({ id: b.id, role: b.role })) };
    },
  }),

  command({
    name: 'set_script', title: 'Edit script', group: 'ads',
    description: 'Renames a script or replaces all of its beats by new ones, which have no voice yet. set_beat changes one and keeps the rest.',
    input: z.object({ scriptId: z.string(), title: text(200).optional(), angleId: z.string().nullable().optional(), structureId: z.string().optional(), beats: z.array(beatInput).min(1).max(40).optional() }),
    run(ctx, { scriptId, beats, ...v }) {
      const s = script(ctx, scriptId);
      merge(s, v);
      if (beats) s.beats = beats.map((b) => makeBeat(ctx, b));
      s.seconds = total(ctx, s);
      return { scriptId, seconds: s.seconds };
    },
  }),

  command({
    name: 'set_beat', title: 'Edit beat', group: 'ads',
    description: `Changes one beat of a script: its line, on-screen text, picture, length, or the media chosen for it. ${FILMED}`,
    input: z.object(beatFields).partial().extend({ scriptId: z.string(), beatId: z.string(), ...recorded, jobId: z.string().nullable().optional() }),
    run(ctx, { scriptId, beatId, ...v }) {
      const s = script(ctx, scriptId);
      const b = scriptBeat(s, beatId);
      if (v.assetId) ctx.asset(v.assetId);
      if (v.voAssetId) ctx.asset(v.voAssetId);
      keepRecording(ctx, b, v, v.vo !== undefined && v.vo !== b.vo);
      merge(b, { ...v, ...reviewFor(ctx, v.review) });
      const time = timesOf(ctx, s).find((t) => t.id === beatId)!;
      s.seconds = total(ctx, s);
      return { beatId, seconds: s.seconds, ...(v.seconds !== undefined && time.recorded ? { note: `Its recording decides how long it lasts: ${tenth(time.seconds)} s.` } : {}) };
    },
  }),

  command({
    name: 'edit_beats', title: 'Rearrange beats', group: 'ads',
    description: 'Adds, removes or reorders beats in a script. What one says or shows, and how long it is, is changed with set_beat.',
    input: z.object({ scriptId: z.string(), add: beatInput.extend({ index: z.number().int().min(0).optional() }).optional(), remove: z.array(z.string()).optional(), order: z.array(z.string()).optional().describe('Every beat id in the new order.') }),
    run(ctx, input) {
      const s = script(ctx, input.scriptId);
      if (input.remove) s.beats = s.beats.filter((b) => !input.remove!.includes(b.id));
      if (input.add) {
        const { index, ...fields } = input.add;
        s.beats.splice(index ?? s.beats.length, 0, makeBeat(ctx, fields));
      }
      if (input.order) {
        const rank = new Map(input.order.map((id, i) => [id, i]));
        if (s.beats.some((b) => !rank.has(b.id))) throw new CommandError('The new order must list every beat.', `Beats: ${s.beats.map((b) => b.id).join(', ')}.`);
        s.beats.sort((a, b) => rank.get(a.id)! - rank.get(b.id)!);
      }
      if (!s.beats.length) throw new CommandError('A script needs at least one beat.', 'Use remove_ideas to delete the script.');
      s.seconds = total(ctx, s);
      return { beats: s.beats.map((b) => ({ id: b.id, role: b.role })), seconds: s.seconds };
    },
  }),

  command({
    name: 'set_ad_settings', title: 'Ad settings', group: 'ads',
    description: 'Sets the platforms the ads run on, the shapes, the voice, the music and the caption style used when ads are built.',
    input: z.object({
      step: z.enum(['product', 'angles', 'hooks', 'script', 'storyboard', 'variants']), platforms: z.array(z.string()).max(12), aspects: z.array(z.enum(Object.keys(ASPECTS) as [string, ...string[]])).max(5),
      voice: z.object({ provider: z.string(), voiceId: z.string(), model: z.string(), speed: z.number().min(0.5).max(2) }).partial(),
      musicAssetId: z.string().nullable(), captionPreset: captionPresetId,
    }).partial(),
    run(ctx, { voice, ...v }) {
      if (v.musicAssetId) ctx.asset(v.musicAssetId);
      merge(ctx.project.ad, v);
      if (v.captionPreset) delete ctx.project.ad.captionStyle;
      if (voice) merge(ctx.project.ad.voice, voice);
      return { ok: true };
    },
  }),

  command({
    name: 'set_clip_settings', title: 'Clip settings', group: 'clips',
    description: 'Chooses the long recording to clip from, a video or only sound, and the recipe applied to every clip made from it.',
    input: z.object({
      step: z.enum(['source', 'moments', 'style', 'review']), sourceAssetId: z.string().nullable(),
      fromCut: z.string().nullable().describe('A timeline that is a finished cut of it, such as an episode with several cameras: clips show what is on it, and what was cut out stays out. null: the recording as it is.'),
      topic: text(1000),
      recipe: z.object({
        aspect: z.enum(['9:16', '1:1', '4:5', '16:9']), layout: z.enum(['follow', 'fill', 'blur', 'split', 'letterbox', 'screen']).describe('follow: whoever speaks fills the frame. split: two people above each other in every shot that shows both, and whoever is filmed alone fills the frame. screen: for a screen, game or slides with a small camera picture in it; the camera large above the screen. find_camera_picture has to know the recording first.'),
        both: z.boolean().describe('For the layout "follow": while two people talk at once or take quick turns, both are shown, one above the other. On unless it is false.'),
        camera: z.object(cameraLook).partial().describe('For the layout "screen".'), captionPreset: captionPresetId,
        captions: z.boolean(), speakerColors: z.boolean().describe('Every caption in the colour of the person who says it, so that a conversation can be followed with the sound off. Change a colour with style_speaker.'),
        headline: z.boolean(), headlineLook: headlineChange.describe('How headlines look, where they stand and how long they stay. Only what is named changes.'), removeSilences: z.boolean(), silenceSeconds: z.number().min(0.2).max(3), removeFillers: z.boolean(), punchIns: z.boolean(),
        smoothJumps: z.boolean().describe('Smooth cuts where something was cut out and no punch-in covers it.'), progressBar: z.boolean(),
        pace: z.number().min(0.8).max(1.5).describe('How fast the finished clip plays. 1.1 is a tenth faster than it was recorded, with voices at their own pitch.'),
        minSeconds: z.number().min(3).max(600), maxSeconds: z.number().min(5).max(900),
        backdropAssetId: z.string().nullable().describe('For recordings that are only sound: an image to show, such as the cover of the podcast.'),
        backdropColor: hex.nullable().describe('For the same: the colour behind the words. null is the background of the brand.'),
        wave: z.boolean().describe('For the same: show the voice as a sound wave.'),
        musicAssetId: z.string().nullable().describe('Music that plays quietly under every clip, from its start to its end. null is none. Finished clips get it with hand_on_look and "music".'),
      }).partial(),
    }).partial(),
    run(ctx, { recipe, ...v }) {
      const { clip: studio } = ctx.project;
      if (v.sourceAssetId) ctx.asset(v.sourceAssetId);
      const cut = v.fromCut ? ctx.sequence(v.fromCut) : ctx.project.sequences[studio.fromCut ?? ''];
      if (cut && v.fromCut !== null) {
        const heard = heardOn(ctx.project, cut).map((h) => h.assetId);
        if (v.fromCut && !heard.length) throw new CommandError(`Nobody is heard on "${cut.name}".`, 'Choose a timeline on which a recording is played.');
        // Another recording was chosen, or another cut: both have to be about the same.
        if (v.fromCut && !heard.includes(v.sourceAssetId ?? studio.sourceAssetId ?? '')) v.sourceAssetId = heard[0]!;
        else if (!v.fromCut && v.sourceAssetId && !heard.includes(v.sourceAssetId)) delete studio.fromCut;
      }
      const image = recipe?.backdropAssetId ? ctx.asset(recipe.backdropAssetId) : null;
      if (image && image.kind !== 'image') throw new CommandError(`"${image.name}" is not a picture.`, 'Choose an image to show with the sound.');
      const music = recipe?.musicAssetId ? ctx.asset(recipe.musicAssetId) : null;
      if (music && music.kind !== 'audio') throw new CommandError(`"${music.name}" is not a piece of music.`, 'Choose a sound file.');
      // Whether a recording is shown as it is was said about the one there was.
      if (v.sourceAssetId && v.sourceAssetId !== studio.sourceAssetId && v.fromCut === undefined && studio.fromCut === null) delete studio.fromCut;
      merge(ctx.project.clip, v);
      const { recipe: own } = ctx.project.clip;
      if (recipe) merge(own, { ...recipe, ...(recipe.camera ? { camera: { ...own.camera, ...recipe.camera } } : {}), ...(recipe.headlineLook ? { headlineLook: changeHeadline(ctx, own.headlineLook ?? {}, recipe.headlineLook) } : {}) });
      if (recipe?.captionPreset) delete own.captionStyle;
      return { ok: true };
    },
  }),

  command({
    name: 'add_candidates', title: 'Suggest clips', group: 'clips',
    description: 'Adds moments of a long video worth cutting out as clips. start and end are seconds in the source file, and are moved to the nearest sentence edges; a laugh right after the last sentence is taken in. A good clip opens on its strongest line, makes sense with no context, and ends on a payoff or on the laugh and the short answer it gets. It does not open on a line that points back to something said earlier, nor on a long question when the answer makes sense without it.',
    input: z.object({
      assetId: z.string(),
      candidates: z.array(z.object({
        start: z.number().min(0), end: z.number().min(0), title: text(200),
        headline: text(120).default('').describe('On-screen text for the first seconds that tells a stranger who is talking or what is at stake.'),
        hookLine: text(500).default('').describe('The line it opens on, word for word.'),
        why: text(1000).default(''), score: z.number().min(0).max(100).default(50), scores: z.record(z.string(), z.number()).default({}),
        warnings: warnings.default([]), opening: opening.default(null),
      })).min(1).max(60),
      replace: z.boolean().default(false).describe('Drops earlier suggestions that were not kept.'),
    }),
    run(ctx, input) {
      const asset = ctx.asset(input.assetId);
      const { clip } = ctx.project;
      if (input.replace) clip.candidates = clip.candidates.filter((c) => c.status === 'kept' || c.status === 'made');
      const said = saidIn(ctx, asset.id);
      const added = input.candidates.flatMap((c) => {
        // Whoever suggested the times read them off a transcript, and rarely to the tenth of a second.
        const rough = said ? snapToSentences(said.words, c.start, c.end, said.reactions) : c;
        const start = Math.max(0, rough.start);
        const end = Math.min(asset.duration || rough.end, rough.end);
        if (end - start < 1) { ctx.note(`Skipped "${c.title}": shorter than a second.`); return []; }
        const hookLine = c.hookLine || (said?.line(start).slice(0, 500) ?? '');
        return [{ ...c, start, end, hookLine, id: ctx.newId('cnd'), assetId: asset.id, status: 'suggested' as const, sequenceId: null, origin: ctx.actor }];
      });
      clip.candidates.push(...added);
      clip.candidates.sort((a, b) => b.score - a.score);
      const face = firstFace(ctx, asset.id);
      return { candidates: added.map((c) => ({ id: c.id, title: c.title, ...face(c) })) };
    },
  }),

  command({
    name: 'set_candidate', title: 'Edit clip suggestion', group: 'clips',
    description: 'Adjusts a suggested moment, or keeps or rejects it. When you move its start or end, give why, warnings and scores again: marks about the old one are dropped. hookLine follows the start by itself. When it is a finished clip already, another headline is in that at once; another start, end or opening only after renew_clips.',
    input: z.object({
      candidateId: z.string(), start: z.number().min(0).optional(), end: z.number().min(0).optional(), title: text(200).optional(), headline: text(120).optional(),
      hookLine: text(500).optional(), why: text(1000).optional(), score: z.number().min(0).max(100).optional(), scores: z.record(z.string(), z.number()).optional(),
      warnings: warnings.optional(), opening: opening.optional(), status: z.enum(['suggested', 'kept', 'rejected']).optional(),
    }),
    run(ctx, { candidateId, ...v }) {
      const c = ctx.project.clip.candidates.find((x) => x.id === candidateId);
      if (!c) throw new CommandError(`No clip suggestion "${candidateId}".`);
      const { duration = 0 } = ctx.project.assets[c.assetId] ?? {};
      if (v.end && duration) v.end = Math.min(v.end, duration);
      if ((v.end ?? c.end) <= (v.start ?? c.start)) throw new CommandError('The end must be after the start.');
      const said = v.start === undefined && v.end === undefined ? undefined : saidIn(ctx, c.assetId);
      if (said) follow(c, v, said);
      const { headline } = v;
      if (headline?.trim()) for (const { id } of finishedClips(ctx.project, c)) within(ctx, id, () => followMoment(ctx, c.headline, headline));
      merge(c, v);
      return { candidateId, ...(v.start !== undefined || v.opening !== undefined ? firstFace(ctx, c.assetId)(c) : {}) };
    },
  }),
];
