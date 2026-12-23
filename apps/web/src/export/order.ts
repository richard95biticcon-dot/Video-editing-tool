/** What is left with the server for an export, so that any window can draw it, also after the one that asked for it is gone. */
import type { Asset, Project } from '@cutroom/core';
import { DEFAULTS, inside, type ExportSettings } from './settings';

export interface KeptOrder {
  /** As it was when the person asked for the file. What is edited later does not count. */
  project: Project;
  sequenceId: string;
  /** Without the ending. */
  name: string;
  settings: ExportSettings;
}

/** Who draws here. Another version of the app, or another browser, can place a letter a little differently, which would show where they meet. */
export const HAND = `${/Firefox|Chrome|Safari/.exec(navigator.userAgent)?.[0] ?? ''} ${new URL(import.meta.url).pathname}`.slice(-200);

/** The id of a file can be a field of its own or stand in the middle of another one. */
const WORDS = /[\w-]+/g;

/** The project without the videos, the media and the history that this file does not need. */
export function onlyFor(project: Project, sequenceId: string): Project {
  const { log: _log, pages: _pages, ...rest } = project;
  const sequences = Object.fromEntries(inside(project, project.sequences[sequenceId]!).map((seq) => [seq.id, seq]));
  const assets: Record<string, Asset> = {};
  /** Also what a picture was made from, which tells whether AI made it. */
  const take = (part: unknown): void => {
    for (const [id] of JSON.stringify(part).matchAll(WORDS)) {
      if (!Object.hasOwn(project.assets, id) || assets[id]) continue;
      take((assets[id] = project.assets[id]!));
    }
  };
  take([sequences, project.brand]);
  // A text names the font it is set in, not the file of it.
  take(Object.values(project.assets).filter((asset) => asset.font));
  return { ...rest, activeSequenceId: sequenceId, sequences, assets };
}

/** The order as this version of the app understands it. An earlier one may have left it. */
export function readOrder(order: unknown): KeptOrder {
  const kept = order as KeptOrder;
  return { ...kept, settings: { ...DEFAULTS, ...kept.settings } };
}
