/** Styles for titles: giving a look a name, letting titles follow it, and changing all of them at once. */
import { z } from 'zod';
import { coverClip } from '../covers';
import { motionPreset } from '../motion';
import { ownName, titleOf } from '../shelf';
import { sameName } from '../speakers';
import { mergeStyle } from '../textStyles';
import { SLOTS, changedSettings, dressTitle, followersOf, lookOf, titleStyles } from '../titleStyles';
import type { Clip, CoverTitle, TitleStyle } from '../types';
import { clone } from '../util';
import { command, CommandError, type CommandContext } from './define';
import { titleStyle } from './graphics';
import { clipIds, motionIn, motionLoop, textStyle } from './schemas';

const styleId = z.string().describe('Id of a title style of this project.');
const name = z.string().trim().min(1).max(80);

function title(ctx: CommandContext, id: string): Clip {
  const { clip } = ctx.clip(id);
  if (!clip.text) throw new CommandError(`${id} is a ${clip.kind} clip, not a title.`, clip.kind === 'caption' ? 'Captions share the style of their track: use set_caption_style.' : 'Only text clips follow a title style.');
  return clip;
}

/** Two styles of one name could not be told apart. */
function assertFree(ctx: CommandContext, wanted: string, but?: TitleStyle): void {
  const taken = titleStyles(ctx.project).find((s) => s.id !== but?.id && sameName(s.name, wanted));
  if (taken) throw new CommandError(`There is a title style called "${taken.name}" already.`, 'Choose another name, or change the one that is there.');
}

/** Covers whose words follow a style. */
const coversWith = (ctx: CommandContext, id: string): { title: CoverTitle; fps: number }[] =>
  Object.values(ctx.project.sequences).flatMap(({ cover, fps }) => (cover?.title?.text.follows === id ? [{ title: cover.title, fps }] : []));

/** Hands what changed in a style on to the titles that follow it. What a title has different elsewhere stays as it is. */
function passOn(ctx: CommandContext, style: TitleStyle, before: TitleStyle): { titles: number; timelines: number } {
  const changed = changedSettings(before, style);
  const all = changed.length ? followersOf(ctx.project, style.id) : [];
  const open = all.filter(({ track }) => ctx.canEdit(track));
  for (const { clip, seq } of open) dressTitle(clip, style, seq.fps, changed);
  if (changed.length) for (const { title, fps } of coversWith(ctx, style.id)) dressTitle(coverClip(title), style, fps, changed);
  const shut = all.filter(({ track }) => !ctx.canEdit(track));
  if (shut.length) ctx.note(`${shut.length === 1 ? 'One title' : `${shut.length} titles`} stayed as before, on ${ctx.actor === 'ai' ? 'locked or protected' : 'locked'} tracks: ${[...new Set(shut.map(({ track, seq }) => `"${track.name}" in "${seq.name}"`))].join(', ')}.`);
  return { titles: open.length, timelines: new Set(open.map(({ seq }) => seq.id)).size };
}

export const styleCommands = [
  command({
    name: 'add_text_style', title: 'New title style', group: 'text',
    description: 'Makes a title style of the project out of how a title looks and moves. The title follows it from then on, and so can others (follow_text_style, or "follows" in add_text): when the style changes, all of them change, in every timeline. Worth it as soon as several titles should look alike. Every title keeps its own words, place and size.',
    input: z.object({ clipId: z.string(), name: name.optional().describe('Short, by its job: "Big hook", "Price".') }),
    run(ctx, input) {
      const clip = title(ctx, input.clipId);
      if (input.name !== undefined) assertFree(ctx, input.name);
      const style: TitleStyle = { ...titleOf(clip, ctx.fps)!, id: ctx.newId('sty'), name: input.name ?? ownName(clip.name.slice(0, 40).trim() || 'Title', titleStyles(ctx.project)) };
      ctx.project.textStyles = { ...ctx.project.textStyles, [style.id]: style };
      clip.text!.follows = style.id;
      return { styleId: style.id, name: style.name };
    },
  }),

  command({
    name: 'set_text_style', title: 'Change title style', group: 'text',
    description: 'Changes a title style, and with it every title that follows it, in every timeline. Give fromClipId to take over how one title looks now ("make them all like this one"), or the settings that should change. Only what changes is handed on: a title that was given another colour keeps it when the font changes. Words, place and size of the titles stay; the size here is what new titles begin with.',
    input: z.object({
      styleId, name: name.optional(), fromClipId: z.string().optional().describe('The title whose look the style takes over.'),
      style: textStyle.optional(), in: motionIn.nullable().optional(), out: motionIn.nullable().optional(), loop: motionLoop.nullable().optional(),
    }),
    run(ctx, input) {
      const style = titleStyle(ctx, input.styleId);
      const before = clone(style);
      if (input.name !== undefined) {
        assertFree(ctx, input.name, style);
        style.name = input.name;
      }
      if (input.fromClipId !== undefined) {
        const clip = title(ctx, input.fromClipId);
        const { style: letters, ...moves } = clone(lookOf(clip, ctx.fps, before));
        for (const slot of SLOTS) delete style[slot];
        Object.assign(style, moves, { style: { ...letters, size: before.style.size } });
        clip.text!.follows = style.id;
      }
      if (input.style) style.style = mergeStyle(style.style, { ...input.style, ...(input.style.font ? { font: ctx.font(input.style.font) } : {}) });
      for (const slot of SLOTS) {
        const move = input[slot];
        if (move === null) delete style[slot];
        else if (move) style[slot] = { id: move.id, seconds: move.seconds ?? motionPreset(move.id)!.seconds, strength: move.strength ?? 1 };
      }
      return { styleId: style.id, name: style.name, ...passOn(ctx, style, before) };
    },
  }),

  command({
    name: 'follow_text_style', title: 'Follow title style', group: 'text',
    description: 'Lets titles follow a style of the project: they take on its look now and change with it later. For a title that follows it already, this puts back what was changed on it. With null they stop following and stay as they look. Words, place and size never change.',
    input: z.object({ clipIds, styleId: styleId.nullable() }),
    run(ctx, input) {
      const style = input.styleId === null ? null : titleStyle(ctx, input.styleId);
      for (const clip of input.clipIds.map((id) => title(ctx, id))) {
        if (!style) delete clip.text!.follows;
        else {
          dressTitle(clip, style, ctx.fps);
          clip.text!.follows = style.id;
        }
      }
      return { changed: input.clipIds };
    },
  }),

  command({
    name: 'remove_text_style', title: 'Remove title style', group: 'text',
    description: 'Takes a title style out of the project. The titles that followed it stay as they look.',
    input: z.object({ styleId }),
    run(ctx, input) {
      const { id, name } = titleStyle(ctx, input.styleId);
      const followers = followersOf(ctx.project, id);
      for (const { clip } of followers) delete clip.text!.follows;
      for (const { title } of coversWith(ctx, id)) delete title.text.follows;
      delete ctx.project.textStyles![id];
      return { removed: name, titles: followers.length };
    },
  }),
];
