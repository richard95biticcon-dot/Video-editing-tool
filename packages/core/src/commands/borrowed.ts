/** Structures of ads that were read from a video, or that somebody has thought out. They stand beside the ready ones of the library. */
import { z } from 'zod';
import { repeated } from '../borrowed';
import { ROLE_CRAFT } from '../marketing/roles';
import type { AdStructure, Beat, BeatRole } from '../marketing/types';
import { command, CommandError } from './define';
import { beat as beatRole } from './schemas';

const text = (max: number) => z.string().trim().max(max);

/** "Problem, turn, demo": what happens between the hook and the ask. */
function titled(beats: readonly { role: BeatRole }[]): string {
  const [first, ...others] = [...new Set(beats.slice(1).map((b) => b.role).filter((role) => role !== 'cta'))].slice(0, 4).map((role) => ROLE_CRAFT[role].name);
  return first ? [first, ...others.map((name) => name.charAt(0).toLowerCase() + name.slice(1))].join(', ') : 'Hook and ask';
}

export const borrowedCommands = [
  command({
    name: 'keep_structure', title: 'Keep a structure', group: 'ads',
    description:
      'Keeps how an ad is built, so that scripts can be written on the same frame: what each beat is there for, how long it takes, how many shots and words it has. Only the frame, never what that ad says, shows, costs or is called: write "a number nobody expects", not the number. Its id goes into add_script as structureId. With structureId it replaces that one. A direction that is left empty is filled in for the role.',
    input: z.object({
      structureId: z.string().optional(),
      name: text(80).optional().describe('What it is called in a list, up to five words. Left out: named after its beats.'),
      summary: text(400).optional().describe('One sentence on why this order works.'),
      assetId: z.string().optional().describe('The video it was read from.'),
      beats: z.array(z.object({
        role: beatRole, name: text(80).default(''), seconds: z.number().min(0.3).max(600).describe('How long it lasts there.'),
        goal: text(400).default('').describe('What it does to whoever watches.'), vo: text(400).default('').describe('What kind of line the voice says there.'), overlay: text(400).default('').describe('What kind of text stands on the picture.'),
        shots: z.array(z.string()).max(4).default([]).describe('Ids of shots, the closest first.'), counted: z.object({ shots: z.number().int().min(1).max(500), words: z.number().int().min(0).max(5000) }).optional().describe('How many of each there are in it.'),
      })).min(2).max(20).describe('In order. The first one is the hook.'),
    }),
    run(ctx, { structureId, assetId, name, summary, beats }) {
      const { ad } = ctx.project;
      const old = ad.structures?.find((s) => s.id === structureId);
      if (structureId && !old) throw new CommandError(`No structure "${structureId}" was kept in this project.`, `Kept: ${ad.structures?.map((s) => `${s.id} (${s.name})`).join(', ') || 'none'}. Leave out structureId to keep a new one.`);
      if (assetId) ctx.asset(assetId);
      if (beats[0]!.role !== 'hook' || beats.slice(1).some((b) => b.role === 'hook')) throw new CommandError('The first beat has to be the hook, and only that one.', 'What gets attention again later is a turn, a demo or proof.');

      const source = assetId ?? old?.from?.assetId ?? null;
      const words = ctx.transcripts[source ?? '']?.words ?? [];
      for (const said of [name, summary, ...beats.flatMap((b) => [b.name, b.goal, b.vo, b.overlay])]) {
        const found = said ? repeated(said, words) : null;
        if (found) throw new CommandError(`"${found}" is taken from the video itself.`, 'Only its structure is kept. Say what the beat does, for any product, without the words, names and numbers of that ad.');
      }

      const seconds = beats.reduce((sum, b) => sum + b.seconds, 0);
      const given = old && old.name !== titled(old.beats) ? old.name : '';
      const structure: AdStructure = {
        id: old?.id ?? ctx.newId('str'), name: name || given || titled(beats), summary: summary ?? old?.summary ?? '', seconds: [Math.max(5, Math.round(0.75 * seconds)), Math.max(10, Math.round(1.35 * seconds))], awareness: [],
        beats: beats.map(({ role, seconds: length, counted, ...own }, i): Beat => {
          const craft = ROLE_CRAFT[role];
          // The second demo should not look like the first one.
          const turn = beats.slice(0, i).filter((b) => b.role === role).length % craft.shots.length;
          return { role, name: own.name || craft.name, share: length / seconds, goal: own.goal || craft.goal, vo: own.vo || craft.vo, overlay: own.overlay || craft.overlay, shots: own.shots.length ? own.shots : [...craft.shots.slice(turn), ...craft.shots.slice(0, turn)], ...(counted ? { counted } : {}) };
        }),
        from: { assetId: source, seconds: Math.round(seconds * 10) / 10 },
      };
      ad.structures = old ? ad.structures!.map((s) => (s === old ? structure : s)) : [structure, ...(ad.structures ?? [])];
      return { structureId: structure.id, name: structure.name, seconds: structure.from!.seconds, beats: structure.beats.map((b) => ({ role: b.role, name: b.name, share: Math.round(b.share * 100) / 100 })) };
    },
  }),
];
