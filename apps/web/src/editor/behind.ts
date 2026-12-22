/** Titles that stand behind the person or the product below them: how things are, and the way there and back. The menu, the search and the Inspector share it. */
import { exactFps, findClip, standing, type Clip, type Project, type Sequence } from '@cutroom/core';
import { isCutting, putBehind, type Behind, type CutWith } from '../ai/behind';
import type { MakeOptions } from '../ai/generate';
import { showError, toast } from '../state/app';
import { getProject, getSequence, run } from '../state/project';
import type { MenuEntry } from '../ui';

const times = (from: number, to: number, fps: number): string => `from ${(from / exactFps(fps)).toFixed(1)} to ${(to / exactFps(fps)).toFixed(1)} s`;

export interface Stand {
  /** In a word or two, for a folded part. */
  short: string;
  /** What is not as it should be, in a sentence. Null: the words stand behind the picture from the first frame to the last. */
  wrong: string | null;
  /** Something of the picture below was not cut out. */
  missing: boolean;
}

/** How a title stands. Null: in front of everything, like any other. */
export function standOf(project: Project, seq: Sequence, titleId: string): Stand | null {
  const state = standing(project, seq, titleId);
  const title = findClip(seq, titleId)?.clip;
  if (!state || !title) return null;
  const { missing, moved, bare } = state;
  if (missing.length) {
    const lost = missing.reduce((sum, m) => sum + m.end - m.start, 0);
    const all = lost + bare >= title.duration;
    return { short: all ? 'In front' : 'Partly in front', missing: true, wrong: `The words are in front ${all ? 'all the time' : missing.slice(0, 3).map((m) => times(m.start, m.end, seq.fps)).join(' and ')}, because nothing is cut out of "${missing[0]!.clip.name}" there.` };
  }
  if (moved) return { short: 'Moved by hand', missing: false, wrong: 'What was cut out was moved, trimmed or removed by hand, so it no longer goes along with the title.' };
  if (bare >= title.duration) return { short: 'Nothing below', missing: false, wrong: 'There is no picture below this title any more.' };
  return { short: 'Behind the picture', missing: false, wrong: null };
}

function tell(titleId: string, { failed }: Behind): void {
  const stand = standOf(getProject(), getSequence(), titleId);
  if (failed.length) toast(`"${failed[0]!.name}" could not be made.`, { tone: 'error', detail: failed[0]!.reason.message });
  else if (stand && !stand.wrong) toast('The words stand behind the picture now.', { tone: 'ai', detail: 'What was cut out lies on a track above and goes along with the title and the picture.' });
}

export const goBehind = (titleId: string, how?: CutWith, options?: MakeOptions): Promise<void> => putBehind(titleId, how, options).then((done) => void (done && tell(titleId, done)), showError);
export const comeForward = (titleId: string): void => void run('set_text_behind', { clipId: titleId, behind: false });

/** For the menu of one or several titles. */
export function behindEntries(clips: Clip[]): MenuEntry[] {
  const [title] = clips;
  if (!title || clips.some((c) => !c.text)) return [];
  const many = clips.length > 1;
  const stand = many ? null : standOf(getProject(), getSequence(), title.id);
  return [
    (!stand || !!stand.wrong) && {
      label: 'Put behind the person', ...(!stand || stand.missing ? { tone: 'ai' } : {}), disabled: many || isCutting(title.id), why: many ? 'Select one title at a time.' : 'Its picture is being cut out already.', run: () => void goBehind(title.id),
    },
    stand && { label: 'Bring in front again', run: () => comeForward(title.id) },
  ];
}
