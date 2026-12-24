/** Finding a wording and writing it anew: on the open timeline, or wherever the project says it. */
import { z } from 'zod';
import { swapper, unstarred } from '../accents';
import { retimeWords, wordsText } from '../captions';
import { changeCard, rewriteCard } from '../cards';
import { withSpelling } from '../transcripts';
import type { Project } from '../types';
import { writtenBeside, writtenPlaces, type WrittenPlace } from '../written';
import { CommandError, editableBy, inSteps, type CommandContext, type Steps } from './define';
import { onScenes, retitle } from './graphics';
import { reworded } from './studio';

interface Wording {
  find: string;
  replace: string;
  captions: boolean;
  titles: boolean;
}

/** On the open timeline, or on these of its clips. Returns how often it stood there. */
function replaceHere(ctx: CommandContext, { find, replace, captions, titles }: Wording, only?: ReadonlySet<string>): number {
  let count = 0;
  const swap = swapper(find, replace, () => count++);
  // The words of captions are coloured one by one, without stars.
  const plain = swapper(unstarred(find), unstarred(replace), () => count++);
  // Both halves of a scene that was cut show the same one.
  const scenes = new Set<string>();
  /** Those that say nothing any more. */
  const silent = new Set<string>();
  for (const clip of ctx.editableTracks().flatMap((t) => t.clips)) {
    if (only && !only.has(clip.id)) continue;
    if (titles && clip.text) {
      const next = swap(clip.text.text);
      if (!unstarred(next).trim()) silent.add(clip.id);
      else if (next !== clip.text.text) retitle(ctx, clip, next);
    }
    if (titles && clip.card) changeCard(clip, (card) => rewriteCard(card, swap));
    if (titles && clip.sequenceId && !scenes.has(clip.sequenceId)) {
      onScenes.rewrite?.(ctx, clip, swap);
      scenes.add(clip.sequenceId);
    }
    if (captions && clip.caption) {
      const old = wordsText(clip.caption.words);
      const next = plain(old);
      if (!next.trim()) silent.add(clip.id);
      else if (next !== old) {
        clip.caption.words = retimeWords(clip.caption.words, next);
        clip.name = next;
      }
    }
  }
  if (silent.size) for (const track of ctx.editableTracks()) track.clips = track.clips.filter((c) => !silent.has(c.id));
  const { row } = ctx.seq;
  // What a table put here is put here again when the original has changed.
  if (count && row) ctx.seq.row = Object.fromEntries(Object.entries(row).map(([field, value]) => [field, swapper(unstarred(find), unstarred(replace))(value)]));
  return count;
}

function replaceOpen(ctx: CommandContext, wording: Wording, remember: boolean): number {
  const count = replaceHere(ctx, wording);
  if (count || remember) return count;
  const { find, captions, titles } = wording;
  const says = titles && ctx.actor === 'ai' ? ctx.seq.tracks.flatMap((t) => t.clips.flatMap((c) => c.text?.text ?? [])) : [];
  throw new CommandError(
    `"${find}" does not appear in ${[captions && 'captions', titles && 'titles'].filter(Boolean).join(' or ')}.`,
    says.length ? `The titles say: ${says.slice(0, 12).map((text) => `"${text.replace(/\s+/g, ' ').slice(0, 80)}"`).join(', ')}.` : '',
  );
}

const PLAN: ReadonlySet<WrittenPlace['kind']> = new Set(['product', 'hook', 'script', 'moment', 'brand']);

const LOCKED = { human: 'Its track is locked.', ai: 'Its track is locked, or protected from AI edits because the user wants to handle it by hand.' };

function whyNowhere({ project, transcripts, actor }: Steps, { find, replace }: Wording, places: readonly WrittenPlace[]): CommandError {
  if (!places.length) return new CommandError(writtenPlaces(project, find, transcripts).length ? `"${replace}" is written everywhere already.` : `"${find}" is not written anywhere in this project.`);
  const fixed = new Set(places.map((p) => p.fixed));
  return new CommandError(`"${find}" stands only where this cannot change it.`, [
    fixed.has('said') && 'A voice says it: say the line again with other words.', fixed.has('address') && `It is a part of an address, such as in "${places.find((p) => p.fixed === 'address')!.text.slice(0, 80)}": look for the whole address.`, fixed.has('locked') && LOCKED[actor],
  ].filter(Boolean).join(' '));
}

/** Lines of a list that say nothing any more go, and so does the title of a cover. */
function dropEmpty({ sequences, ad: { product }, brand }: Project, changed: readonly Pick<WrittenPlace, 'kind' | 'of' | 'sequenceId'>[]): void {
  const says = (text: string) => !!unstarred(text).trim();
  for (const { kind, of, sequenceId } of changed) {
    if (kind === 'cover' && !says(sequences[sequenceId!]!.cover!.title!.text.text)) delete sequences[sequenceId!]!.cover!.title;
    else if (kind === 'rule') brand.learned = brand.learned!.filter((l) => says(l.text));
    else if (of === 'benefits' || of === 'features' || of === 'objections') product[of] = product[of].filter(says);
    else if (of === 'proof') product.proof = product.proof.filter((p) => says(p.text));
  }
}

