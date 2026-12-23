/** What a press on "Build" does with every combination that is ticked: make an ad, bring the one there is up to date, or leave it alone. */
import { changesIn, hasResults, holdsWork, sameShape, whyNotBuilt, type AdVariant, type Project, type Sequence } from '@cutroom/core';

export interface Plan {
  scriptIds: string[];
  /** None for the script's own opening. */
  hookIds: string[];
  aspects: string[];
}

export interface Combination {
  scriptId: string;
  hookId: string | null;
  aspect: string;
}

export const combinationsOf = ({ scriptIds, hookIds, aspects }: Plan): Combination[] =>
  scriptIds.flatMap((scriptId) => (hookIds.length ? hookIds : [null]).flatMap((hookId) => aspects.map((aspect) => ({ scriptId, hookId, aspect }))));

/** Translations, copies filled from a table and copies in the same shape are tries of their own, which nobody means by "this hook in this shape". */
function stands({ sequences }: Project, { language, row, madeFrom, ...seq }: Sequence): boolean {
  const parent = sequences[madeFrom ?? ''];
  return language === undefined && !row && !(parent && sameShape(parent, seq));
}

/** The ad there is of a combination, the newest when there are several. */
export function adOf(project: Project, { scriptId, hookId, aspect }: Combination): Sequence | null {
  const own = ({ sequenceId, ...v }: AdVariant) => (v.scriptId === scriptId && v.hookId === hookId && v.aspect === aspect ? (project.sequences[sequenceId] ?? []) : []);
  return project.ad.variants.flatMap(own).filter((seq) => stands(project, seq)).toSorted((a, b) => b.createdAt - a.createdAt || (b.variant?.version ?? 0) - (a.variant?.version ?? 0))[0] ?? null;
}

/** Whether building it again only brings what is new, and loses nothing. */
const renewable = (project: Project, seq: Sequence): boolean => changesIn(project, seq).length > 0 && holdsWork(seq, 'plan') === false && !whyNotBuilt(project, seq) && !hasResults(project, seq.id);
/** Every ad that lacks something new and can get it. */
export const outOfDate = (project: Project): string[] => project.ad.variants.flatMap(({ sequenceId }) => (project.sequences[sequenceId] && renewable(project, project.sequences[sequenceId]) ? [sequenceId] : []));

export interface Due {
  /** No ad yet, or one that has results and stays the film that people saw. */
  make: Combination[];
  /** Ads that are out of date. */
  renew: string[];
  /** Ads that may lack something new and stay as they are, because somebody has worked on them or because nobody knows. */
  kept: { sequenceId: string; combination: Combination; known: boolean }[];
}

export function dueFor(project: Project, plan: Plan): Due {
  const due: Due = { make: [], renew: [], kept: [] };
  for (const combination of combinationsOf(plan)) {
    const seq = adOf(project, combination);
    if (!seq) {
      due.make.push(combination);
      continue;
    }
    const old = changesIn(project, seq).length > 0;
    if (!old && seq.built?.from) continue;
    if (old && hasResults(project, seq.id)) due.make.push(combination);
    else if (renewable(project, seq)) due.renew.push(seq.id);
    else due.kept.push({ sequenceId: seq.id, combination, known: holdsWork(seq, 'plan') !== null });
  }
  return due;
}
