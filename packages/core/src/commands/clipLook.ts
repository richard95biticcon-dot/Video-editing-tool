/** One look for all clips that were cut from recordings: captions and headline of one of them, or of the recipe, for the others as well. */
import { z } from 'zod';
import { bedOf, ownMusic } from '../bed';
import { captionsFor, chooseCaptions } from '../captionLook';
import { placeLook, wornCaptions } from '../captionSeat';
import { headlineOf } from '../headlines';
import type { CaptionStyle, Clip, ClipCandidate, HeadlineLook, Project, Sequence, Track } from '../types';
import { clone } from '../util';
import { changeBed } from './bed';
import { command, CommandError, type CommandContext } from './define';
import { dressCaptions } from './graphics';
import { wearHeadline, wearsHeadline, wornHeadline } from './headline';
import { within } from './scenes';
import { colorBySpeaker } from './words';

export interface ClipLook {
  /** Missing where a clip has none. */
  captions?: CaptionStyle;
  /** With captions: every one of them in the colour of the person who says it. */
  speakerColors?: boolean;
  headline?: HeadlineLook;
}

/** The clip of every moment that was made into one, or of one of them, its copies in other shapes, and the ones that a newer clip has replaced. */
export function finishedClips({ clip, sequences }: Pick<Project, 'clip' | 'sequences'>, of?: ClipCandidate): Sequence[] {
  const made = new Set((of ? [of] : clip.candidates).flatMap((c) => c.sequenceId ?? []));
  const belongs = (seq: Sequence | undefined, seen: string[] = []): boolean => seq !== undefined && !seen.includes(seq.id) && (made.has(seq.id) || belongs(sequences[seq.madeFrom ?? ''], [...seen, seq.id]));
  return Object.values(sequences).filter((s) => belongs(s));
}

const captionsOf = ({ tracks }: Sequence): Track | undefined => tracks.find((t) => t.role === 'captions' && t.captionStyle && t.clips.some((c) => c.caption));

export function clipLook(project: Project, seq: Sequence): ClipLook {
  const [track, headline] = [captionsOf(seq), headlineOf(seq)];
  return { ...(track ? { captions: wornCaptions(project, seq, track), speakerColors: bySpeaker(track) } : {}), ...(headline ? { headline: wornHeadline(project, seq, headline) } : {}) };
}

const bySpeaker = ({ captionStyle }: Track): boolean => captionStyle?.speakerColors === true;

/** What new clips get. */
export const usualLook = ({ clip: { recipe }, brand }: Pick<Project, 'clip' | 'brand'>): Required<ClipLook> => ({ captions: captionsFor(recipe, brand), speakerColors: recipe.speakerColors === true, headline: recipe.headlineLook ?? {} });

/** Whether captions have this look already: on this timeline, where the buttons of the apps can leave less room than it is made for. */
function wearsCaptions(project: Project, seq: Sequence, track: Track, look: CaptionStyle): boolean {
  const wanted: Track = { ...track, captionStyle: clone(look) };
  delete wanted.captionSeat;
  placeLook(project, seq, wanted);
  const [a, b] = [track, wanted].map((t) => wornCaptions(project, seq, t) as unknown as Record<string, unknown>);
  return track.clips.every(({ caption }) => !caption || Object.keys(caption.style).every((key) => key === 'y')) && Object.keys({ ...a, ...b }).every((key) => JSON.stringify(a![key]) === JSON.stringify(b![key]));
}

/** What of a look a clip does not have yet. What it has not got at all, such as captions, it does not lack. */
export function lacks(project: Project, seq: Sequence, { captions, speakerColors = false, headline }: ClipLook): { track?: Track; colors?: Track; title?: Clip } {
  const [track, title] = [captionsOf(seq), headlineOf(seq)];
  return {
    ...(captions && track && !wearsCaptions(project, seq, track, captions) ? { track } : {}),
    ...(captions && track && bySpeaker(track) !== speakerColors ? { colors: track } : {}),
    ...(headline && title && !wearsHeadline(project, seq, title, headline) ? { title } : {}),
  };
}

/** The finished clips that look different from what new ones get now, or from this one of them. */
export function clipsThatDiffer(project: Project, from?: Sequence): Sequence[] {
  const look = from ? clipLook(project, from) : usualLook(project);
  return finishedClips(project).filter((seq) => seq.id !== from?.id && Object.keys(lacks(project, seq, look)).length);
}

