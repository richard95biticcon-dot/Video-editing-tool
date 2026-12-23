/** Tools that keep the library in order: files that are there twice, and what each file is for. */
import type { Asset } from '@cutroom/core';
import { z } from 'zod';
import { canDescribe, describeFiles, roughCost } from '../../editor/panels/media/tidy/ask';
import { canTidy, findDoubles, guessAll, heardIn, inWords, keepRows, tellsMore, usedNow } from '../../editor/panels/media/tidy/work';
import { ApiFailure } from '../../lib/api';
import { bytes, plural } from '../../lib/format';
import { useApp } from '../../state/app';
import { getProject } from '../../state/project';
import { material } from '../claude';
import { mayCost } from '../generate';
import { id, tool } from './tool';

const assetIds = z.array(id).min(1).max(2000).optional().describe('Leave out for the whole library.');

function these(ids: string[] | undefined): Asset[] {
  const { assets } = getProject();
  const unknown = ids?.find((a) => !assets[a]);
  if (unknown) throw new ApiFailure('not_found', `There is no media "${unknown}".`, undefined, 404);
  return (ids ? ids.map((a) => assets[a]!) : Object.values(assets)).filter(canTidy);
}

export const tidyingTools = [
  tool({
    name: 'find_doubles',
    description:
      'Finds duplicate media in the library, files that show or play the same: the same file twice, the same in another size, other takes of one shot. It compares pictures and sound, not names, and is free. Nothing is changed. To put files away make a folder with create_bin and move them there with set_asset; delete only when the person says so.',
    input: z.object({ assetIds }),
    title: () => 'Looking for doubles in the library',
    async run({ assetIds: ids }, { signal }) {
      const files = these(ids);
      const groups = await findDoubles(files, { signal });
      if (!groups.length) return `No doubles among ${plural(files.length, 'file')}.`;
      const { assets } = getProject();
      const used = usedNow();
      const line = (a: Asset, what: string) => `- ${a.id} "${a.name}"${a.width ? `, ${a.width}x${a.height}` : ''}, ${bytes(a.sizeBytes)}${used.has(a.id) ? ', used' : ''}: ${what}`;
      return material('doubles in the library', groups.map(({ members }, i) => {
        const kept = assets[members[0]!.id]!;
        return [`Group ${i + 1}`, ...members.map((m) => line(assets[m.id]!, m.is ? inWords(m.is, assets[m.id]!, kept).toLowerCase() : 'the one to keep'))].join('\n');
      }).join('\n\n'));
    },
  }),

  tool({
    name: 'sort_media',
    changes: true,
    description:
      'Says what media files are for (their role), which decides what ads, clips and the filters pick. Rules go by names, sound and simple marks of the picture, for free. With look, Claude also sees small pictures of every video and picture and writes tags and one sentence about each, so that the library can be searched by what is shown ("hands opening a box"). That costs a little for every file. Roles, tags and descriptions that are there already stay.',
    input: z.object({ assetIds, look: z.boolean().default(false).describe('Let Claude look at the pictures. Worth it for libraries with footage that has names like IMG_4312.') }),
    title: ({ look }) => (look ? 'Looking through the footage and sorting it' : 'Sorting the library'),
    async run({ assetIds: ids, look }, { signal, approve, how }) {
      const files = these(ids);
      const rows = await guessAll(files, signal);
      const seen = look ? files.filter((a) => canDescribe(a) && !a.description) : [];
      if (seen.length) {
        const usd = roughCost(seen.length, useApp.getState().settings?.claudeModel);
        const line = { name: `Claude looks at ${plural(seen.length, 'file')}`, usd, explain: 'An estimate. Small pictures of each file are sent.' };
        if (!(await mayCost(`Describe ${plural(seen.length, 'file')}`, [line], { signal, approve }))) return 'The person said no to this price. Without look it is free, and goes by names and sound only.';
        await describeFiles(seen, heardIn, (assetId, said) => (rows[assetId] = { role: said.role ?? rows[assetId]?.role ?? null, why: said.description, sure: true, said }), signal);
      }
      // What somebody said about a file is worth more than a guess.
      const now = getProject().assets;
      const alive = files.filter((a) => now[a.id]);
      for (const { id: assetId } of alive) if (now[assetId]!.role) rows[assetId]!.role = now[assetId]!.role!;
      const changed = alive.filter((a) => tellsMore(now[a.id]!, rows[a.id]));
      keepRows(changed, rows, how);
      const unsure = alive.filter((a) => !rows[a.id]!.role);
      return material('sorted media', [
        changed.length ? `Sorted ${plural(changed.length, 'file')}:` : 'Nothing new could be said about these files.',
        ...changed.map((a) => { const row = rows[a.id]!; return `- ${a.id} "${a.name}": ${row.role ?? 'no role'}${row.sure ? '' : ' (a guess)'}. ${row.why}`; }),
        ...(unsure.length ? [`Without a role: ${unsure.map((a) => `${a.id} "${a.name}"`).join(', ')}. ${look ? '' : 'Use look, or look at them yourself.'}`.trim()] : []),
      ].join('\n'));
    },
  }),
];
