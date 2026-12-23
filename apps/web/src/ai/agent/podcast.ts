/** What the copilot is told about a podcast: enough to choose an episode, with the address to ask for next. */
import type { Feed } from '@cutroom/core';
import { matches } from '../../editor/panels/match';
import { aboutEpisode } from '../../editor/panels/media/links';
import { plural } from '../../lib/format';
import { material } from '../claude';
import { ledTo } from './addresses';

const MOST = 25;

export function episodeList({ title, episodes }: Feed, find = '', now = Date.now()): string {
  const found = episodes.filter((e) => matches(find, e.title));
  ledTo(found.map((e) => e.url));
  const lines = found.slice(0, MOST).map((e) => `- ${[e.title, aboutEpisode(e, now)].filter(Boolean).join(' · ')}: ${e.url}`);
  return [
    `This is a podcast with ${plural(episodes.length, 'episode')}. Nothing was downloaded. Call import_from_web with the address of the episode that is wanted, and ask the person when that is not clear.`,
    find && `${found.length || 'None'} with "${find}" in the title.`,
    lines.length > 0 && material(title, lines.join('\n')),
    found.length > MOST && `And ${found.length - MOST} more. Give words from the title as "find" to see others.`,
  ].filter(Boolean).join('\n');
}
