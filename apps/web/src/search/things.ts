/** What a project holds: timelines, files and their parts, folders, markers, and the clips on the timeline. */
import { exactFps, isFootage, remarksOf, sequenceDuration, type Asset } from '@cutroom/core';
import { Bookmark, FileText, Film, Flag, Folder, FolderSearch, Image, ListVideo, MessageSquareText, Music, Palette, Type, type LucideIcon } from 'lucide-react';
import { openDocument } from '../documents/store';
import { clipRows } from '../editor/clipRows';
import { goToClip } from '../editor/goTo';
import { KIND_NAMES } from '../editor/inspector/clips';
import { byName, KINDS, ROLES } from '../editor/panels/media/listing';
import { openFolder, openSearch, setMedia } from '../editor/panels/media/store';
import { showSource, showSubclip } from '../editor/sourceLink';
import { scrollToFrame } from '../editor/timeline/view';
import { clock, plural } from '../lib/format';
import type { Mode } from '../lib/router';
import { goToNote, showNotes } from '../notes/store';
import { writerOf } from '../notes/words';
import { getProject, getSequence, run, setFocus } from '../state/project';
import { seek } from '../state/transport';
import { openLeft, showInLibrary } from '../state/view';
import { on, under, type Entry } from './entries';

const FILE_ICONS: Record<keyof typeof KINDS, LucideIcon> = { video: Film, image: Image, audio: Music, lut: Palette, font: Type, document: FileText };

/** Colour tables and fonts have nothing to watch, and neither has a file that did not arrive. */
function openFile(a: Asset): void {
  if (a.status !== 'ready' || !(isFootage(a) || a.kind === 'document')) showInLibrary(a.id);
  else if (a.kind === 'document') openDocument(a.id);
  else showSource(a.id);
}

export function things(mode: Mode): Entry[] {
  const { sequences, activeSequenceId, assets, bins, searches = {} } = getProject();
  const seq = getSequence();
  const fps = exactFps(seq.fps);
  const files = Object.values(assets).sort(byName);
  const inLibrary = (open: () => void) => () => on('edit', () => {
    openLeft('media');
    setMedia({ tab: 'library' });
    open();
  });
  return [
    ...under('Timelines', ListVideo, Object.values(sequences).filter((s) => !s.scene).sort((a, b) => a.createdAt - b.createdAt).map((s) => ({
      id: `sequence.${s.id}`, label: s.name, detail: `${clock(sequenceDuration(s) / exactFps(s.fps))}${s.id === activeSequenceId && mode === 'edit' ? ', open now' : ''}`, words: 'timeline sequence open switch',
      run: () => on('edit', () => void (s.id !== getProject().activeSequenceId && run('activate_sequence', { sequenceId: s.id }))),
    }))),
    ...under('Files', Film, files.map((a) => ({
      id: `file.${a.id}`, label: a.name, detail: `${KINDS[a.kind]}${a.duration ? `, ${clock(a.duration)}` : ''}`, words: `file open source viewer ${a.role ? ROLES[a.role] : ''}`, icon: FILE_ICONS[a.kind],
      run: () => on('edit', () => openFile(a)),
    }))),
    ...under('Subclips', Bookmark, files.flatMap((a) => (a.subclips ?? []).map((part) => ({
      id: `part.${a.id}.${part.id}`, label: part.name, detail: `Part of ${a.name}, ${clock(part.out - part.in)}`, words: 'subclip part marked', run: () => on('edit', () => showSubclip(a.id, part)),
    })))),
    ...under('Folders', Folder, Object.values(bins).sort(byName).map((b) => ({
      id: `folder.${b.id}`, label: b.name, detail: plural(files.filter((a) => a.binId === b.id).length, 'file'), words: 'folder bin library', run: inLibrary(() => openFolder(b.id)),
    }))),
    ...under('Saved searches', FolderSearch, Object.values(searches).sort(byName).map((s) => ({
      id: `search.${s.id}`, label: s.name, words: 'saved search smart bin folder library find', run: inLibrary(() => openSearch(s)),
    }))),
    ...under('Notes', MessageSquareText, remarksOf(seq).map((m) => ({
      id: `note.${m.id}`, label: m.feedback!.text, detail: `${writerOf(m.feedback!)} at ${clock(m.at / fps)}${m.feedback!.done ? ', done' : ''}`, words: 'note feedback comment', run: () => on('edit', () => {
        showNotes();
        goToNote(m);
      }),
    }))),
    ...under('Markers', Flag, seq.markers.filter((m) => !m.feedback).map((m) => ({
      id: `marker.${m.id}`, label: m.name || 'Marker', detail: clock(m.at / fps), words: `marker ${m.kind} jump`, run: () => on('edit', () => {
        setFocus({ type: 'marker', id: m.id });
        seek(m.at);
        scrollToFrame(m.at);
      }),
    }))),
  ];
}

/** The clips of the open timeline. There can be thousands, so they are only offered once something is typed. */
export function clips(): Entry[] {
  const seq = getSequence();
  const fps = exactFps(seq.fps);
  return under('Clips on the timeline', ListVideo, clipRows(getProject(), seq).map((row) => ({
    id: `on.${row.id}`, label: row.name, detail: `${KIND_NAMES[row.kind]} at ${clock(row.start / fps)}, ${row.track}`, words: `clip ${row.words}`, run: () => on('edit', () => goToClip(row.id)),
  })));
}
