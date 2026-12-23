/** Takes for a script: every line of an ad gets the recording in which it is said best. */
import { z } from 'zod';
import { AS_GOOD, findTakes, mayHoldTakes, type LineTake } from '../recorded';
import type { AdHook, ScriptBeat } from '../types';
import { command, CommandError, type CommandContext } from './define';

interface Line {
  id: string;
  text: string;
  idea: AdHook | ScriptBeat;
}

/** The lines behind the ids of scripts, hooks and beats, each once and in the order given. */
function linesOf({ project: { ad } }: CommandContext, ids: readonly string[]): Line[] {
  const ofBeat = (b: ScriptBeat): Line => ({ id: b.id, text: b.vo, idea: b });
  const known = new Map<string, Line[]>([
    ...ad.hooks.map((h): [string, Line[]] => [h.id, [{ id: h.id, text: h.verbal, idea: h }]]),
    ...ad.scripts.flatMap((s): [string, Line[]][] => [[s.id, s.beats.map(ofBeat)], ...s.beats.map((b): [string, Line[]] => [b.id, [ofBeat(b)]])]),
  ]);
  const lines = ids.flatMap((id) => {
    const found = known.get(id);
    if (!found) throw new CommandError(`No script, hook or beat "${id}".`, `Scripts: ${ad.scripts.map((s) => s.id).join(', ') || 'none'}. Hooks: ${ad.hooks.map((h) => h.id).join(', ') || 'none'}.`);
    return found;
  });
  return [...new Map(lines.filter((l) => l.text.trim()).map((l) => [l.id, l])).values()];
}

const showsWords = (idea: Line['idea']): boolean => 'source' in idea && idea.source === 'text';
/** A picture somebody chose stays, and a card that only shows words does too: then the take brings nothing but its sound. */
const showsOther = (idea: Line['idea'], take: LineTake): boolean => showsWords(idea) || (idea.assetId !== null && idea.assetId !== take.assetId);

/** The best take. For a card that needs a picture, one that was filmed counts more than an equally good voice. */
function bestOf(ctx: CommandContext, { idea }: Line, takes: readonly LineTake[], all: boolean): LineTake | undefined {
  const file = (t: LineTake) => ctx.asset(t.assetId);
  if (showsWords(idea) || (idea.assetId && !all)) return takes[0];
  const filmed = takes.filter((t) => file(t).kind === 'video' && t.fit >= takes[0]!.fit - AS_GOOD);
  return filmed.sort((a, b) => file(a).createdAt - file(b).createdAt || a.start - b.start).at(-1) ?? takes[0];
}

function put(ctx: CommandContext, { idea }: Line, take: LineTake, all: boolean): 'shot' | 'voice' {
  const { assetId, start, end, next } = take;
  delete idea.sourceNext;
  delete idea.voPart;
  idea.voAssetId = assetId;
  if (ctx.asset(assetId).kind === 'audio' || (!all && showsOther(idea, take))) {
    idea.voPart = { assetId, start, end };
    return 'voice';
  }
  Object.assign(idea, { assetId, sourceIn: start, sourceOut: end, jobId: null, ...(next ? { sourceNext: next } : {}), ...('source' in idea ? { source: 'footage' } : {}) });
  return 'shot';
}

/** Somebody may say a line in it, and nobody has written down what is said. */
const notHeard = ({ project, transcripts }: CommandContext): string[] =>
  Object.values(project.assets).filter((a) => mayHoldTakes(a) && !transcripts[a.id] && a.role !== 'broll' && a.role !== 'product').map((a) => a.id);

export const recordedCommands = [
  command({
    name: 'find_takes', title: 'Find the takes', group: 'ads', quotes: 'recordings',
    description: 'Finds the lines of a script in what was recorded, by the words that are said, and puts the best take on each hook and beat: the shot with its own sound, from the first word to the last. Use it when somebody filmed or spoke the script, in one long file or in many, also when lines were said several times. Free. It only knows recordings that have a transcript, so call transcribe for them first. A line that has a voice keeps it, and one that has another picture gets only the sound of the take. The answer lists the other takes of every line, and under notHeard the recordings without a transcript, in which nothing was looked for. To use another take, call set_beat or set_hook with its assetId as assetId and as voAssetId, its start as sourceIn, its end as sourceOut, and its next as sourceNext.',
    input: z.object({
      ids: z.array(z.string()).min(1).max(100).describe('Scripts, hooks and beats. A script stands for all of its beats.'),
      assetIds: z.array(z.string()).min(1).max(200).optional().describe('Look only in these recordings. Left out: in everything that was recorded.'),
      replace: z.boolean().default(false).describe('Also give a take to lines that have a voice, and take the place of other pictures.'),
    }),
    run(ctx, { ids, assetIds, replace }) {
      const { project, transcripts } = ctx;
      const lines = linesOf(ctx, ids);
      if (!lines.length) throw new CommandError('None of these has a spoken line.', 'Write the lines first, with set_beat or set_hook.');
      for (const id of assetIds ?? []) if (!transcripts[ctx.asset(id).id]?.words.length) throw new CommandError(`"${ctx.asset(id).name}" has no transcript, so its lines are not known.`, 'Call transcribe for it first.');
      const takes = findTakes(project, transcripts, lines, assetIds);
      const unheard = assetIds ? [] : notHeard(ctx);
      if (!takes.size) throw new CommandError('None of these lines is said in a recording whose words are known.', unheard.length ? `Call transcribe first. These have no transcript: ${unheard.slice(0, 20).join(', ')}.` : 'A voice made by AI does not count, and neither does a line that was said in quite different words.');
      return {
        lines: lines.map((line) => {
          const all = takes.get(line.id) ?? [];
          const best = bestOf(ctx, line, all, replace);
          const kept = Boolean(best && line.idea.voAssetId && !replace);
          return { id: line.id, line: line.text.slice(0, 120), used: best && !kept ? { ...best, as: put(ctx, line, best, replace) } : null, kept, others: all.filter((t) => kept || t !== best).slice(0, 5) };
        }),
        ...(unheard.length ? { notHeard: unheard.slice(0, 40) } : {}),
      };
    },
  }),
];
