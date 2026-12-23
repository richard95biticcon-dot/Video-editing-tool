/** What the recording window is for, what it is doing, and how it was left the last time. */
import type { Asset, CommandInput } from '@cutroom/core';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Tape } from './tape';

export type Part = 'camera' | 'screen';
export type Source = Part | 'both';

export interface Choices {
  source: Source;
  /** Ids of the browser. Empty for the one the computer uses by itself. */
  camera: string;
  /** "none" records without a microphone. */
  microphone: string;
  /** Short side of the picture the camera is asked for. */
  size: number;
  /** The camera is seen as in a mirror. The file never is. */
  mirror: boolean;
  /** Dims what a video of another shape cuts off. */
  frame: boolean;
  /** Seconds to get ready. */
  countdown: number;
  /** Puts a plain recording on the timeline too. */
  place: boolean;
  corner: NonNullable<CommandInput<'add_recording'>['corner']>;
  prompter: boolean;
  text: string;
  /** The project the text was written in. It is still there on the next visit, but not in another project. */
  textFor: string;
  /** Pixels. */
  textSize: number;
  /** Words per minute. */
  pace: number;
  by: 'speed' | 'line';
  /** The text is turned around, for the glass of a real prompter. */
  flipped: boolean;
}

export const useChoices = create<Choices>()(
  persist(
    (): Choices => ({
      source: 'camera', camera: '', microphone: '', size: 1080, mirror: true, frame: true, countdown: 3, place: true, corner: 'bottom-right',
      prompter: false, text: '', textFor: '', textSize: 34, pace: 150, by: 'speed', flipped: false,
    }),
    { name: 'cutroom.record', version: 1 },
  ),
);
export const choose = useChoices.setState;

/** Something that went wrong, and what to do about it. */
export interface Trouble {
  message: string;
  hint: string;
}

export type FeedKind = Part | 'microphone';
export interface Feed {
  state: 'off' | 'asking' | 'on' | 'trouble';
  stream: MediaStream | null;
  trouble: Trouble | null;
}

/** Recorded, and not yet kept or thrown away. */
export interface Take {
  id: string;
  /** Without the time it was paused. */
  seconds: number;
  parts: { what: Part; tape: Tape; file: File }[];
  /** Loudest point the microphone heard, 0 to 1. Null when there was no microphone. */
  peak: number | null;
  /** Why it ended by itself. */
  why: Trouble | null;
}

/** Something to be said in a take of its own: a hook, or a beat of a script. */
export interface Line {
  id: string;
  name: string;
  /** Read out from the prompter. */
  text: string;
  /** What is to be seen meanwhile. */
  scene: string;
  /** It has been filmed before. */
  filmed: boolean;
}

export interface Kept {
  /** By what was recorded. */
  files: Partial<Record<Part, Asset>>;
  take: Take;
  line: Line | null;
}

/** Why the window was opened, and where the takes go. */
export interface Order {
  title: string;
  /** Without lines it is one recording, of whatever the person likes. */
  lines?: Line[];
  /** Camera and screen at once make two files, which not every place can take. */
  both?: boolean;
  /** The words the prompter begins with. */
  text?: string;
  /** Offers to put the recording on the timeline. */
  timeline?: boolean;
  /** The assistant that opened the window. Without it the person did. */
  openedBy?: string;
  /** Width divided by height of the video it is meant for. What the camera sees beyond it is dimmed. */
  shape?: number;
  /** Is called once the files are in the project and their length is known. */
  kept?: (kept: Kept) => void | Promise<void>;
}

export interface RecordState {
  order: Order | null;
  /** An assistant opened the window. No camera and no microphone goes on before the person has pressed something for it. */
  waiting: boolean;
  phase: 'setup' | 'counting' | 'recording' | 'paused' | 'finishing' | 'review';
  /** 3, 2, 1 */
  count: number;
  /** When the stretch that is being recorded began, by the clock of the page, and the seconds recorded before it. */
  since: number;
  before: number;
  /** False when the browser keeps no files for this page, so that the take is only in memory. */
  safe: boolean;
  feeds: Record<FeedKind, Feed>;
  /** Stays after "Do it again" until the next take begins, so that it can still be kept. */
  take: Take | null;
  /** Id of the line to be filmed next. */
  lineId: string | null;
  /** Takes since the window was opened, by line; under an empty name without lines. */
  kept: Record<string, { takes: number; /** On their way into the project. */ saving: number }>;
  /** Something went wrong before there was anything to look at. */
  trouble: Trouble | null;
}

const OFF: Feed = { state: 'off', stream: null, trouble: null };
export const idle = (): RecordState => ({
  order: null, waiting: false, phase: 'setup', count: 0, since: 0, before: 0, safe: true, feeds: { camera: OFF, microphone: OFF, screen: OFF }, take: null, lineId: null, kept: {}, trouble: null,
});
export const useRecord = create<RecordState>(idle);
export const setRecord = useRecord.setState;
export const getRecord = useRecord.getState;
export const useRecorderOpen = (): boolean => useRecord((s) => s.order !== null);

/** Which pictures are wanted. Both at once only where the order can take two files. */
export const wanted = (order: Order | null, source: Source): Part[] => (source !== 'both' ? [source] : order?.both ? ['screen', 'camera'] : ['camera']);

/** Why recording cannot begin yet. */
export function notYet({ feeds, order }: Pick<RecordState, 'feeds' | 'order'>, source: Source): string | null {
  const missing = wanted(order, source).find((what) => feeds[what].state !== 'on');
  if (missing) return missing === 'screen' ? 'Choose what to show first' : 'The camera is not on yet';
  const { state } = feeds.microphone;
  return state === 'on' || state === 'off' ? null : state === 'asking' ? 'Waiting for the microphone' : 'The microphone does not work. Choose another one, or "No microphone"';
}

/** Width divided by height of what the camera gives, when the video it is meant for has another shape. */
export function cutOff({ order, feeds }: Pick<RecordState, 'order' | 'feeds'>): number | null {
  const { width, height } = feeds.camera.stream?.getVideoTracks()[0]?.getSettings() ?? {};
  if (!order?.shape || !width || !height) return null;
  return Math.abs(Math.log(order.shape / (width / height))) > 0.05 ? width / height : null;
}

/** Seconds recorded up to now. */
export const elapsed = ({ phase, since, before }: Pick<RecordState, 'phase' | 'since' | 'before'>): number => before + (phase === 'recording' ? (performance.now() - since) / 1000 : 0);

/** The next line that has not been filmed, those after the present one first. */
export function nextLine({ order, lineId, kept }: Pick<RecordState, 'order' | 'lineId' | 'kept'>): Line | null {
  const lines = order?.lines ?? [];
  const at = lines.findIndex((l) => l.id === lineId);
  return [...lines.slice(at + 1), ...lines.slice(0, Math.max(0, at))].find((l) => !l.filmed && !kept[l.id]?.takes && !kept[l.id]?.saving) ?? null;
}

/** Beginning of the file names. A number and an ending follow. */
export const stemOf = (line: Line | null): string => (line ? `${line.name} take` : 'Recording');

export const lineOf = ({ order, lineId }: Pick<RecordState, 'order' | 'lineId'>): Line | null => order?.lines?.find((l) => l.id === lineId) ?? null;
