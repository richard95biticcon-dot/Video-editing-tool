/** Notes on moments of a video: the one that is being written, those that came back in a file, and what can be done with them. */
import { exactFps, holdsNotes, NOTES_LIMIT, openRemarks, readNotes, type Letter, type Marker } from '@cutroom/core';
import { create } from 'zustand';
import { scrollToFrame } from '../editor/timeline/view';
import { currentRoute, go, projectPath } from '../lib/router';
import { toast } from '../state/app';
import { getProject, getSequence, run, setFocus } from '../state/project';
import { currentFrame, pause, seek } from '../state/transport';
import { askCopilot, closeExport, setView } from '../state/view';
import { perProject } from '../state/perProject';
import { asText, report } from './words';

export interface Draft {
  sequenceId: string;
  /** Set when a note that is there already gets other words or another place. */
  noteId?: string;
  /** Frames. */
  at: number;
  duration: number;
  /** Fractions of the frame from its centre. */
  x?: number;
  y?: number;
  text: string;
}

interface Notes {
  /** What was dropped or pasted, while the window for it is open. */
  incoming: string | null;
  draft: Draft | null;
  /** Also those that are done. */
  all: boolean;
}

export const useNotes = create<Notes>(() => ({ incoming: null, draft: null, all: false }));
const { setState: set, getState: get } = useNotes;
perProject(useNotes, 'incoming', 'draft');

export const showNotes = (): void => void setView({ notes: true });
export const toggleNotes = (): void => void setView((s) => ({ notes: !s.notes }));

// ---------------------------------------------------------------------------------------------------------------------
// Writing

const draftHere = (): Draft | null => {
  const { draft } = get();
  return draft?.sequenceId === getSequence().id ? draft : null;
};
export const changeDraft = (fields: Partial<Draft>): void => set(({ draft }) => ({ draft: draft && { ...draft, ...fields } }));
export const dropDraft = (): void => set({ draft: null });

/** Keeps the note that is being written, on the timeline it was begun on. One without words was never begun. */
export function keepDraft(): void {
  const { draft } = get();
  const text = draft?.text.trim();
  const seq = draft && getProject().sequences[draft.sequenceId];
  if (!text || !seq) return dropDraft();
  const fps = exactFps(seq.fps);
  const at = draft.at / fps;
  const until = draft.duration ? (draft.at + draft.duration) / fps : null;
  const { noteId, x, y } = draft;
  const spot = x === undefined || y === undefined ? null : { x, y };
  const made = noteId
    ? run('set_note', { noteIds: [noteId], text, at, until, ...(spot ?? { x: null, y: null }) })
    : run('add_note', { sequenceId: seq.id, at, text, ...(until === null ? {} : { until }), ...spot });
  if (!made) return;
  dropDraft();
  if (seq.id === getSequence().id) setFocus({ type: 'marker', id: noteId ?? (made.output as { noteId: string }).noteId });
}

/** Begins a note at the playhead. Words of another one that was not finished yet are kept. */
export function startNote(): void {
  pause();
  if (draftHere()?.noteId === undefined && draftHere()?.at === currentFrame()) return showNotes();
  keepDraft();
  set({ draft: { sequenceId: getSequence().id, at: currentFrame(), duration: 0, text: '' } });
  showNotes();
}

export function editNote({ id, at, duration, feedback }: Marker): void {
  pause();
  keepDraft();
  const { text, x, y } = feedback!;
  set({ draft: { sequenceId: getSequence().id, noteId: id, at, duration, text, ...(x === undefined || y === undefined ? {} : { x, y }) } });
  seek(at);
  showNotes();
}

/** Points at a spot in the picture that is shown. A note is about the moment somebody pointed at. */
export function pointAt(x: number, y: number): void {
  const draft = draftHere();
  if (!draft) return;
  const frame = currentFrame();
  const within = frame >= draft.at && frame < draft.at + Math.max(1, draft.duration);
  const inside = (n: number) => Math.min(0.5, Math.max(-0.5, n));
  changeDraft({ x: inside(x), y: inside(y), ...(within ? {} : { at: frame, duration: 0 }) });
}

// ---------------------------------------------------------------------------------------------------------------------
// Working through them

export function goToNote({ id, at }: Marker): void {
  seek(at);
  scrollToFrame(at);
  setFocus({ type: 'marker', id });
}

export const setDone = (noteIds: string[], done: boolean): void => void run('set_note', { noteIds, done });
export const answerNote = (noteId: string, answer: string): boolean => run('set_note', { noteIds: [noteId], answer }) !== null;
export const removeNotes = (noteIds: string[]): void => void run('remove_notes', { noteIds });
export const moveHere = (noteId: string): void => void run('set_note', { noteIds: [noteId], at: currentFrame() / exactFps(getSequence().fps) });

export const copyNotes = (): void => void navigator.clipboard.writeText(asText(getSequence())).then(
  () => toast('The notes are copied.', { tone: 'ok', detail: 'Paste them into a mail or a chat.', life: 4000 }),
  () => toast('Your browser did not allow copying.', { tone: 'error' }),
);

const ONE = 'Do what it asks for when that is about this edit, look at the result, then mark it as done with a short answer that says what you changed. When it is unclear or asks for something beyond this edit, leave it open and tell me.';
const ALL = 'Work through the open notes on this timeline, one at a time and in their order. Do what each asks for when that is about this edit, look at the result, then mark it as done with a short answer that says what you changed. Leave open what is unclear or goes beyond this edit. Where two of them want opposite things, change nothing. Tell me about those at the end.';
/** This is what the person says, so the words of a note, which are somebody else's, are never part of it. */
export const askAboutNotes = (note?: Marker): void => askCopilot(note ? `Take care of the note ${note.id} on this timeline. ${ONE}` : ALL, true);

// ---------------------------------------------------------------------------------------------------------------------
// What came back

/** Several files add up. What could not be read makes way for the next one. */
export const openArrivals = (text = ''): void => set(({ incoming }) => ({ incoming: incoming && 'letters' in readNotes(incoming) ? `${incoming}\n\n${text}` : text }));
export const closeArrivals = (): void => set({ incoming: null });

const TEXT = /\.(txt|text|eml|md)$/i;
/** The words of a file with notes from a page, or null when it is something else. */
export async function notesIn(file: File): Promise<string | null> {
  if (file.size > NOTES_LIMIT || !(TEXT.test(file.name) || file.type === 'text/plain')) return null;
  const text = await file.text();
  return holdsNotes(text) ? text : null;
}

/** Goes to where the notes are, from wherever the file was dropped. */
function showOn(sequenceId: string): void {
  const { id, activeSequenceId } = getProject();
  if (sequenceId !== activeSequenceId) run('activate_sequence', { sequenceId });
  closeExport();
  const route = currentRoute();
  if (route.page === 'project' && route.mode !== 'edit') go(projectPath(id, 'edit'));
  showNotes();
  const [note] = openRemarks(getSequence());
  if (note) goToNote(note);
}

/** Puts them on their timelines and shows them. False when it could not be done. */
export function takeNotes(letters: Letter[], timelines: Record<string, string>): boolean {
  const done = run('take_notes', { letters, timelines });
  if (!done) return false;
  const { output } = done;
  const { title, detail } = report(output, letters.map((l) => l.by || 'somebody'));
  toast(title, { tone: 'ok', life: 9000, ...(detail ? { detail } : {}) });
  const [first] = output.sequenceIds;
  if (first) showOn(output.sequenceIds.includes(getProject().activeSequenceId) ? getProject().activeSequenceId : first);
  return true;
}
