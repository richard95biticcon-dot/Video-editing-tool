/** The list of steps beside undo: who did what and when. What was done before the project was opened is on it as well, but cannot be undone any more. */
import { logOf, printLog, whoDid, type LogLine } from '@cutroom/core';
import { create } from 'zustand';
import { ago, plural } from '../lib/format';
import { toast } from '../state/app';
import { getProject, useProjectStore } from '../state/project';

export const useSteps = create<{ open: boolean }>(() => ({ open: false }));
export const showSteps = (open = true): void => useSteps.setState({ open });

const on = ({ where }: Pick<LogLine, 'where'>): string => (where ? ` on ${where.length > 32 ? `${where.slice(0, 30).trimEnd()}…"` : where}` : '');
/** Copilot on "Clip 5", 4 changes, 2 min ago */
export const said = (line: Omit<LogLine, 'title'>): string =>
  [`${whoDid(line)}${on(line)}`, line.count && plural(line.count, 'change'), ago(line.at)].filter(Boolean).join(', ');

export const stepsSoFar = (): LogLine[] => logOf(useProjectStore.getState().history);

export function saveSteps(): void {
  const { name } = getProject();
  const steps = stepsSoFar();
  const fileName = `${name.replace(/[\\/:*?"<>|\s]+/g, ' ').trim() || 'Project'} steps.txt`;
  const url = URL.createObjectURL(new Blob([printLog(name, steps)], { type: 'text/plain' }));
  Object.assign(document.createElement('a'), { href: url, download: fileName }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast(`${plural(steps.length, 'step')} saved as a text.`, { tone: 'ok', detail: `"${fileName}" is in your downloads.` });
}
