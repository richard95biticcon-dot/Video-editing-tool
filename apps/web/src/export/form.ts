/** What the person has chosen in the export window, and what follows from it for every file. */
import type { Project, Sequence } from '@cutroom/core';
import { useMemo, useState } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { ruleOf, useReviews, type Finding } from '../review';
import { useApp } from '../state/app';
import { useProject } from '../state/project';
import { currentSeconds } from '../state/transport';
import { presetOf, type Preset } from './presets';
import { useKept } from './queue';
import { estimate, fileName, formatOf, hasCaptions, hasSound, kindOf, planOf, unavailable, type Estimate, type ExportSettings, type Format, type Plan } from './settings';

interface Choice {
  preset: string;
  /** What was changed from the preset. */
  changes: Partial<ExportSettings>;
  /** Null: the name of the sequence. */
  pattern: string | null;
}

/** Remembered, because most people export the same way every time. */
export const useChoice = create<Choice>()(persist((): Choice => ({ preset: 'post', changes: {}, pattern: null }), { name: 'cutroom.export', version: 1 }));

export interface OutFile {
  seq: Sequence;
  name: string;
  plan: Plan;
  expected: Estimate | null;
  /** Why it cannot be made, or null. */
  stop: string | null;
}

export interface Form {
  preset: Preset;
  settings: ExportSettings;
  format: Format;
  files: OutFile[];
  chosen: string[];
  choose: (ids: string[]) => void;
  change: (fields: Partial<ExportSettings>) => void;
  /** Why this format cannot be written here at all. */
  impossible: string | null;
}

/** Nested sequences are parts of others. They can still be chosen by opening them. */
export const wholeSequences = (project: Project): Sequence[] => {
  const nested = new Set(Object.values(project.sequences).flatMap((s) => s.tracks.flatMap((t) => t.clips.flatMap((c) => c.sequenceId ?? []))));
  return Object.values(project.sequences).filter((s) => !nested.has(s.id));
};

/** Only what really makes a file impossible. Everything else is up to the person. */
function whyNot(project: Project, seq: Sequence, { part }: Format, found: Finding[]): string | null {
  const stops = found.filter((f) => f.severity === 'blocker');
  const empty = stops.find((f) => ruleOf(f) === 'empty');
  if (empty) return 'It is empty.';
  if (part === 'captions') return hasCaptions(seq) ? null : 'It has no captions yet.';
  if (part === 'edit') return null;
  if (part === 'sound' && !hasSound(project, seq)) return 'Nothing in it makes a sound.';
  // A picture that is missing does not keep the sound from being exported.
  const matters = part === 'sound' ? stops.filter((f) => project.assets[f.id.split(':')[1] ?? '']?.hasAudio !== false) : stops;
  return matters.length ? `${matters[0]!.title}.` : null;
}

const NO_ENCODERS: string[] = [];

export function useForm(wanted: string[] | undefined): Form {
  const project = useProject((p) => p);
  const ffmpeg = useApp((s) => s.settings?.ffmpeg);
  const experience = useKept((s) => s.experience);
  const { preset: presetId, changes, pattern } = useChoice();
  // Where the playhead is and what is marked differ from one time to the next, so these start afresh.
  const [now, setNow] = useState<Pick<ExportSettings, 'range' | 'at'>>(() => ({ range: 'all', at: currentSeconds() }));
  const [chosen, choose] = useState(() => (wanted?.length ? wanted : [project.activeSequenceId]));
  const preset = presetOf(presetId);
  const settings = useMemo((): ExportSettings => ({ ...preset.settings, ...changes, ...now }), [preset, changes, now]);
  const reviews = useReviews(chosen);
  const format = formatOf(settings.format);
  const encoders = ffmpeg?.encoders ?? NO_ENCODERS;

  const files = useMemo(() => {
    const date = new Date();
    const taken = new Map<string, number>();
    const sequences = chosen.flatMap((id) => project.sequences[id] ?? []);
    return sequences.map((seq, i): OutFile => {
      const wish = fileName(pattern ?? '{sequence}', { project, seq, settings, index: i + 1, count: sequences.length, now: date });
      const times = (taken.get(wish.toLowerCase()) ?? 0) + 1;
      taken.set(wish.toLowerCase(), times);
      const name = times > 1 ? `${wish} ${times}` : wish;
      const plan = planOf(project, seq.id, name, settings, encoders);
      return { seq, name, plan, expected: estimate(plan, settings, experience[kindOf(settings)]), stop: whyNot(project, seq, format, reviews.get(seq.id)?.open ?? []) };
    });
  }, [project, chosen, settings, pattern, encoders, experience, format, reviews]);

  return {
    preset, settings, format, files, chosen, choose,
    change: ({ range, at, ...rest }) => {
      if (range !== undefined || at !== undefined) setNow((n) => ({ range: range ?? n.range, at: at ?? n.at }));
      if (Object.keys(rest).length) useChoice.setState((s) => ({ changes: { ...s.changes, ...rest } }));
    },
    impossible: unavailable(format, ffmpeg),
  };
}

export function pickPreset(preset: string): void {
  useChoice.setState({ preset, changes: {} });
}