/** What is in the picture is changed on its timeline, and everything else where it lies. */
function replaceAll(step: Steps, wording: Wording, only: readonly string[] | undefined, remember: boolean) {
  const { find, replace, captions, titles } = wording;
  const open = step.project.activeSequenceId;
  const places = () => writtenPlaces(step.project, find, step.transcripts, replace, editableBy(step.actor));
  const all = places();
  const allowed = ({ kind }: WrittenPlace) => (kind === 'caption' ? captions : kind === 'title' || kind === 'graphic' ? titles : kind !== 'rule' || step.actor !== 'ai');
  const wanted = all.filter((p) => !p.fixed && allowed(p) && (!only || only.includes(p.id)));
  if (!wanted.length && !remember) throw whyNowhere(step, wording, all);
  const clips = new Map<string, Set<string>>();
  for (const { sequenceId, clipId } of wanted) if (sequenceId && clipId) clips.set(sequenceId, (clips.get(sequenceId) ?? new Set()).add(clipId));
  const timelines = [...clips].map(([sequenceId, ids]) => step.edit((ctx) => {
    ctx.project.activeSequenceId = sequenceId;
    return { sequenceId, name: ctx.seq.name, replaced: replaceHere(ctx, wording, ids) };
  }));
  const beside = new Set(wanted.filter((p) => !p.clipId).map((p) => p.id));
  const { written, silent } = step.edit((ctx) => {
    ctx.project.activeSequenceId = open;
    let count = 0;
    const [starred, plain] = [swapper(find, replace, () => count++), swapper(unstarred(find), unstarred(replace), () => count++)];
    const slots = writtenBeside(ctx.project).filter((slot) => beside.has(slot.id));
    for (const slot of slots) slot.write((slot.stars ? starred : plain)(slot.text));
    dropEmpty(ctx.project, slots);
    return { written: count, silent: reworded(ctx, slots.flatMap((slot) => slot.line ?? [])) };
  });
  const left = places();
  const inPlan = (p: WrittenPlace) => !p.fixed && PLAN.has(p.kind);
  // Built from the plan again they would say the same, so it is no work on any one of them. See built.ts.
  if (wanted.some(inPlan) && !left.some(inPlan)) {
    step.edit(({ project: { sequences } }) => {
      for (const { sequenceId } of timelines) if (sequences[sequenceId]!.built) sequences[sequenceId]!.built = { ...sequences[sequenceId]!.built };
    });
  }
  if (silent) step.notes.push(`${silent > 1 ? `${silent} lines` : 'One line'} of the plan ${silent > 1 ? 'have' : 'has'} no voice now: what was recorded says the old words.`);
  const videosWith = (fixed: WrittenPlace['fixed']): string | null => {
    const names = [...new Set(left.filter((p) => p.fixed === fixed && allowed(p)).map((p) => step.project.sequences[p.sequenceId!]!.name))];
    return names.length > 1 ? `${names.length} videos` : names.length ? `"${names[0]!}"` : null;
  };
  const [locked, said] = [videosWith('locked'), videosWith('said')];
  if (locked) step.notes.push(`"${find}" still stands in ${locked}, on a track that is locked${step.actor === 'ai' ? ' or protected from AI edits' : ''}.`);
  if (said) step.notes.push(`"${find}" is still said in ${said}. The voice stays as it is.`);
  return { replaced: timelines.reduce((sum, t) => sum + t.replaced, written), timelines, ...(written && { beside: written }) };
}

export const replaceCommands = [
  inSteps({
    name: 'replace_words', title: 'Find and replace', group: 'text',
    description: 'Finds and replaces wording across captions, titles and graphics, for example to fix how a brand name was transcribed. With `everywhere` in the whole project, for example a new price.',
    input: z.object({
      find: z.string().min(1).max(200), replace: z.string().max(200), captions: z.boolean().default(true), titles: z.boolean().default(true),
      everywhere: z.boolean().default(false).describe('In every video, and in post texts, chapters, covers, product details, angles, hooks and scripts.'),
      only: z.array(z.string()).max(20_000).optional().describe('With everywhere: ids of the places, when not all of them.'),
      remember: z.boolean().default(false).describe('Also write it this way in every future transcript and caption of this project. Use it for names.'),
    }),
    steps(step, { everywhere, only, remember, ...wording }): { replaced: number; timelines?: { sequenceId: string; name: string; replaced: number }[]; beside?: number } {
      const [find, write] = [unstarred(wording.find), unstarred(wording.replace)];
      // From here on what was heard is read like this too, so no voice says the old words any more.
      if (remember && write.trim()) step.edit(({ project: { brand } }) => { brand.spellings = withSpelling(brand.spellings, find, write); });
      return everywhere ? replaceAll(step, wording, only, remember) : { replaced: step.edit((ctx) => replaceOpen(ctx, wording, remember)) };
    },
  }),
];
