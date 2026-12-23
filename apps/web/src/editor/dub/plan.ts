/** What is going to be made, out of what somebody has translated and chosen for a timeline so far. The window and the copilot go by the same. */
import type { ModelInfo, Project, Sequence, Voice } from '@cutroom/core';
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

/** Null as long as nobody knows into which language. */
export function dubOf(seq: Sequence, rows: readonly LineRow[], draft: Draft, voices: Record<string, VoiceChoice>): Dub | null {
  const { language, old, mouths } = draft;
  if (!language) return null;
  const translation = ({ key }: LineRow): string => draft.texts[language]?.[key] ?? '';
  return {
    sequenceId: seq.id, language, old, voices, captions: wantsCaptions(seq, draft), mouths: old === 'stays' ? null : mouths,
    lines: rows.flatMap((row) => (row.line ? { ...row.line, translation: translation(row) } : [])),
    written: rows.flatMap((row) => (row.written ? { ...row.written, translation: translation(row) } : [])),
  };
}
