/** What can be done with the exports of this project. */
import { FolderOutput, Play, Trash2, Upload } from 'lucide-react';
import { openDeleting } from '../export/deleting';
import { pickPreset } from '../export/form';
import { PRESETS } from '../export/presets';
import { showFiles, unfinished } from '../export/queue';
import { showError } from '../state/app';
import { openExport } from '../state/view';
import type { Row } from './entries';

/** What people type who look for one kind of file, by the id of its preset. */
const KINDS: Partial<Record<string, string>> = {
  post: 'mp4 h264 video final finished social', draft: 'small quick preview proof low resolution', master: 'prores mov archive lossless high quality', clear: 'alpha transparent transparency overlay webm prores 4444',
  gif: 'animated loop email', still: 'jpg jpeg png frame screenshot image poster', sound: 'audio mp3 wav voice track soundtrack', podcast: 'audio sound mp3 feed rss host apple spotify show notes season number id3 tags cover art chapters loudness', stems: 'stem multitrack audio wav voice music effects mix',
  captions: 'srt vtt subtitles closed cc transcript',
};

export function exportRows(): Row[] {
  const stopped = unfinished().filter((e) => e.carryOn);
  const carryOn = () => {
    showFiles();
    for (const e of stopped) void e.carryOn!().catch(showError);
  };
  return [
    // Another editing program has a row of its own.
    ...PRESETS.filter((p) => p.id !== 'edit').map((p): Row => ({ id: `export.${p.id}`, label: `Export: ${p.name}`, detail: p.about, words: `file save download render ${KINDS[p.id] ?? 'platform post upload mp4 video'}`, icon: Upload, run: () => {
      pickPreset(p.id);
      openExport();
    } })),
    { id: 'project.exports', label: 'Your exports', detail: 'Finished files, what is being made, and what has stopped.', words: 'exported files videos downloads renders rendering queue progress list folder where find finished', icon: FolderOutput, run: showFiles },
    {
      id: 'project.carry-on', label: `Carry on with ${stopped.length > 1 ? 'the exports' : 'the export'} that stopped`, detail: stopped.map((e) => e.fileName).join(', '), words: 'continue resume restart interrupted broken off crashed failed render unfinished', icon: Play,
      blocked: !stopped.length && 'No export of this project has stopped.', run: carryOn,
    },
    { id: 'project.delete-exports', label: 'Delete older exports', detail: 'Finished files that are a day, a week or a month old. You see them first.', words: 'remove clean up tidy free disk space storage room full gigabytes old files videos', icon: Trash2, run: () => openDeleting() },
  ];
}
