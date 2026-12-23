/** Translating a video and having it spoken. It takes a while, so it goes on when the window is closed, and what was translated is kept. */
import { findClip, languageName, sequenceDuration } from '@cutroom/core';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { ensureTranscripts, spokenAssets } from '../../ai/actions';
import { correctLines, howTheyFit, isHurried, layDub, matchMouths, priceOfMouths, speakLines, type Correction, type Dub } from '../../ai/dub';
import { pickModel } from '../../ai/generate';
import type { VoiceChoice } from '../../ai/repair';
import { shorten, translate, type Wording } from '../../ai/translate';
import { money, plural } from '../../lib/format';
import { showError, toast } from '../../state/app';
import { onOtherPlace, perProject } from '../../state/perProject';
import { getProject, getSequence, undo, useProjectStore } from '../../state/project';
import { keepDrafts } from './keep';
import { byId, byKey, saidIn, type LineRow } from './rows';

/** What somebody has translated and chosen for a timeline so far. */
export interface Draft {
  language: string | null;
  /** What Claude should keep in mind. */
  wish: string;
  /** By language, then by the key of a row. An empty text is meant: nobody says that line. */
  texts: Record<string, Record<string, string>>;
  modelId: string | null;
  /** Voices that were chosen by hand, by who speaks. */
  voices: Record<string, VoiceChoice>;
  old: Dub['old'];
  /** Null: as the original has it. */
  captions: boolean | null;
  mouths: string | null;
  /** Whether the older translation stays and the new one goes beside it. Null: when something would be lost with it. */
  beside: boolean | null;
}
const FRESH: Draft = { language: null, wish: '', texts: {}, modelId: null, voices: {}, old: 'gone', captions: null, mouths: null, beside: null };

interface Work {
  kind: 'words' | 'translation' | 'shorter' | 'voices';
  sequenceId: string;
  done: number;
  of: number;
  stop: AbortController;
}

interface State {
  open: boolean;
  /** The clip whose line is meant, on a timeline that is translated. */
  clipId: string | null;
  /** By timeline. */
  drafts: Record<string, Draft>;
  /** The language that was chosen last. */
  language: string | null;
  work: Work | null;
  /** Why lines could not be spoken, by the ids they have in `Dub`, or by their clips. */
  failed: Record<string, string>;
}

/** Timelines whose translation is kept. */
const KEPT = 24;

export const useDub = create<State>()(persist((): State => ({ open: false, clipId: null, drafts: {}, language: null, work: null, failed: {} }), {
  name: 'cutroom.dub', version: 1, partialize: ({ drafts, language }) => ({ drafts, language }), storage: keepDrafts<Pick<State, 'drafts' | 'language'>>(),
}));
perProject(useDub, 'open', 'clipId', 'failed');

export const draftOf = ({ drafts, language }: Pick<State, 'drafts' | 'language'>, sequenceId: string): Draft => drafts[sequenceId] ?? { ...FRESH, language };

export function change(sequenceId: string, patch: Partial<Draft>): void {
  useDub.setState((s) => {
    const { [sequenceId]: _before, ...others } = s.drafts;
    const drafts = Object.fromEntries([...Object.entries(others).slice(1 - KEPT), [sequenceId, { ...draftOf(s, sequenceId), ...patch }]]);
    return { drafts, ...(patch.language ? { language: patch.language } : {}) };
  });
}

export function setTexts(sequenceId: string, language: string, found: Record<string, string>): void {
  const { texts } = draftOf(useDub.getState(), sequenceId);
  change(sequenceId, { texts: { ...texts, [language]: { ...texts[language], ...found } } });
}

/** Words that were corrected on a translated timeline count from now on: when its original is translated once more, and for other versions of it. */
export function keepWords(sequenceId: string, clipIds: ReadonlySet<string>): void {
  const { sequences } = getProject();
  const { language, madeFrom = '', tracks } = sequences[sequenceId]!;
  const said = new Map(tracks.flatMap((t) => t.clips.flatMap(({ id, line }) => (line && clipIds.has(id) ? [[line.original, line.text] as const] : []))));
  const known = Object.keys(draftOf(useDub.getState(), madeFrom).texts[language ?? ''] ?? {}).filter((key) => said.has(saidIn(key) ?? ''));
  if (known.length) setTexts(madeFrom, language!, Object.fromEntries(known.map((key) => [key, said.get(saidIn(key)!)!])));
}

