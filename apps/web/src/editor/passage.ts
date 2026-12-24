/** A passage of the open timeline as a video of its own, with everything that lies on it. */
import { aspectOf, exactFps, type Range } from '@cutroom/core';
import { toast } from '../state/app';
import { getProject, getSequence, run } from '../state/project';
import { seekSeconds } from '../state/transport';
import type { MenuEntry } from '../ui';
import { startWork } from './inspector/work';
import { cutOffIn, keepInShot } from './shape';

const SHAPES = ['9:16', '4:5', '1:1', '16:9'];

function makeOwn(ranges: Range[], name: string, aspect?: string): boolean {
  const from = getSequence();
  const done = run('copy_passage', { ranges, ...(name ? { name } : {}), ...(aspect ? { aspect } : {}) });
  if (!done) return false;
  seekSeconds(0);
  // In a frame of another shape, whoever stands at the side would be cut off.
  const cut = aspect ? cutOffIn(getProject(), getSequence()) : null;
  if (cut && !cut.tall) startWork('jobs.follow', keepInShot);
  toast(`"${done.output.name}" is a video of its own.`, { tone: 'ok', detail: `"${from.name}" stays as it is.`, action: { label: 'Back to it', run: () => run('activate_sequence', { sequenceId: from.id }) } });
  return true;
}

/** To choose the shape it gets. */
export function ownVideoEntries(ranges: () => Range[], name: () => string, then?: () => void): MenuEntry[] {
  const { width, height } = getSequence();
  const now = aspectOf(width, height);
  const make = (aspect?: string) => () => {
    if (makeOwn(ranges(), name(), aspect)) then?.();
  };
  return [{ label: `Like this one, ${now}`, run: make() }, ...SHAPES.filter((shape) => shape !== now).map((shape) => ({ label: shape, run: make(shape) }))];
}

/** The part between the marks for in and out, or null. */
export function markedPart(): Range | null {
  const { inPoint, outPoint, fps } = getSequence();
  return inPoint !== null && outPoint !== null ? { start: inPoint / exactFps(fps), end: outPoint / exactFps(fps) } : null;
}
