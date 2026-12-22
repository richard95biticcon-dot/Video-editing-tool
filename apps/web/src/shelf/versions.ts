/** What can be done with an earlier version of a project. */
import type { ProjectBackup } from '@cutroom/core';
import { api } from '../lib/api';
import { FIRST_MODE, go, projectPath } from '../lib/router';
import { toast } from '../state/app';
import { closeProject, openProject } from '../state/project';
import { isOpen, saveFirst } from './actions';
import type { OfProject } from './windows';

export const dayAndTime = (at: number): string => new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
export const versionName = ({ name, savedAt }: ProjectBackup): string => name ?? dayAndTime(savedAt);

/** What is there now joins the list of versions, so this can be taken back in the same way. */
export async function bringBack(project: OfProject, version: ProjectBackup): Promise<void> {
  const here = isOpen(project.id);
  if (here) {
    await saveFirst(project.id);
    await closeProject();
  }
  try {
    await api.restore(project.id, version.id);
  } finally {
    if (here) await openProject(project.id);
  }
  if (!here) go(projectPath(project.id, FIRST_MODE[project.kind]));
  toast(`This is the version "${versionName(version)}".`, { tone: 'ok', detail: 'What you had before is in the list of versions too.' });
}

export async function openAsCopy(project: OfProject, version: ProjectBackup): Promise<void> {
  const { project: copy } = await api.duplicateProject(project.id, version.id);
  go(projectPath(copy.id, FIRST_MODE[copy.kind]));
  toast(`"${copy.name}" is a project of its own.`, { tone: 'ok', detail: `"${project.name}" stays as it is.` });
}