/** Whether the open timeline is a translation, whose lines can be said again. */
export const isDubbed = (seq = getSequence()): boolean => Boolean(seq.language) && seq.tracks.some((t) => t.clips.some((c) => c.line));

export const dubLabel = (seq = getSequence()): string => (isDubbed(seq) ? `Lines in ${languageName(seq.language!) || seq.language}` : 'Another language');

/** Opens the window. `clipId` is a line of a translated timeline that should be shown first. `captionsOnly` leaves the voices as they are. */
export function openDub({ clipId = null, captionsOnly }: { clipId?: string | null; captionsOnly?: boolean } = {}): void {
  const seq = getSequence();
  if (!sequenceDuration(seq)) return void toast('There is nothing to translate yet.', { detail: 'Put a video on the timeline first.' });
  if (captionsOnly && !isDubbed(seq)) change(seq.id, { old: 'stays' });
  useDub.setState({ open: true, clipId, failed: {} });
}
export const closeDub = (): void => void useDub.setState({ open: false });

/** One thing after the other. What goes wrong is told, unless somebody stopped it. */
async function begin(kind: Work['kind'], job: (signal: AbortSignal) => Promise<void>): Promise<void> {
  if (useDub.getState().work) return;
  const stop = new AbortController();
  useDub.setState({ work: { kind, sequenceId: getSequence().id, done: 0, of: 0, stop }, failed: {} });
  try {
    await job(stop.signal);
  } catch (error) {
    if (!stop.signal.aborted) showError(error);
  }
  if (useDub.getState().work?.stop === stop) useDub.setState({ work: null });
}
export function stopWork(): void {
  useDub.getState().work?.stop.abort();
  useDub.setState({ work: null });
}
onOtherPlace(stopWork);
const progress = (done: number, of: number): void => void useDub.setState(({ work }) => ({ work: work && { ...work, done, of } }));

export const readWords = (): Promise<void> => begin('words', async (signal) => void (await ensureTranscripts(spokenAssets(), { signal })));

/** Claude translates the rows that have no translation yet, or all of them once more when nothing is given that they have. */
export const translateRows = (rows: readonly LineRow[], language: string, known: Record<string, string> | null): Promise<void> => begin('translation', async (signal) => {
  const { id } = getSequence();
  const { texts, wish } = draftOf(useDub.getState(), id);
  const have = byId(rows, known ?? {});
  const onLines = (found: Map<string, string>) => {
    if (signal.aborted) return;
    setTexts(id, language, byKey(rows, found));
    progress(have.size + found.size, rows.length);
  };
  progress(have.size, rows.length);
  await translate(rows, language, { wish: wish.trim(), signal, have, onLines });
  const before = texts[language];
  if (!known && before) toast('All of it is translated again.', { tone: 'ai', life: 9000, detail: 'What you had changed by hand was replaced.', action: { label: 'Bring it back', run: () => setTexts(id, language, before) } });
});

/** Shorter words for rows that would have to be hurried. `now` is what they say. */
export const shortenRows = (rows: readonly LineRow[], now: (row: LineRow) => string, language: string): Promise<void> => begin('shorter', async (signal) => {
  const { id } = getSequence();
  const { wish } = draftOf(useDub.getState(), id);
  const texts = new Map(rows.map((row) => [row.id, now(row)]));
  const found = await shorten(rows as readonly Wording[], texts, language, { wish: wish.trim(), signal });
  setTexts(id, language, byKey(rows, found));
  const same = rows.filter((row) => found.get(row.id) === texts.get(row.id)).length;
  if (same) toast(same === rows.length ? 'Nothing shorter was found.' : `Nothing shorter was found for ${plural(same, 'line')}.`, { detail: 'Leave something out by hand, or let the voice hurry a little.' });
});

const undoing = { label: 'Undo', run: undo };

async function lay(dub: Dub, agreed: number | undefined): Promise<void> {
  const { name, lines, notes } = await layDub(dub);
  closeDub();
  if (useDub.getState().drafts[dub.sequenceId]) change(dub.sequenceId, { beside: null });
  toast(`"${name}" is open.`, { tone: 'ai', life: 9000, detail: [howTheyFit(lines), ...notes].filter(Boolean).join(' '), action: lines.some(isHurried) ? { label: 'Show the lines', run: () => openDub() } : undoing });
  if (dub.mouths) await match(lines, dub.mouths, agreed);
}

