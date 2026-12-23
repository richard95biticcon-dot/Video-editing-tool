/** Earlier versions of the open project, as they are needed to compare with them. */
import type { Project, ProjectBackup } from '@cutroom/core';
import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { showError } from '../state/app';
import { fontsBeside } from '../state/fonts';

/** Newest first. Null while they are looked up. */
export function useVersions(projectId: string): ProjectBackup[] | null {
  const [versions, setVersions] = useState<ProjectBackup[] | null>(null);
  useEffect(() => {
    let live = true;
    api.backups(projectId).then((all) => live && setVersions(all), (error: unknown) => {
      showError(error);
      // Other timelines can be compared without them.
      if (live) setVersions([]);
    });
    return () => {
      live = false;
    };
  }, [projectId]);
  return versions;
}

/** The project as it was then, with its fonts for as long as it is shown. Null while it loads. */
export function useEarlier(projectId: string, versionId: string | null): Project | 'failed' | null {
  const [found, setFound] = useState<{ id: string; is: Project | 'failed' } | null>(null);
  useEffect(() => {
    if (!versionId) return;
    let live = true;
    let done = () => {};
    api.version(projectId, versionId).then(({ project }) => {
      if (!live) return;
      done = fontsBeside(project.assets);
      setFound({ id: versionId, is: project });
    }, (error: unknown) => {
      showError(error);
      if (live) setFound({ id: versionId, is: 'failed' });
    });
    return () => {
      live = false;
      done();
    };
  }, [projectId, versionId]);
  return found && found.id === versionId ? found.is : null;
}
