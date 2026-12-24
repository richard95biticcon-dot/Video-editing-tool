/** The cover of a video: the moment it shows, and words that stand on nothing but the cover. */
import { z } from 'zod';
import { coverClip, gridCrop, hasFootage } from '../covers';
import { DEFAULT_TEXT_STYLE, TITLE_PRESETS, mergeStyle, titlePreset } from '../textStyles';
import { framesToSeconds, secondsToFrames } from '../time';
import { sequenceDuration } from '../timeline';
import type { Cover, CoverTitle, Project, Sequence, TextContent, TextStyle } from '../types';
import { clone } from '../util';
import { command, CommandError } from './define';
import { textHeight, titleStyle } from './graphics';
import { at, textStyle } from './schemas';

const input = z.object({
  sequenceId: z.string().optional().describe('Left out: the open sequence.'),
  at: at.nullable().optional().describe('The moment it shows, in seconds. null: the video has no cover any more.'),
  title: z.string().max(200).nullable().optional().describe('Words on the cover, three to six of them, so that they can be read when it is as small as a stamp. *Asterisks* colour a word. null takes them away.'),
  preset: z.enum(TITLE_PRESETS.map((p) => p.id) as [string, ...string[]]).optional().describe('How the words look, as in add_text, but a quarter larger. Left out: as before, or headline.'),
  follows: z.string().nullable().optional().describe('Id of a title style of this project instead of a preset. The words change with it later.'),
  style: textStyle.optional(),
  x: z.number().min(-0.5).max(0.5).optional(),
  y: z.number().min(-0.5).max(0.5).optional().describe('The middle of the words as fractions from the middle of the frame, y down. find_covers names a calm place for every frame.'),
  width: z.number().min(0.05).max(1).optional().describe('Where the lines break, as a fraction of the frame.'),
  words: z.boolean().optional().describe('true: also shows the texts, captions and graphics that the video has at that moment. Left out: as before, or only when the video is nothing but texts and graphics.'),
});

/** The same with the moment in frames, which is what the window for covers works with. */
export type CoverChange = Omit<z.output<typeof input>, 'sequenceId' | 'at'> & { at?: number };

type Styled = Pick<Project, 'textStyles' | 'sequences'>;

/** A cover is looked at as small as a stamp, so its words are larger than the same title in the video. */
const larger = (style: TextStyle): TextStyle => ({ ...style, size: Math.round(style.size * 1.25) });

/** What the words begin with: a style of the project, a preset, or the way they are already. */
function startOf({ textStyles }: Styled, before: CoverTitle | undefined, { preset, follows }: CoverChange): Omit<TextContent, 'text'> & { y: number } {
  const own = textStyles?.[follows ?? ''];
  if (own) return { style: larger(clone(own.style)), width: own.width, y: own.y };
  if (before && !preset) return { style: clone(before.text.style), width: before.text.width, y: before.y };
  const { style, width, y } = titlePreset(preset ?? 'headline');
  return { style: larger(mergeStyle(DEFAULT_TEXT_STYLE, style)), width, y };
}

function titleWith(project: Styled, seq: Pick<Sequence, 'width' | 'height'>, before: CoverTitle | undefined, change: CoverChange): CoverTitle | undefined {
  const { title, preset, follows, style, width, x, y } = change;
  const words = title === undefined ? before?.text.text : title;
  if (!words?.trim()) return undefined;
  const start = startOf(project, before, change);
  const followed = follows ?? (follows === null || preset ? undefined : before?.text.follows);
  const text: TextContent = { text: words, width: width ?? before?.text.width ?? start.width, style: mergeStyle(start.style, style ?? {}), ...(followed ? { follows: followed } : {}) };
  const made = { text, x: x ?? before?.x ?? 0, y: y ?? before?.y ?? start.y };
  if (y !== undefined || before) return made;
  // Where a profile page cuts the picture off, words would go with it.
  const most = Math.max(0, gridCrop(seq) / 2 - textHeight(coverClip(made), seq) / 2);
  return { ...made, y: Math.min(most, Math.max(-most, made.y)) };
}

/** A cover after a change. What the change does not name stays. */
export function coverWith(project: Styled, seq: Sequence, before: Cover | undefined, change: CoverChange): Cover {
  const title = titleWith(project, seq, before?.title, change);
  const shows = change.words ?? (before ? before.words : !hasFootage(project, seq));
  const chosen = change.at !== undefined;
  return { at: Math.max(0, Math.min(change.at ?? before!.at, sequenceDuration(seq) - 1)), ...(before?.gone && !chosen ? { gone: true } : {}), ...(title ? { title } : {}), ...(shows ? { words: true } : {}) };
}

export const coverCommands = [
  command({
    name: 'set_cover', title: 'Cover', group: 'sequence',
    description: 'Chooses the cover of a video, also called thumbnail: the picture that stands for it before somebody plays it. It is one moment of the timeline, without the texts of the video, and can have a title of its own that only the cover shows. The export writes it beside the video as a JPG. Call find_covers first: it finds the moments that work, says why, and names a calm place for the words. Give only what should change. A cover keeps its moment when the timeline is edited.',
    input,
    run(ctx, { sequenceId, at, ...change }) {
      const seq = ctx.sequence(sequenceId);
      if (at === null) {
        const had = Boolean(seq.cover);
        delete seq.cover;
        return { sequenceId: seq.id, removed: had };
      }
      if (!sequenceDuration(seq)) throw new CommandError(`"${seq.name}" is empty, so there is no picture for a cover.`, 'Put something on the timeline first.');
      if (at === undefined && !seq.cover) throw new CommandError('Say which moment the cover shows.', 'Give "at" in seconds. find_covers names good ones.');
      if (change.style?.font) change.style.font = ctx.font(change.style.font);
      if (change.follows) titleStyle(ctx, change.follows);
      const frame = at === undefined ? undefined : secondsToFrames(at, seq.fps);
      if (frame !== undefined && frame >= sequenceDuration(seq)) ctx.note('That moment is behind the end of the video, so the cover shows its last frame.');
      seq.cover = coverWith(ctx.project, seq, seq.cover && clone(seq.cover), { ...change, ...(frame === undefined ? {} : { at: frame }) });
      const { title, words } = seq.cover;
      return { sequenceId: seq.id, at: Math.round(framesToSeconds(seq.cover.at, seq.fps) * 1000) / 1000, ...(title ? { title: title.text.text, x: title.x, y: title.y } : {}), ...(words ? { words } : {}) };
    },
  }),
];