/** Orders the footage in which the mouths say the lines, and tells when all of it is there. */
async function match(lines: Parameters<typeof matchMouths>[0], modelId: string, approvedUsd?: number): Promise<void> {
  const mouths = await matchMouths(lines, modelId, { quiet: 'also failures', ...(approvedUsd === undefined ? {} : { approvedUsd }) });
  void mouths?.done.then(({ ready, failed }) => {
    if (failed.length) toast(`${plural(failed.length, 'mouth')} of ${failed.length + ready} could not be matched.`, { tone: 'error', detail: `${failed[0]} The original is still there. Choose "Try again" on the clip.` });
    else if (ready) toast(ready === 1 ? 'The mouth says the new line now.' : 'The mouths say the new lines now.', { tone: 'ai', detail: 'The original footage is underneath.' });
  });
}

/**
 * Has the lines spoken and makes the timeline out of them. Whoever has closed the window or opened another timeline meanwhile is asked first, because a
 * timeline that changes on its own is a surprise. `agreed` are the prices the person saw.
 */
export const makeDub = (dub: Dub, agreed: { voices?: number | undefined; mouths?: number | undefined }): Promise<void> => begin('voices', async (signal) => {
  const { id: projectId } = getProject();
  const failed = await speakLines(dub, { signal, onSpoken: progress, ...(agreed.voices === undefined ? {} : { approvedUsd: agreed.voices }) });
  if (!failed || useProjectStore.getState().project?.id !== projectId) return;
  useDub.setState({ failed: Object.fromEntries(failed) });
  const { open } = useDub.getState();
  if (failed.size) {
    if (!open) toast(`${plural(failed.size, 'line')} could not be spoken.`, { tone: 'error', life: null, detail: `${[...failed.values()][0]} The others are kept.`, action: { label: 'Look at them', run: () => useDub.setState({ open: true }) } });
    return;
  }
  if (open && getSequence().id === dub.sequenceId) await lay(dub, agreed.mouths);
  else toast(`The ${languageName(dub.language) || 'new'} voices are ready.`, { tone: 'ai', life: null, detail: 'Shall they go onto a timeline of their own now?', action: { label: 'Make it', run: () => void layNow(dub, agreed.mouths) } });
});

/** Makes the timeline out of what is spoken so far. Lines without a voice are only missing in it. */
export const layNow = (dub: Dub, agreed: number | undefined): Promise<void> => begin('voices', () => lay(dub, agreed));

/** The offer to match mouths once more, with its price. Null when nothing can do it any more. */
async function matchingAgain(lines: Parameters<typeof matchMouths>[0], modelId: string | null): Promise<{ label: string; run: () => void } | null> {
  try {
    const model = modelId ?? pickModel('lipsync').id;
    const usd = await priceOfMouths(lines, model);
    return { label: `Match the ${lines.length === 1 ? 'mouth' : 'mouths'} again${usd === null ? '' : `, ${money(usd)}`}`, run: () => void match(lines, model, usd ?? undefined).catch(showError) };
  } catch {
    return null;
  }
}

/** Has lines of the open, translated timeline said again. */
export const sayAgain = (corrections: readonly Correction[], language: string, approvedUsd: number | undefined): Promise<void> => begin('voices', async (signal) => {
  const seq = getSequence();
  const done = await correctLines(corrections, { signal, onSpoken: progress, ...(approvedUsd === undefined ? {} : { approvedUsd }) });
  if (!done) return;
  useDub.setState({ failed: Object.fromEntries(done.failed) });
  // What a line says now is its own text again.
  const { texts } = draftOf(useDub.getState(), seq.id);
  const said = new Set(done.lines.map((l) => l.clipId));
  change(seq.id, { texts: { ...texts, [language]: Object.fromEntries(Object.entries(texts[language] ?? {}).filter(([id]) => !said.has(id) && findClip(seq, id))) } });
  if (!said.size) return;
  keepWords(seq.id, said);
  const lips = done.lines.filter((l) => l.pictureIds.length);
  const again = lips.length > 0 && (await matchingAgain(lips, draftOf(useDub.getState(), seq.madeFrom ?? '').mouths));
  toast(said.size === 1 ? 'The line is said anew.' : `${said.size} lines are said anew.`, {
    tone: 'ai', life: again ? 14000 : 7000, action: again || undoing,
    detail: [
      howTheyFit(done.lines),
      lips.length > 0 && `The ${lips.length === 1 ? 'mouth' : 'mouths'} had been matched to the old words, so the original is seen there again.`,
    ].filter(Boolean).join(' '),
  });
});
