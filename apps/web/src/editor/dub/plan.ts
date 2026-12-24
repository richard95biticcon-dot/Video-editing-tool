/** What is going to be made, out of what somebody has translated and chosen for a timeline so far. The window and the copilot go by the same. */
import { hasResults, holdsWork, spokenLines, translationOf, type ModelInfo, type Project, type Sequence, type Voice } from '@cutroom/core';
import { castVoices, modelsToSpeak, speakersOf, type Dub } from '../../ai/dub';
import type { VoiceChoice } from '../../ai/repair';
import type { LineRow } from './rows';
import type { Draft } from './work';

export const speakersIn = (rows: readonly LineRow[]): string[] => speakersOf(rows.flatMap((row) => row.line ?? []));

/** The model that speaks: the one that was chosen, else the best one for the language. Null when none can be used. */
export const modelFor = (models: readonly ModelInfo[], { modelId, language }: Pick<Draft, 'modelId' | 'language'>, favourite?: string): ModelInfo | null =>
  models.find((m) => m.available && m.id === modelId) ?? modelsToSpeak(models, language ?? '', favourite).find((m) => m.available) ?? null;

/** Whoever was chosen by hand, and somebody who fits for the others, all in the language that is chosen now. */
export function voicesFor(project: Project, rows: readonly LineRow[], draft: Pick<Draft, 'language' | 'voices'>, model: ModelInfo | null, voices: readonly Voice[]): Record<string, VoiceChoice> {
  if (!model) return {};
  return Object.fromEntries(Object.entries(castVoices(project, speakersIn(rows), model, voices, draft.language ?? '')).map(([speaker, own]) => {
    const chosen = draft.voices[speaker];
    return [speaker, chosen?.modelId === model.id ? { ...own, params: { ...own.params, voiceId: chosen.params.voiceId! } } : own];
  }));
}

/** Whether there will be captions. Until somebody says so: when the original has some, and when they are all that changes. */
export const wantsCaptions = (seq: Sequence, { captions, old }: Pick<Draft, 'captions' | 'old'>): boolean =>
  old === 'stays' || (captions ?? seq.tracks.some((t) => t.role === 'captions' && t.clips.length > 0));

/** What there is already of a timeline in a language, and what speaks against putting a new translation in its place. */
export interface Older {
  seq: Sequence;
  /** Why it has to stay. */
  stays: string | null;
  /** What would be lost with it. */
  lost: string | null;
}
export function olderThan(project: Project, { id }: Sequence, language: string | null): Older | null {
  const seq = language ? translationOf(project, id, language) : undefined;
  if (!seq) return null;
  const shut = seq.tracks.find((t) => t.locked && t.clips.length);
  const work = holdsWork(seq, 'all');
  return {
    seq, stays: hasResults(project, seq.id) ? 'There are results for it, so it stays the film that people saw.' : shut ? `Its track "${shut.name}" is locked.` : null,
    lost: work === false ? null : work ? 'There is work of your own in it. What you have moved, resized or hidden stays, other changes are lost when it is replaced.' : 'It is from before the app noted when somebody works on a video. If you have changed something in it, that is lost when it is replaced.',
  };
}
/** Whether a new translation goes beside the older one. Until somebody says so: only when something would be lost. */
export const goesBeside = ({ stays, lost }: Older, { beside }: Partial<Pick<Draft, 'beside'>>): boolean => stays !== null || (beside ?? lost !== null);

/** What the rows say in the other language so far, by their keys: what was written for them, else what the older translation says for the same words. */
export function textsFor(older: Older | null, rows: readonly LineRow[], { texts }: Pick<Draft, 'texts'>, language: string): Record<string, string> {
  const said = new Map(older ? spokenLines(older.seq).map(({ line }) => [line.original, line.text]) : []);
  return { ...Object.fromEntries(rows.flatMap(({ key, line }) => (line && said.has(line.text) ? [[key, said.get(line.text)!]] : []))), ...texts[language] };
}

/** Null as long as nobody knows into which language. */
export function dubOf(project: Project, seq: Sequence, rows: readonly LineRow[], draft: Draft, voices: Record<string, VoiceChoice>): Dub | null {
  const { language, old, mouths } = draft;
  if (!language) return null;
  const older = olderThan(project, seq, language);
  const texts = textsFor(older, rows, draft, language);
  const translation = ({ key }: LineRow): string => texts[key] ?? '';
  return {
    sequenceId: seq.id, language, old, voices, captions: wantsCaptions(seq, draft), mouths: old === 'stays' ? null : mouths,
    lines: rows.flatMap((row) => (row.line ? { ...row.line, translation: translation(row) } : [])),
    written: rows.flatMap((row) => (row.written ? { ...row.written, translation: translation(row) } : [])),
    ...(older && !goesBeside(older, draft) ? { insteadOf: older.seq.id } : {}),
  };
}
