/** Filling in the sheet of an ad account. What was brought and chosen lives outside of the window, so it is still there after a look at something else. */
import type { PageChoice, Project } from '@cutroom/core';
import { create } from 'zustand';
import type { PostPlace, TakesTable } from '../kit';
import { plural } from '../lib/format';
import { pastedSheet, readSheet, type Sheet } from '../lib/table';
import { AD_PLACES } from '../studios/ads/craft/post';
import { showError, toast } from '../state/app';
import { perProject } from '../state/perProject';
import { useProject } from '../state/project';
import { openExport } from '../state/view';
import { asAddress, elsewhere, type Elsewhere } from './leads';
import { newestOf } from './page';
import { keptWords, likeFirst, naming, newRows, patternOf, tooLong, type How, type NewAd, type Part, type Pattern } from './pattern';
import { useExportPage } from './queue';
import { save } from './run';

interface Filling extends Omit<How, 'link'> {
  /** Cells that are being typed. */
  text: string;
  brought: { sheet: Sheet; pattern: Pattern } | null;
  /** The row that is copied. Null for a template without an ad in it. */
  like: number | null;
  /** The key of the texts that go in. */
  place: string;
  /** Exports that are ticked. Null as long as nobody chose: the newest of every ad. */
  picks: string[] | null;
  /** Where the new ads lead. Null as long as nobody said. */
  link: string | null;
}

const useFilling = create<Filling>(() => ({ text: '', brought: null, like: null, place: '', picks: null, link: null, into: 'same', campaign: '', group: '', paused: true }));
perProject(useFilling);

export function openAccountSheet(): void {
  useExportPage.setState({ page: 'account' });
  openExport();
}

function bring(sheet: Sheet): boolean {
  try {
    const pattern = patternOf(sheet.rows);
    useFilling.setState({ brought: { sheet, pattern }, like: likeFirst(pattern, sheet.rows), place: pattern.place, text: '', link: null });
    return true;
  } catch (error) {
    toast((error as Error).message, { tone: 'error', life: 12000, detail: 'Bring the file in which your account lets you edit many ads at once. Its columns have names such as Ad name, Video name and Text.' });
    return false;
  }
}
const take: TakesTable = (text, _, file) => {
  if (!file) return bring(pastedSheet(text));
  void readSheet(file).then(bring, showError);
  return true;
};

const stem = (fileName: string): string => fileName.replace(/\.\w+$/, '');

/** The newest file of every ad, or of everything in a project that has no ads. */
function usual({ sequences }: Project, videos: readonly PageChoice[]): string[] {
  const ads = videos.filter((v) => sequences[v.sequenceId]?.variant);
  return newestOf(ads.length ? ads : videos, Object.keys(sequences)).map((v) => v.jobId);
}

export interface Row {
  choice: PageChoice;
  ad: NewAd;
  on: boolean;
  /** What the account may not take. */
  wrong: string[];
}

function rowsOf({ sequences }: Project, videos: readonly PageChoice[], picks: readonly string[], place: PostPlace | undefined): Row[] {
  const chosen = videos.filter((v) => picks.includes(v.jobId));
  return videos.map((choice) => {
    const seq = sequences[choice.sequenceId];
    // Two files of one timeline need two names, or nobody could tell their results apart.
    const single = chosen.every((c) => c === choice || c.sequenceId !== choice.sequenceId);
    const post = place && (seq?.posts?.[place.id] ?? (place.id === 'facebook' ? seq?.posts?.instagram : undefined));
    const ad = { name: seq && single ? seq.name : stem(choice.fileName), video: choice.fileName, title: place?.title ? (post?.title.trim() ?? '') : '', text: post?.text.trim() ?? '' };
    return { choice, ad, on: picks.includes(choice.jobId), wrong: tooLong(ad, place) };
  });
}

export interface AccountForm extends Omit<Filling, 'picks' | 'place'> {
  take: TakesTable;
  change: (fields: Partial<Filling>) => void;
  setPart: (part: Part, column: number | null) => void;
  place: PostPlace | undefined;
  rows: Row[];
  chosen: Row[];
  toggle: (jobId: string) => void;
  /** What the new campaign or ad set is called when nobody names it. */
  usualName: string;
  /** Where the new ads lead when nobody says. */
  usualLink: string;
  /** When that is not where they should. */
  astray: Elsewhere | null;
  /** Words of the old ad that stay in the new ones. */
  kept: ReturnType<typeof keptWords>;
  /** Columns with the name of the old ad: where the new one takes its place, and where it stays. */
  naming: ReturnType<typeof naming>;
  /** Why it cannot be saved yet. */
  stop: string | null;
  start: () => void;
}

export function useAccountForm(videos: readonly PageChoice[] | undefined): AccountForm {
  const project = useProject((p) => p);
  const state = useFilling();
  const { brought, like, into } = state;
  const place = AD_PLACES.find((p) => p.id === state.place);
  const picks = state.picks ?? usual(project, videos ?? []);
  const rows = rowsOf(project, videos ?? [], picks, place);
  const chosen = rows.filter((r) => r.on);
  const copied = brought && like !== null ? brought.sheet.rows[like]! : null;
  const change = (fields: Partial<Filling>) => useFilling.setState(fields);
  const known = { product: project.ad.product.url, website: project.brand.website };
  const led = (brought && brought.pattern.parts.link !== null && copied?.[brought.pattern.parts.link]) || '';
  const usualLink = led || asAddress(known.product || known.website);
  const start = () => {
    const { sheet, pattern } = brought!;
    const how: How = { into: copied ? into : 'same', paused: state.paused, link: state.link?.trim() || usualLink, campaign: state.campaign.trim() || project.name, group: state.group.trim() || project.name };
    const name = `${project.name}, ${place?.name ?? 'ads'}${/\.\w+$/.exec(sheet.name)?.[0] ?? '.csv'}`;
    save(sheet.write(pattern.keep, like, newRows(pattern, copied, how, chosen.map((r) => r.ad))), name);
    toast(`${plural(chosen.length, 'ad')} put into the sheet.`, { tone: 'ok', detail: `"${name}" is in your downloads.` });
  };
  return {
    ...state, take, change, place, rows, chosen, start, usualName: project.name, usualLink, astray: state.link === null ? elsewhere(led, known) : null, kept: brought ? keptWords(brought.pattern, copied) : [],
    setPart: (part, column) => brought && change({ brought: { ...brought, pattern: { ...brought.pattern, parts: { ...brought.pattern.parts, [part]: column } } } }),
    toggle: (jobId) => change({ picks: picks.includes(jobId) ? picks.filter((id) => id !== jobId) : [...picks, jobId] }),
    naming: brought ? naming(brought.pattern, copied) : { changed: [], left: [] },
    stop: !brought ? 'Bring the sheet of your ad account first.' : brought.pattern.parts.name === null ? 'Choose the column with the name of the ad.' : !chosen.length ? 'Tick at least one video.' : null,
  };
}
