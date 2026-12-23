/** What can be done with the exports of this project. */
import { FolderOutput, Play, Trash2 } from 'lucide-react';
import { openDeleting } from '../export/deleting';
import { showFiles, unfinished } from '../export/queue';
import { showError } from '../state/app';
import type { Row } from './entries';

export function exportRows(): Row[] {
  const stopped = unfinished().filter((e) => e.carryOn);
  const carryOn = () => {
    showFiles();
    for (const e of stopped) void e.carryOn!().catch(showError);
  };
  return [
    { id: 'project.exports', label: 'Your exports', detail: 'Finished files, what is being made, and what has stopped.', words: 'exported files videos downloads renders rendering queue progress list folder where find finished', icon: FolderOutput, run: showFiles },
    {
      id: 'project.carry-on', label: `Carry on with ${stopped.length > 1 ? 'the exports' : 'the export'} that stopped`, detail: stopped.map((e) => e.fileName).join(', '), words: 'continue resume restart interrupted broken off crashed failed render unfinished', icon: Play,
      blocked: !stopped.length && 'No export of this project has stopped.', run: carryOn,
    },
    { id: 'project.delete-exports', label: 'Delete older exports', detail: 'Finished files that are a day, a week or a month old. You see them first.', words: 'remove clean up tidy free disk space storage room full gigabytes old files videos', icon: Trash2, run: () => openDeleting() },
  ];
}
