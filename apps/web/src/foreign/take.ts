/** Makes a timeline of another program part of the project, goes there, and says what is still to do. */
import { otherCutOf, type OpenedTimelines, type Sequence } from '@cutroom/core';
import { openCompare } from '../compare/store';
import { currentRoute, go, projectPath } from '../lib/router';
import { toast } from '../state/app';
import { getProject, run, runTogether } from '../state/project';
import { seek } from '../state/transport';
import { closeExport } from '../state/view';
import { inputOf, stayMissing, type Order } from './outcome';
import { findMissing } from './store';

export function takeTimeline(order: Order): OpenedTimelines | null {
  const before = getProject();
  let opened: OpenedTimelines | null = null;
  runTogether(`Open "${order.file.name}"`, (o) => { opened = run('open_timeline', inputOf(order), o).output; });
  if (opened) showOpened(opened, otherCutOf(getProject().sequences[(opened as OpenedTimelines).sequenceIds[0]!]!, before));
  return opened;
}

/** `of` is the timeline that the first one is another cut of. */
function showOpened({ sequenceIds: [first, ...others], media }: OpenedTimelines, of: Sequence | undefined): void {
  const { id, sequences } = getProject();
  closeExport();
  const route = currentRoute();
  if (route.page === 'project' && route.mode !== 'edit') go(projectPath(id, 'edit'));
  seek(0);
  const missing = media.filter((m) => m.missing).length;
  toast(others.length ? `${others.length + 1} timelines are here now.` : `"${sequences[first!]!.name}" is here now.`, {
    tone: 'ok', life: missing || of ? 12_000 : 6000,
    ...(missing ? { detail: stayMissing(missing), action: { label: missing === 1 ? 'Find it' : 'Find them', run: findMissing } }
      : of ? { detail: `It is another cut of "${of.name}".`, action: { label: 'What changed', run: () => openCompare({ type: 'timeline', id: of.id }) } } : {}),
  });
}
