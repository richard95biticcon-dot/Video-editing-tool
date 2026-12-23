/** Searches of the media library that are worth keeping. */
import { z } from 'zod';
import { LABEL_COLORS, type MediaFilter } from '../types';
import { command, CommandError } from './define';
import { role } from './library';

const MOST = 100;

const filter = z.object({
  kind: z.enum(['video', 'image', 'audio', 'lut', 'font', 'document']).optional(),
  role: role.optional(),
  label: z.enum(LABEL_COLORS).optional().describe('The colour a person gave to it.'),
  use: z.enum(['used', 'unused']).optional().describe('On any timeline, or on none.'),
  ai: z.boolean().optional().describe('Made with AI.'),
  favorite: z.boolean().optional(),
  trouble: z.boolean().optional().describe('Failed, missing, or no longer allowed to be used.'),
});

const asked = (given: MediaFilter): MediaFilter => Object.fromEntries(Object.entries(given).filter(([, value]) => value)) as MediaFilter;

export const findingCommands = [
  command({
    name: 'save_search', title: 'Save search', group: 'library',
    description: 'Keeps a search of the media library under a name. It stands among the folders and always shows what fits at the moment, for example all b-roll that is on no timeline yet. With searchId it changes that search.',
    input: z.object({
      searchId: z.string().optional(), name: z.string().trim().min(1).max(120).optional(), query: z.string().trim().max(200).optional().describe('Words from names, tags and descriptions.'), filter: filter.optional(),
      binId: z.string().nullable().optional().describe('Only in this bin and the ones inside it.'),
    }),
    run(ctx, { searchId, name, query, filter: given, binId }) {
      const searches = (ctx.project.searches ??= {});
      const before = searchId ? searches[searchId] : undefined;
      if (searchId && !before) throw new CommandError(`No saved search "${searchId}".`, `There are: ${Object.values(searches).map((s) => `${s.id} (${s.name})`).join(', ') || 'none'}.`);
      if (!before && !name) throw new CommandError('A saved search needs a name.');
      if (!before && Object.keys(searches).length >= MOST) throw new CommandError(`A project keeps ${MOST} searches at most.`, 'Remove one that is no longer needed.');
      if (binId && !ctx.project.bins[binId]) throw new CommandError(`No bin "${binId}".`);
      const folder = binId === undefined ? before?.binId : binId;
      const next = { id: before?.id ?? ctx.newId('fnd'), name: name ?? before!.name, query: query ?? before?.query ?? '', filter: given ? asked(given) : (before?.filter ?? {}), ...(folder ? { binId: folder } : {}) };
      if (!next.query && !Object.keys(next.filter).length) throw new CommandError('This search asks for nothing, so it would list everything.', 'Give words or a filter.');
      searches[next.id] = next;
      return { searchId: next.id };
    },
  }),

  command({
    name: 'remove_search', title: 'Remove search', group: 'library',
    description: 'Removes a saved search. The files it listed stay.',
    input: z.object({ searchId: z.string() }),
    run(ctx, { searchId }) {
      if (!ctx.project.searches?.[searchId]) throw new CommandError(`No saved search "${searchId}".`);
      delete ctx.project.searches[searchId];
      return { ok: true };
    },
  }),
];