/** Whether other music plays under this clip than under new ones. Not when somebody has given it their own, or has taken off what new ones have. */
const otherMusic = ({ clip: { recipe } }: Pick<Project, 'clip'>, seq: Sequence): boolean => !ownMusic(seq) && (recipe.musicAssetId ? seq.bed !== recipe.musicAssetId : bedOf(seq).length > 0);
export const clipsWithOtherMusic = (project: Project): Sequence[] => finishedClips(project).filter((seq) => otherMusic(project, seq));

export const clipLookCommands = [
  command({
    name: 'hand_on_look', title: 'One look for the clips', group: 'clips',
    description: 'Gives finished clips the captions and the headline of one of them: fonts, colours, size, height, whether captions are in the colours of the speakers, and how long the headline stays. Words and cuts stay as they are. Without "from" it is the look that new clips get (set_clip_settings, set_usual_captions). Without "to" all finished clips get it, in every shape, and new clips will have it as well. With "music" they also get the music that new clips have, except where somebody has laid their own.',
    input: z.object({
      from: z.string().optional().describe('The clip that looks right.'),
      to: z.array(z.string()).min(1).max(200).optional().describe('Only these clips.'),
      captions: z.boolean().default(true), headline: z.boolean().default(true),
      music: z.boolean().default(false).describe('Also the music of the recipe (musicAssetId in set_clip_settings), or none when there is none.'),
    }),
    run(ctx, input) {
      const { project } = ctx;
      const from = input.from === undefined ? undefined : ctx.sequence(input.from);
      const all = from ? clipLook(project, from) : usualLook(project);
      const look: ClipLook = { ...(input.captions && all.captions ? { captions: all.captions, speakerColors: all.speakerColors === true } : {}), ...(input.headline && all.headline ? { headline: all.headline } : {}) };
      if (!look.captions && !look.headline && !input.music) throw new CommandError(from ? `"${from.name}" has nothing of that to hand on.` : 'There is nothing to hand on.', 'Choose a clip with captions or a headline.');
      const targets = (input.to?.map((id) => ctx.sequence(id)) ?? finishedClips(project)).filter((seq) => seq.id !== from?.id);
      const changed: { sequenceId: string; name: string }[] = [];
      const left: { sequenceId: string; name: string; reason: string }[] = [];
      for (const { id: sequenceId, name } of targets) {
        const reason = within(ctx, sequenceId, () => give(ctx, look, input.music));
        if (typeof reason === 'string') left.push({ sequenceId, name, reason });
        else if (reason) changed.push({ sequenceId, name });
      }
      if (from && !input.to) {
        const { recipe } = project.clip;
        if (look.captions) {
          chooseCaptions(recipe, clone(look.captions), project.brand);
          recipe.speakerColors = look.speakerColors === true;
        }
        if (look.headline) recipe.headlineLook = clone(look.headline);
      }
      // What all clips get, and new ones as well, is no work on a single one of them. See built.ts.
      if (!input.to) for (const { sequenceId } of changed) if (project.sequences[sequenceId]!.built) project.sequences[sequenceId]!.built = { ...project.sequences[sequenceId]!.built };
      return { changed, ...(left.length ? { left } : {}), ...(from && !input.to ? { newClips: true } : {}) };
    },
  }),
];

/** Gives the open clip what it lacks of a look, and the music of new clips when that is wanted. True when that was something, or why it could not be done. */
function give(ctx: CommandContext, look: ClipLook, music: boolean): boolean | string {
  const { track, colors, title } = lacks(ctx.project, ctx.seq, look);
  const bed = music && otherMusic(ctx.project, ctx.seq);
  const shut = ctx.seq.tracks.find((t) => (t === track || t === colors || t.clips.some((c) => c.id === title?.id) || (bed && t.role === 'music')) && !ctx.canEdit(t));
  if (shut) return `Its track "${shut.name}" is ${shut.locked ? 'locked' : 'protected from AI edits'}.`;
  const notes = ctx.notes.length;
  if (track) dressCaptions(ctx, track, look.captions!);
  if (colors) colorBySpeaker(ctx, colors, look.speakerColors === true);
  if (title) wearHeadline(ctx, title, look.headline!);
  if (bed) changeBed(ctx, ctx.project.assets[ctx.project.clip.recipe.musicAssetId ?? '']);
  // Which track it took, or that it stands clear of the buttons, is nothing to say once for every clip.
  ctx.notes.length = notes;
  return Boolean(track || colors || title || bed);
}
