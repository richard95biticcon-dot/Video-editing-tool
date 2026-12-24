/** What the person has chosen in the export window, and what follows from it for every file. */
import { hasSubtitles, type AiShare, type Project, type Sequence } from '@cutroom/core';
import { useMemo, useState } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { plural } from '../lib/format';
import { useReviews } from '../review';
import { useApp } from '../state/app';
import { run, runTogether, useProject, useProjectStore } from '../state/project';
import { currentSeconds } from '../state/transport';
import { whyNot } from './facts';
import { useHolders } from './made';
import { presetOf, type Preset } from './presets';
import { useKept } from './queue';
import { aiIn, estimate, fileNames, filesFrom, formatOf, hasOwnWords, isPattern, kindOf, nextVersion, partsOf, planOf, unavailable, type Estimate, type ExportSettings, type Format, type Plan } from './settings';

interface Choice {
  preset: string;
  /** What was changed from the preset. */
  changes: Partial<ExportSettings>;
  /** The same for the presets that are not in use: whoever takes the sound of a video and comes back finds the size they had chosen. */
  left?: Record<string, Partial<ExportSettings>>;
  /** How files are named, with parts such as "{sequence}". Null: after the sequence. */
  pattern: string | null;
  /** The same by project, when one was chosen there. */
  patterns?: Record<string, string | null>;
}

/** Remembered, because most people export the same way every time. */
export const useChoice = create<Choice>()(persist((): Choice => ({ preset: 'post', changes: {}, pattern: null }), { name: 'cutroom.export', version: 1 }));

/** What was used last serves other projects as well, unless it has the name of a client in it. */
export function patternFor({ pattern, patterns }: Pick<Choice, 'pattern' | 'patterns'>, projectId: string): string | null {
  const own = patterns?.[projectId];
  return own !== undefined ? own : pattern && !hasOwnWords(pattern) ? pattern : null;
}

export function keepPattern(projectId: string, pattern: string | null): void {
  useChoice.setState((s) => ({ patterns: { ...s.patterns, [projectId]: pattern }, ...(pattern && hasOwnWords(pattern) ? {} : { pattern }) }));
}

/** The one that is in use already stays as it is: the way back from another page of the window leads over it. */
export function pickPreset(preset: string): void {
  useChoice.setState((s) => (s.preset === preset ? s : { preset, changes: s.left?.[preset] ?? {}, left: { ...s.left, [s.preset]: s.changes } }));
}

/** What somebody changed that is not the same in the preset anyway. */
export const changedFrom = ({ settings }: Preset, changes: Partial<ExportSettings>): boolean =>
  (Object.keys(changes) as (keyof ExportSettings)[]).some((key) => changes[key] !== undefined && changes[key] !== settings[key]);

export interface OutFile {
  seq: Sequence;
  name: string;
  /** Those of the form, narrowed down to what this file holds. */
  settings: ExportSettings;
  plan: Plan;
  expected: Estimate | null;
  /** Why it cannot be made, or null. */
  stop: string | null;
  /** How much of it was made with AI, when its format has a place to say so. */
  ai: AiShare | null;
  /** Whether there is anything to write into a file of captions. */
  said: boolean;
}

export interface Form {
  preset: Preset;
  settings: ExportSettings;
  format: Format;
  files: OutFile[];
  chosen: string[];
  choose: (ids: string[]) => void;
  change: (fields: Partial<ExportSettings>) => void;
  /** Back to what the preset says. Null while nothing is changed. */
  putBack: (() => void) | null;
  /** Null: every file is called like its sequence. */
  name: string | null;
  rename: (name: string | null) => void;
  /** When there are files with these names already: how many, which of them are finished, and the names with their version counted up. */
  taken: { count: number; older: string[]; next: ReturnType<typeof nextVersion> } | null;
  /** Makes versions of these sequences in another shape, and exports those instead. */
  reshape: (sequences: Sequence[], shape: string) => void;
  /** Versions made while this window was open. */
  versions: Sequence[];
  /** Why this format cannot be written here at all. */
  impossible: string | null;
}

