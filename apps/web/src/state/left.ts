/** Where somebody was on each timeline: the playhead, and the part of the timeline that was in sight. The browser keeps it, so that a reload changes nothing. */
export interface Sight {
  zoom: number;
  /** The frame at the left edge. */
  from: number;
  /** How far down the tracks were scrolled, in pixels. */
  top: number;
  /** How long the timeline was, in frames. */
  length: number;
}
interface Place {
  frame: number;
  sight?: Sight;
}

const NAME = 'cutroom.left';
/** Older ones than these are forgotten. */
const MOST = 100;

function kept(): [string, Place][] {
  try {
    const all: unknown = JSON.parse(localStorage.getItem(NAME) ?? '[]');
    return Array.isArray(all) ? all.filter((one): one is [string, Place] => Array.isArray(one) && Number.isFinite((one[1] as Place | undefined)?.frame)) : [];
  } catch {
    return [];
  }
}

const earlier = new Map(kept());
/** Only what was opened in this window, the newest last. Another window looks after its own. */
const here = new Map<string, Place>();
const notes: (() => void)[] = [];

export const leftAt = (sequenceId: string): Place | undefined => here.get(sequenceId) ?? earlier.get(sequenceId);

export function leave(sequenceId: string, change: Partial<Place>): void {
  const place = { frame: 0, ...leftAt(sequenceId), ...change };
  here.delete(sequenceId);
  here.set(sequenceId, place);
}

/** For what is only written down in the end, because it changes all the time. */
export const whenLeaving = (note: () => void): void => void notes.push(note);

function write(): void {
  for (const note of notes) note();
  if (!here.size) return;
  const all = new Map(kept());
  for (const [id, place] of here) {
    all.delete(id);
    all.set(id, place);
  }
  try {
    localStorage.setItem(NAME, JSON.stringify([...all].slice(-MOST)));
  } catch {
    // Storage is full or switched off. Every timeline then opens at its start.
  }
}

window.addEventListener('pagehide', write);
document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && write());
