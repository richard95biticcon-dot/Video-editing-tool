/** What can be done with the exports of this project. */
import { FolderOutput, Play } from 'lucide-react';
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
  ];
}
