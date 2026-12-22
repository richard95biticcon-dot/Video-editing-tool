/** What the person has chosen in the export window, and what follows from it for every file. */
import { aspectOf, clipEnd, type Project, type Sequence } from '@cutroom/core';
import { useMemo, useState } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { plural } from '../lib/format';
import { ruleOf, useReviews, type Finding } from '../review';
import { useApp } from '../state/app';
import { run, runTogether, useProject } from '../state/project';
import { currentSeconds } from '../state/transport';
import { presetOf, type Preset } from './presets';
import { useKept } from './queue';
import { estimate, fileName, formatOf, hasCaptions, hasSound, kindOf, planOf, stretchOf, unavailable, type Estimate, type ExportSettings, type Format, type Plan } from './settings';

interface Choice {
  preset: string;
  /** What was changed from the preset. */
  changes: Partial<ExportSettings>;
  /** How files are named, with parts such as "{sequence}". Null: after the sequence. */
  pattern: string | null;
}

/** Remembered, because most people export the same way every time. */
export const useChoice = create<Choice>()(persist((): Choice => ({ preset: 'post', changes: {}, pattern: null }), { name: 'cutroom.export', version: 1 }));

export function pickPreset(preset: string): void {
  useChoice.setState({ preset, changes: {} });
}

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
  /** Null: every file is called like its sequence. */
  name: string | null;
  rename: (name: string | null) => void;
  /** Makes versions of these sequences in another shape, and exports those instead. */
  reshape: (sequences: Sequence[], shape: string) => void;
  /** Versions made while this window was open. */
  versions: Sequence[];
  /** Why this format cannot be written here at all. */
  impossible: string | null;
}

/** Nested sequences are parts of others. They can still be chosen by opening them. */
export const wholeSequences = (project: Project): Sequence[] => {
  const nested = new Set(Object.values(project.sequences).flatMap((s) => s.tracks.flatMap((t) => t.clips.flatMap((c) => c.sequenceId ?? []))));
  return Object.values(project.sequences).filter((s) => !nested.has(s.id));
};

/** Whether a finding is about what goes into the file. */
function isInside(seq: Sequence, { clipIds }: Finding, range: ExportSettings['range']): boolean {
  if (range === 'all' || !clipIds?.length) return true;
  const { from, to } = stretchOf(seq, range);
  return seq.tracks.some((t) => t.clips.some((c) => clipIds.includes(c.id) && c.start < to && clipEnd(c) > from));
}

/** Only what really makes a file impossible. Everything else is up to the person. */
function whyNot(project: Project, seq: Sequence, { part }: Format, range: ExportSettings['range'], found: Finding[]): string | null {
  const stops = found.filter((f) => f.severity === 'blocker');
  if (stops.some((f) => ruleOf(f) === 'empty')) return 'It is empty.';
  if (part === 'captions') return hasCaptions(seq) ? null : 'It has no captions yet.';
  // A still shows by itself whether the one moment can be drawn.
  if (part === 'edit' || part === 'still') return null;
  if (part === 'sound' && !hasSound(project, seq)) return 'Nothing in it makes a sound.';
  // A picture that is missing does not keep the sound from being exported.
  const [stop] = stops.filter((f) => isInside(seq, f, range) && (part !== 'sound' || project.assets[f.id.split(':')[1] ?? '']?.hasAudio !== false));
  return stop ? `${stop.title}.` : null;
}

/** "Launch film 9x16" in 4:5 is "Launch film 4x5". */
export function renamed(name: string, from: string, to: string): string {
  const next = name.replace(from.replace(':', 'x'), to.replace(':', 'x')).replace(from, to);
  return next === name ? `${name} ${to.replace(':', 'x')}` : next;
}

const NO_ENCODERS: string[] = [];

export function useForm(wanted: string[] | undefined): Form {
  const project = useProject((p) => p);
  const ffmpeg = useApp((s) => s.settings?.ffmpeg);
  const experience = useKept((s) => s.experience);
  const { preset: presetId, changes, pattern } = useChoice();
  // Where the playhead is and what is marked differ from one time to the next, so these start afresh.
  const [now, setNow] = useState<Pick<ExportSettings, 'range' | 'at'>>(() => ({ range: 'all', at: currentSeconds() }));
  const [typed, setTyped] = useState<string | null>(null);
  const [chosen, choose] = useState(() => (wanted?.length ? wanted : [project.activeSequenceId]));
  const [made, setMade] = useState<string[]>([]);
  const preset = presetOf(presetId);
  const settings = useMemo((): ExportSettings => ({ ...preset.settings, ...changes, ...now }), [preset, changes, now]);
  const reviews = useReviews(chosen);
  const format = formatOf(settings.format);
  const encoders = ffmpeg?.encoders ?? NO_ENCODERS;
  const name = typed ?? pattern;

  const files = useMemo(() => {
    const date = new Date();
    const taken = new Map<string, number>();
    const sequences = chosen.flatMap((id) => project.sequences[id] ?? []);
    return sequences.map((seq, i): OutFile => {
      const wish = fileName(name ?? '{sequence}', { project, seq, settings, index: i + 1, count: sequences.length, now: date });
      const times = (taken.get(wish.toLowerCase()) ?? 0) + 1;
      taken.set(wish.toLowerCase(), times);
      const title = times > 1 ? `${wish} ${times}` : wish;
      const plan = planOf(project, seq.id, title, settings, encoders);
      return { seq, name: title, plan, expected: estimate(plan, settings, experience[kindOf(settings)]), stop: whyNot(project, seq, format, settings.range, reviews.get(seq.id)?.open ?? []) };
    });
  }, [project, chosen, settings, name, encoders, experience, format, reviews]);

  return {
    preset, settings, format, files, chosen, choose, name,
    versions: made.flatMap((id) => (chosen.includes(id) ? (project.sequences[id] ?? []) : [])),
    change: ({ range, at, ...rest }) => {
      if (range !== undefined || at !== undefined) setNow((n) => ({ range: range ?? n.range, at: at ?? n.at }));
      if (Object.keys(rest).length) useChoice.setState((s) => ({ changes: { ...s.changes, ...rest } }));
    },
    // A name typed out is about these files. Only one that follows the sequence suits the next ones too.
    rename: (next) => {
      setTyped(next);
      useChoice.setState({ pattern: next?.includes('{sequence}') ? next : null });
    },
    reshape: (sequences, shape) => {
      const swapped = new Map<string, string>();
      const done = runTogether(`Make ${plural(sequences.length, `${shape} version`)}`, (options) => {
        for (const { id, name: old, width, height } of sequences) {
          const { output } = run('duplicate_sequence', { sequenceId: id, name: renamed(old, aspectOf(width, height), shape), aspect: shape as '9:16', activate: false }, options);
          swapped.set(id, output.sequenceId as string);
        }
      });
      if (!done) return;
      choose(chosen.map((id) => swapped.get(id) ?? id));
      setMade((m) => [...m, ...swapped.values()]);
    },
    impossible: unavailable(format, ffmpeg),
  };
}
