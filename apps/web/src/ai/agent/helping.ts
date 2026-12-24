/** Tells the copilot how a person does something with their own hands, from what really stands on the screen. */
import { z } from 'zod';
import { GUIDE } from '../../help/guide';
import { shownKey } from '../../keys/store';
import { currentRoute } from '../../lib/router';
import { printCombo } from '../../lib/shortcuts';
import { nearest, ranked } from '../../search/rank';
import { useShelfStore } from '../../shelf/store';
import { short, tool } from './tool';

const MOST = 8;
const keyOf = (id: string | undefined): string => {
  const key = id && shownKey(id);
  return key ? ` Key: ${printCombo(key)}.` : '';
};
const LINES = GUIDE.flatMap(({ title, text }) => text.split('\n').filter((line) => /\p{L}/u.test(line)).map((line, i) => ({ id: `${title} ${i}`, group: title, label: line.replace(/^\|\s*|\s*\|$/g, '').replace(/\s*\|\s*/g, ': ') })));

export const helpingTools = [
  tool({
    name: 'where_is',
    description: 'Finds where the person does something themselves in this app: what it is called on the screen, its key, whether it can be done right now, and what the guide says. Call it whenever they ask how or where something is done. Never tell them the name of a button or a menu from memory.',
    input: z.object({ what: z.string().trim().min(1).max(120).describe('What they want to do, in two to four English words: "blur a face", "change the shape".') }),
    title: ({ what }) => `Looking up "${short(what, 40)}"`,
    async run({ what }) {
      // The search knows every panel. Loaded with the copilot, each would have to be there before the other.
      const { everything } = await import('../../search/everything');
      const route = currentRoute();
      const all = everything(route.page === 'project' ? route.mode : 'edit', useShelfStore.getState().items ?? []);
      const fits = ranked(what, all).slice(0, MOST);
      const found = fits.length ? fits : nearest(what, all);
      const told = ranked(what, LINES).slice(0, 3);
      const search = keyOf('app.search').replace(' Key: ', '').replace(/\.$/, '');
      if (!found.length && !told.length) return `Nothing in the app is called that. Try another word for it, or tell the person that you did not find it and that the search${search && ` (${search})`} lists everything the app can do.`;
      return [
        ...(found.length ? [`The person presses ${search || 'the magnifying glass at the top'} and types one of these names. Pressing Enter there does it, or shows the place${fits.length ? '' : ' (nothing fits all of it, these come closest)'}:`, ...found.map(({ label, group, detail, shortcut, blocked }) => `- "${label}" (${group}).${keyOf(shortcut)}${detail ? ` ${short(detail, 140)}` : ''}${blocked ? ` Not right now: ${blocked}` : ''}`)] : []),
        ...(told.length ? ['The guide says:', ...told.map(({ group, label }) => `- ${group}: ${label}`)] : []),
      ].join('\n');
    },
  }),
];
