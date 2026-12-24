/** The two lists of the paper cut: what was said on the recordings, and what is used of it. */
import { ASPECTS, linesIn, NO_ROOM, paperShape, wordFinder, type Asset, type CommandInput, type CommandOutput, type PaperLine, type Project, type Sequence, type Take, type Transcripts } from '@cutroom/core';
import { clock, plural } from '../../lib/format';

/** A line the way `set_paper_cut` takes it: by its id when it is on the list, else by its words. */
export type Entry = CommandInput<'set_paper_cut'>['lines'][number];

export interface Script {
  asset: Asset;
  /** False until it has a transcript. A silent recording has one without words. */
  read: boolean;
  lines: Take[];
  words: Take['words'];
}

const NOT_SPEECH: ReadonlySet<string> = new Set(['broll', 'product', 'cutout', 'logo', 'music', 'sfx']);
export const mayTalk = (asset: Asset): boolean => (asset.kind === 'video' || asset.kind === 'audio') && asset.hasAudio && (Boolean(asset.hasTranscript) || !NOT_SPEECH.has(asset.role ?? ''));
export const hasPicture = (asset: Asset): boolean => asset.kind === 'image' || (asset.kind === 'video' && asset.duration > 0);

/**
 * These recordings and the others in their folders that have been read. The takes of one shoot belong together, also those of which nothing is on the
 * timeline that is open.
 */
export function withTheirFolders(assets: Project['assets'], ids: readonly string[]): string[] {
  const folders = new Set(ids.flatMap((id) => (assets[id] ? [assets[id].binId] : [])));
  return [...new Set([...ids, ...Object.values(assets).filter((a) => folders.has(a.binId) && a.hasTranscript && mayTalk(a)).map((a) => a.id)])];
}

/** Whether an edit was about the list or a word in it. Undo must not reach past it, to things that the window with the list covers. */
export const isAboutList = (patches: readonly { path: readonly (string | number)[] }[] | undefined): boolean => Boolean(patches?.length) && patches!.every(({ path }) => {
  const [part] = path;
  // A corrected word is corrected on the captions as well.
  return part === 'paper' || part === 'updatedAt' || part === 'fixes' || (part === 'sequences' && (path.includes('caption') || (path.at(-1) === 'name' && patches!.some((p) => p.path[0] === 'fixes'))));
});

export function scriptOf(project: Project, assetId: string, transcripts: Transcripts): Script | null {
  const asset = project.assets[assetId];
  if (!asset) return null;
  const lines = linesIn(project, assetId, transcripts[assetId]?.words ?? []);
  return { asset, read: Boolean(transcripts[assetId]), lines, words: lines.flatMap((l) => l.words) };
}

/** Whether two stretches have more in common than the point where they meet. */
const overlap = (a: { start: number; end: number }, b: { start: number; end: number }): boolean => a.start < b.end - 0.01 && a.end > b.start + 0.01;

export interface Fate {
  /** What the list has of it: the line itself, parts of it, or a longer stretch around it. */
  used: PaperLine[];
  /** On the list, but left out. */
  out?: PaperLine;
}

/** What became of each line of a recording. */
export function fatesOf({ asset, lines }: Pick<Script, 'asset' | 'lines'>, paper: readonly PaperLine[]): Fate[] {
  const here = paper.filter((l) => l.assetId === asset.id);
  return lines.map((line) => {
    const mine = here.filter((l) => overlap(l, line));
    const out = mine.find((l) => !isUsed(l));
    return { used: mine.filter(isUsed), ...(out ? { out } : {}) };
  });
}

/** Which words lie in one of the stretches, as a "1" or a "0" for each. */
export const marksOf = (words: readonly { start: number; end: number }[], stretches: readonly { start: number; end: number }[]): string => words.map((w) => { const middle = (w.start + w.end) / 2; return stretches.some((s) => middle >= s.start && middle < s.end) ? '1' : '0'; }).join('');

export interface Run {
  text: string;
  on: boolean;
}

