/** The check of open sequences, kept up to date while the person goes on editing. */
import { lessonsOf, type Client, type Project, type Sequence, type Transcripts } from '@cutroom/core';
import { useDeferredValue, useMemo } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { useLevelsOn } from '../ai/levels';
import { useProject, useProjectStore } from '../state/project';
import { reviewSequence } from './check';
import type { Finding } from './finding';

const known = new WeakMap<Sequence, Map<string, { reads: unknown[]; found: Finding[] }>>();

/** Checks again only when something the rules read has changed, so a page with forty ads on it stays quick. `runsOn` is the one platform to go by. */
export function review(project: Project, sequenceId: string, transcripts: Transcripts, client: Client | null, runsOn?: string): Finding[] {
  const seq = project.sequences[sequenceId];
  if (!seq) return [];
  const nested = seq.tracks.some((t) => t.clips.some((c) => c.sequenceId));
  const reads = [project.kind, project.assets, project.brand, client?.learned, project.fixes, project.bleep, project.ad, project.clip, project.activeSequenceId === sequenceId, nested && project.sequences, transcripts];
  const mine = known.get(seq) ?? new Map<string, { reads: unknown[]; found: Finding[] }>();
  const last = mine.get(runsOn ?? '');
  if (last?.reads.every((value, i) => value === reads[i])) return last.found;
  const found = reviewSequence(project, sequenceId, transcripts, undefined, lessonsOf(project.brand, client), runsOn);
  known.set(seq, mine.set(runsOn ?? '', { reads, found }));
  return found;
}

/** Findings the person has seen and wants to leave as they are, as "sequence/finding". A choice of this person, so not part of the project. */
const useLeft = create<{ ids: string[] }>()(persist(() => ({ ids: [] as string[] }), { name: 'cutroom.review', version: 1 }));
const REMEMBERED = 2000;

export function leaveAsItIs(sequenceId: string, findings: Finding[]): void {
  useLeft.setState((s) => ({ ids: [...new Set([...s.ids, ...findings.map((f) => `${sequenceId}/${f.id}`)])].slice(-REMEMBERED) }));
}

export function showAgain(sequenceId: string): void {
  useLeft.setState((s) => ({ ids: s.ids.filter((id) => !id.startsWith(`${sequenceId}/`)) }));
}

export interface Review {
  open: Finding[];
  /** How many the person has decided to leave as they are. */
  left: number;
}

export function useReviews(sequenceIds: string[], runsOn?: string): Map<string, Review> {
  const project = useDeferredValue(useProject((p) => p));
  const transcripts = useDeferredValue(useProjectStore((s) => s.transcripts));
  const client = useProjectStore((s) => s.client);
  const ids = useLeft((s) => s.ids);
  useLevelsOn(sequenceIds);
  const wanted = sequenceIds.join(' ');
  return useMemo(() => {
    const leave = new Set(ids);
    return new Map(wanted.split(' ').map((sequenceId) => {
      const found = review(project, sequenceId, transcripts, client, runsOn);
      // What stops an export cannot be waved through.
      const open = found.filter((f) => f.severity === 'blocker' || !leave.has(`${sequenceId}/${f.id}`));
      return [sequenceId, { open, left: found.length - open.length }];
    }));
  }, [project, transcripts, client, ids, wanted, runsOn]);
}

export const useReview = (sequenceId: string, runsOn?: string): Review => useReviews([sequenceId], runsOn).get(sequenceId)!;