/** What can go out: not the parts of others, and nothing empty. Those can still be chosen by opening them. */
export const wholeSequences = (project: Project): Sequence[] => {
  const nested = new Set(Object.values(project.sequences).flatMap((s) => s.tracks.flatMap((t) => t.clips.flatMap((c) => c.sequenceId ?? []))));
  return Object.values(project.sequences).filter((s) => !nested.has(s.id) && !s.scene && s.tracks.some((t) => t.clips.length > 0));
};

const NO_ENCODERS: string[] = [];

export function useForm(wanted: string[] | undefined): Form {
  const project = useProject((p) => p);
  const transcripts = useProjectStore((s) => s.transcripts);
  const ffmpeg = useApp((s) => s.settings?.ffmpeg);
  const experience = useKept((s) => s.experience);
  const { preset: presetId, changes, ...names } = useChoice();
  // Where the playhead is and what is marked differ from one time to the next, so these start afresh.
  const [now, setNow] = useState<Pick<ExportSettings, 'range' | 'at'>>(() => ({ range: 'all', at: currentSeconds() }));
  const [typed, setTyped] = useState<string | null>(null);
  const [chosen, choose] = useState(() => (wanted?.length ? wanted : [project.activeSequenceId]));
  const [made, setMade] = useState<string[]>([]);
  const preset = presetOf(presetId);
  const settings = useMemo((): ExportSettings => ({ ...preset.settings, ...changes, ...now }), [preset, changes, now]);
  const reviews = useReviews(chosen, preset.runsOn);
  const format = formatOf(settings.format);
  const encoders = ffmpeg?.encoders ?? NO_ENCODERS;
  const name = typed ?? patternFor(names, project.id);

  const files = useMemo(() => {
    const sequences = chosen.flatMap((id) => project.sequences[id] ?? []);
    const names = fileNames(name ?? '{sequence}', sequences, { project, settings, now: new Date() });
    return sequences.flatMap((seq, i): OutFile[] => {
      const stop = whyNot(project, seq, format, settings.range, reviews.get(seq.id)?.open ?? [], transcripts);
      const said = hasSubtitles(project, seq, transcripts);
      return partsOf(project, seq, names[i]!, settings).map((part) => {
        const plan = planOf(project, seq.id, part.name, part.settings, encoders);
        return { seq, ...part, plan, expected: estimate(plan, settings, experience[kindOf(settings)]), stop, ai: aiIn(project, seq, settings), said };
      });
    });
  }, [project, transcripts, chosen, settings, name, encoders, experience, format, reviews]);

  const there = useHolders(project.id);
  const taken = useMemo((): Form['taken'] => {
    const held = files.flatMap((f) => there.get(`${f.name}.${format.ext}`.toLowerCase()) ?? []);
    if (!held.length) return null;
    const sequences = chosen.flatMap((id) => project.sequences[id] ?? []);
    const next = nextVersion(name ?? (sequences.length === 1 ? sequences[0]!.name : '{sequence}'), (pattern) => filesFrom(pattern, sequences, { project, settings, now: new Date() }), there);
    return { count: held.length, older: held.filter((job) => job.status === 'done').map((job) => job.id), next };
  }, [project, chosen, settings, name, format, files, there]);

  return {
    preset, settings, format, files, chosen, choose, name, taken,
    versions: made.flatMap((id) => (chosen.includes(id) ? (project.sequences[id] ?? []) : [])),
    change: ({ range, at, ...rest }) => {
      if (range !== undefined || at !== undefined) setNow((n) => ({ range: range ?? n.range, at: at ?? n.at }));
      if (Object.keys(rest).length) useChoice.setState((s) => ({ changes: { ...s.changes, ...rest } }));
    },
    putBack: changedFrom(preset, changes) ? () => useChoice.setState({ changes: {} }) : null,
    // A name typed out is about these files. Only one that follows the video suits the next ones too, which otherwise are named as before.
    rename: (next) => {
      setTyped(next);
      if (next === null || isPattern(next)) keepPattern(project.id, next);
    },
    reshape: (sequences, shape) => {
      const swapped = new Map<string, string>();
      const done = runTogether(`Make ${plural(sequences.length, `${shape} version`)}`, (options) => {
        for (const { id } of sequences) {
          const { output } = run('duplicate_sequence', { sequenceId: id, aspect: shape as '9:16', activate: false }, options);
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