/** Words with the same mark in one piece. */
export function runsOf(words: readonly { text: string }[], marks: string): Run[] {
  const out: Run[] = [];
  words.forEach(({ text }, i) => {
    const on = marks[i] !== '0';
    const last = out[out.length - 1];
    if (last?.on === on) last.text += ` ${text.trim()}`;
    else out.push({ text: text.trim(), on });
  });
  return out;
}

export const newEntry = (line: Take, part?: { from: number; to: number } | null): Entry => ({ assetId: line.assetId, from: part?.from ?? line.words[0]!.index, to: part?.to ?? line.words.at(-1)!.index });

export const asTheyAre = (paper: readonly PaperLine[]): Entry[] => paper.map(({ id }) => ({ id }));

/** Behind a line, or at the end. */
export function withNew(paper: readonly PaperLine[], entries: readonly Entry[], after: string | null): Entry[] {
  const at = paper.findIndex((l) => l.id === after);
  return asTheyAre(paper).toSpliced(at < 0 ? paper.length : at + 1, 0, ...entries);
}

/** Why a line is not used. That there was no room for it says nothing against it, so it stands there like any other that is free. */
export const whyNot = ({ used, out }: Fate): string | undefined => (used.length || out?.out === NO_ROOM ? undefined : out?.out);

/** Uses all of a recording but for what was left out for a reason. What there was only no room for goes back to its place, the rest to the end. */
export function withRest(paper: readonly PaperLine[], script: Pick<Script, 'asset' | 'lines'>): Entry[] {
  const fates = fatesOf(script, paper);
  const back = paper.map(({ id, assetId, out }): Entry => (assetId === script.asset.id && out === NO_ROOM ? { id, out: null } : { id }));
  return [...back, ...script.lines.filter((_, i) => !fates[i]!.used.length && !fates[i]!.out).map((line) => newEntry(line))];
}

/** Puts marked words to use. Those of a line that is used already become what is used of it, others are new on the list. */
export function withWords(paper: readonly PaperLine[], marked: readonly { entry: Entry; start: number; end: number }[], after: string | null): Entry[] {
  const fresh: Entry[] = [];
  const changed = new Map<string, Entry>();
  for (const { entry, ...stretch } of marked) {
    const same = paper.filter((l) => l.assetId === entry.assetId && overlap(l, stretch));
    const known = same.find(isUsed) ?? same[0];
    if (known) changed.set(known.id, { id: known.id, from: entry.from, to: entry.to, out: null });
    else fresh.push(entry);
  }
  return withNew(paper, fresh, after).map((e) => (e.id && changed.get(e.id)) || e);
}

export const withChange = (paper: readonly PaperLine[], id: string, change: Pick<Entry, 'out' | 'over'>): Entry[] => paper.map((l) => (l.id === id ? { id, ...change } : { id: l.id }));

/** Puts a line in front of another one, or at the end when there is no other. */
export function withMoved(paper: readonly PaperLine[], id: string, before: string | null): Entry[] {
  if (id === before) return asTheyAre(paper);
  const rest = paper.filter((l) => l.id !== id);
  const at = rest.findIndex((l) => l.id === before);
  return asTheyAre(rest).toSpliced(at < 0 ? rest.length : at, 0, { id });
}

export function isUsed(line: PaperLine): boolean {
  return line.out === undefined;
}

/** The words that a marked piece of a line touches. Both ends are places in its text, which has one space between words. */
export function wordsTouched(line: Take, from: number, to: number): { from: number; to: number } | null {
  let at = 0;
  const touched = line.words.filter(({ text }) => {
    const start = at;
    at += text.trim().length + 1;
    return start < to && at - 1 > from;
  });
  return touched.length ? { from: touched[0]!.index, to: touched.at(-1)!.index } : null;
}

export const textOfLine = (line: Pick<Take, 'words'>): string => line.words.map((w) => w.text.trim()).join(' ');

