/** Builds ads again that stand on an older plan, each in its own place. */
import { z } from 'zod';
import { changesIn, hasResults, holdsWork, whyNotBuilt } from '../built';
import { aspectOf } from '../defaults';
import { exactFps } from '../time';
import { allClips, sequenceDuration } from '../timeline';
import { buildCommands } from './build';
import { command, invoke, type CommandContext } from './define';
import { named } from './pile';
import { dropScenes } from './scenes';
import { makeAgain, OWN_WORK } from './versions';

const buildAds = named(buildCommands, 'build_ads');

/** Why it is better left as it is, or null. */
function whyLeft(ctx: CommandContext, id: string, anyway: boolean): string | null {
  const seq = ctx.sequence(id);
  const [gone, shut] = [whyNotBuilt(ctx.project, seq), seq.tracks.find((t) => !ctx.canEdit(t) && (t.role === 'main' || t.clips.length))];
  if (gone) return gone;
  if (hasResults(ctx.project, id)) return 'It has results, so it stays the film that people saw. Build a new version beside it.';
  if (shut) return `Its track "${shut.name}" is ${shut.locked ? 'locked' : 'protected from AI edits'}.`;
  const work = anyway ? false : holdsWork(seq, 'plan');
  if (work === false) return null;
  const reason = work ? 'Somebody has worked on it, and that would be lost.' : 'It was built before the app noted who works on an ad, so there may be work in it.';
  return ctx.actor === 'ai' ? `${reason} ${OWN_WORK}` : reason;
}

export const renewCommands = [
  command({
    name: 'renew_ads', title: 'Build ads again', group: 'ads',
    description: 'Builds ads again from their script and hook as these are now, each in its place: after new voices, pictures, words, music, another caption style or a change of the brand. They keep their name, the texts for the post, their cover and the notes on them. get_studio says which ads are out of date. Leaves out ads that somebody has worked on, unless "anyway" is set, and says why. To take edits from one timeline into the others use update_versions.',
    input: z.object({
      sequenceIds: z.array(z.string()).min(1).max(60),
      anyway: z.boolean().default(false).describe('Also ads that somebody has worked on. Their changes are lost, so ask the person first.'),
    }),
    run(ctx, input) {
      const { activeSequenceId } = ctx.project;
      const renewed: { sequenceId: string; name: string; changed: string[]; seconds: number; shotsNeeded: number }[] = [];
      const left: { sequenceId: string; name: string; reason: string }[] = [];
      for (const id of new Set(input.sequenceIds)) {
        const old = ctx.sequence(id);
        const { name, built, variant } = old;
        const reason = whyLeft(ctx, id, input.anyway);
        if (reason) {
          left.push({ sequenceId: id, name, reason });
          continue;
        }
        const changed = changesIn(ctx.project, old);
        const nested = allClips(old).map(({ clip }) => clip.sequenceId);
        const [made] = invoke(ctx, buildAds, {
          scriptIds: [variant!.scriptId!], hookIds: variant!.hookId ? [variant!.hookId] : [], aspects: [aspectOf(old.width, old.height)],
          captions: built?.from?.captions !== null, music: built?.from?.music !== null,
        }).sequences;
        const { sequences, ad } = ctx.project;
        makeAgain(ctx, sequences[made!.sequenceId]!, old);
        delete sequences[made!.sequenceId];
        ad.variants = ad.variants.filter((v) => v.sequenceId !== made!.sequenceId);
        dropScenes(ctx, nested);
        const seq = sequences[id]!;
        renewed.push({ sequenceId: id, name, changed, seconds: Math.round((sequenceDuration(seq) / exactFps(seq.fps)) * 100) / 100, shotsNeeded: made!.shotsNeeded });
      }
      ctx.project.activeSequenceId = activeSequenceId;
      return { renewed, left };
    },
  }),
];
