import type { Edit } from '../state/project';

/** "blocker": the export cannot work. "problem": it works, but people will notice. "tip": worth a look. */
export type Severity = 'blocker' | 'problem' | 'tip';
export type Area = 'media' | 'picture' | 'text' | 'sound' | 'hook' | 'platform' | 'claims' | 'rights';

export interface Finding {
  /** The rule, and after a colon what it is about. The same fault keeps its id from one check to the next. */
  id: string;
  severity: Severity;
  area: Area;
  title: string;
  detail: string;
  /** Seconds on the timeline. */
  at?: number;
  /** Clips on the checked sequence. */
  clipIds?: string[];
  /** Complete: run them in order as one undo step, whichever sequence is open. */
  fix?: { label: string; edits: Edit[] };
}

const RANK: Record<Severity, number> = { blocker: 0, problem: 1, tip: 2 };

export const worstFirst = (findings: Finding[]): Finding[] => [...findings].sort((a, b) => RANK[a.severity] - RANK[b.severity] || (a.at ?? 0) - (b.at ?? 0));

/** The part of the id that names the rule. */
export const ruleOf = (finding: Pick<Finding, 'id'>): string => finding.id.split(':', 1)[0]!;