/** What the timeline will look like when nobody chooses a shape. As long as no line is chosen, all recordings on the left count. */
export function usualShape(project: Pick<Project, 'assets' | 'kind'>, paper: readonly PaperLine[], scripts: readonly Script[], open: Sequence): string {
  const used = paper.filter(isUsed);
  const { width, height, recorded } = paperShape(project, used.length ? used : scripts.map(({ asset }) => ({ id: asset.id, assetId: asset.id, start: 0, end: asset.duration })), open);
  const named = Object.entries(ASPECTS).find(([, a]) => a.width * height === a.height * width)?.[0];
  return `${recorded ? 'As recorded' : 'As the open timeline'}, ${named ?? `${width} × ${height}`}`;
}

/** What the rules did, in words. */
export function whatCame({ lines, leftOut, noRoom, seconds }: Pick<CommandOutput<'first_cut'>, 'lines' | 'leftOut' | 'noRoom' | 'seconds'>): string {
  if (noRoom) return 'Whole stretches that say the most, going by their wording, in the order they were recorded. Click a line on the left to take it in as well.';
  const told = noRoom === undefined ? `${plural(lines, 'line')} in the order they were recorded.` : `There is room for all of it: ${plural(lines, 'line')}, ${clock(seconds)}.`;
  return `${told} ${leftOut ? `${plural(leftOut, 'line')} left out, with the reason. Take back what you need.` : 'Nothing was said twice.'}`;
}

/** Lines that were left out go behind the used line that comes before them in the same recording, so that they can be judged and taken back there. */
export function weave<T extends { assetId: string; start: number }>(used: readonly T[], left: readonly T[]): T[] {
  const out = [...used];
  for (const line of [...left].sort((a, b) => a.start - b.start)) {
    const before = out.filter((l) => l.assetId === line.assetId && l.start < line.start).sort((a, b) => b.start - a.start)[0];
    out.splice(before ? out.indexOf(before) + 1 : 0, 0, line);
  }
  return out;
}

export interface Row {
  line: PaperLine;
  /** Place among the used ones, from 1. 0 when it was left out. */
  number: number;
  /** The words, and which of them are heard. Empty when the transcript has none there any more. */
  runs: Run[];
  /** The numbers of its first and last word in the transcript. */
  said?: { from: number; to: number };
  /** Only where somebody else goes on. */
  speaker?: string;
  /** What is heard of it. */
  seconds: number;
}

/** The list the way it is shown. */
export function rowsOf(paper: readonly PaperLine[], scripts: readonly Script[], heard: readonly { id: string; start: number; end: number }[]): Row[] {
  const find = new Map(scripts.map((s) => [s.asset.id, wordFinder(s.words)]));
  const stretchesOf = new Map<string, { start: number; end: number }[]>(paper.map((l) => [l.id, []]));
  for (const stretch of heard) stretchesOf.get(stretch.id)?.push(stretch);
  let number = 0;
  let speaking: string | undefined;
  return paper.map((line) => {
    const mine = find.get(line.assetId)?.(line) ?? [];
    if (!isUsed(line)) return { line, number: 0, runs: runsOf(mine, ''), seconds: line.end - line.start };
    const stretches = stretchesOf.get(line.id)!;
    const { speaker } = mine[0] ?? {};
    const changes = speaker !== undefined && speaker !== speaking;
    speaking = speaker;
    const said = mine.length ? { said: { from: mine[0]!.index, to: mine.at(-1)!.index } } : {};
    return { line, number: ++number, runs: runsOf(mine, marksOf(mine, stretches)), ...said, ...(changes ? { speaker } : {}), seconds: stretches.reduce((sum, h) => sum + h.end - h.start, 0) };
  });
}

/** Rows that say the same as before stay the same objects, so that a long list only draws what changed. */
export function keepRows(before: readonly Row[], rows: readonly Row[]): Row[] {
  const known = new Map(before.map((row) => [row.line.id, row]));
  return rows.map((row) => {
    const old = known.get(row.line.id);
    return old && JSON.stringify(old) === JSON.stringify(row) ? old : row;
  });
}
