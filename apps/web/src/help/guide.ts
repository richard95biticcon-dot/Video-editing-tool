/** The guide in docs/GUIDE.md, chapter by chapter, for the window in the app. */
import text from '../../../../docs/GUIDE.md?raw';
import { mac } from '../lib/platform';
import type { Mode } from '../lib/router';

export interface Chapter {
  title: string;
  text: string;
}

/** The guide names the keys of both kinds of computers. Here one of them is known. */
export const keysHere = (guide: string, apple: boolean): string => guide.replace(/Ctrl\+([\w+]+) \(Cmd\+\1(?: on a Mac)?\)/g, (_, key: string) => `${apple ? 'Cmd' : 'Ctrl'}+${key}`);

/** What stands before the first chapter belongs to it. */
export function chaptersIn(guide: string): Chapter[] {
  const [before = '', ...parts] = guide.split(/^## /m);
  return parts.map((part, i) => {
    const [title = '', ...lines] = part.split('\n');
    const all = `${i ? '' : before.replace(/^# .*\n/, '')}${lines.join('\n')}`;
    // The lines are as long as the file is wide. On the screen a paragraph fills the page.
    return { title: title.trim(), text: all.trim().replace(/\n{3,}/g, '\n\n').replace(/([^\n|])\n(?!\d+[.)]\s)(?=[^\n|\s#-])/g, '$1 ') };
  });
}

export const GUIDE: readonly Chapter[] = chaptersIn(keysHere(text, mac));

/** The chapter for the part of the app somebody is in. */
export function chapterFor(mode: Mode | undefined, guide: readonly Chapter[] = GUIDE): string {
  const begins = { ads: 'Ads', clips: 'Clips', edit: 'Editing' }[mode ?? 'edit'];
  return ((mode && guide.find((c) => c.title.startsWith(begins))) || guide[0]!).title;
}
