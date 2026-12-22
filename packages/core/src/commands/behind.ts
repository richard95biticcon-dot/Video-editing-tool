/** Words behind the person: what was cut out of the picture below a title is laid in front of it. */
import { z } from 'zod';
import { bringInFront, cutOut, cutOutOf, cutOutsBelow, picturesBelow, putBehind, standing, tracksInFront, type Title } from '../behind';
import { clipEnd } from '../timeline';
import type { CutOut } from '../types';
import { command, CommandError, type CommandContext } from './define';

const cutout = z.object({
  assetId: z.string().describe('The see-through file.'),
  of: z.string().optional().describe('The file it was cut out of. Not needed for one that was made here by removing a background.'),
  from: z.number().min(0).optional().describe('Seconds of that file, when only a part of it was cut out.'),
  to: z.number().min(0).optional(),
});

function title(ctx: CommandContext, id: string): Title {
  const found = ctx.clip(id);
  if (!found.clip.text) throw new CommandError(`"${found.clip.name}" is no title.`, 'Only a text clip can stand behind somebody. Captions belong in front, where they can be read.');
  return found;
}

function known(ctx: CommandContext, { assetId, of, from, to }: z.output<typeof cutout>): CutOut {
  const asset = ctx.asset(assetId);
  if (!asset.hasAlpha) throw new CommandError(`"${asset.name}" is not see-through, so it would hide the words.`, 'Use the file that came out of removing the background.');
  const cut = of ? cutOut(asset, ctx.asset(of), { ...(from ? { from } : {}), ...(to ? { to } : {}) }) : cutOutOf(asset, ctx.project.assets);
  if (!cut) throw new CommandError(`Nothing says what "${asset.name}" was cut out of.`, 'Give the file it was cut out of as "of".');
  return cut;
}

/** Why nothing can stand in front of these words. */
function nothing(ctx: CommandContext, at: Title): CommandError {
  const below = picturesBelow(ctx.project, ctx.seq, at);
  if (!below.length) return new CommandError('There is no picture below this title.', 'Lay it over a clip with a person or a product, on a track above that clip.');
  if (below.every((b) => b.clip.kind === 'sequence')) return new CommandError('Below this title lies another timeline, and only a clip can be cut out.', 'Open that timeline and put the title there.');
  return new CommandError('Nothing of the picture below this title is cut out yet.', 'Cut it out first: "Put behind the person" in the menu of the title does that, and put_text_behind for the AI.');
}

export const behindCommands = [
  command({
    name: 'set_text_behind', title: 'Words behind the person', group: 'text',
    description: 'Lays what was cut out of the picture below a title in front of it, so that the words stand behind the person or the product, for exactly the time of the title, with the same framing and colour. Needs cut-outs that exist already: use put_text_behind to make them and do this in one go. The clips in front follow the title and the picture from then on. With behind=false the words stand in front again.',
    input: z.object({
      clipId: z.string().describe('The title.'),
      behind: z.boolean().default(true),
      cutouts: z.array(cutout).min(1).max(60).optional().describe('Which cut-outs to use. Left out: every one in the library that shows what lies below.'),
    }),
    run(ctx, input) {
      const at = title(ctx, input.clipId);
      for (const track of tracksInFront(ctx.seq, at)) ctx.assertEditable(track);
      if (!input.behind) {
        bringInFront(ctx.project, ctx.seq, at, ctx);
        return { clipId: at.clip.id, inFront: [], missing: [] };
      }
      const before = at.clip.behind ?? [];
      const found = input.cutouts?.map((c) => known(ctx, c)) ?? cutOutsBelow(ctx.project, ctx.seq, at);
      const cuts = [...before.filter((c) => !found.some((f) => f.assetId === c.assetId)), ...found];
      putBehind(ctx.project, ctx.seq, at, cuts, ctx);
      const inFront = ctx.seq.tracks.flatMap((t) => t.clips.filter((c) => c.front && c.start < clipEnd(at.clip) && clipEnd(c) > at.clip.start && cuts.some((cut) => cut.assetId === c.assetId)));
      if (!inFront.length) throw nothing(ctx, at);
      const { missing } = standing(ctx.project, ctx.seq, at.clip.id)!;
      const stretches = missing.map((m) => ({ of: m.clip.name, start: ctx.seconds(m.start), end: ctx.seconds(m.end) }));
      if (stretches.length) ctx.note(`The words are still in front from ${stretches.map((s) => `${s.start} to ${s.end} s`).join(' and from ')}, because nothing is cut out there.`);
      return { clipId: at.clip.id, inFront: inFront.map((c) => ctx.describe(c.id)), missing: stretches };
    },
  }),
];
