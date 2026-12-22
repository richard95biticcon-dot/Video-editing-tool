/** Which layers of a file become pictures. Everything the window can do to that choice, without the window. */
import type { LayerInfo, LayerKind, LayersOfFile } from '@cutroom/core';

export type Each = 'layer' | 'group';

export interface Choice {
  /** Groups whose layers become pictures one by one. Every other group is one picture. */
  open: ReadonlySet<number>;
  picked: ReadonlySet<number>;
}

export interface LayerRow {
  layer: LayerInfo;
  depth: number;
}

/** What the list shows, from the top down. What is in a closed group is not there. */
export const rowsOf = (layers: readonly LayerInfo[], open: Choice['open'], depth = 0): LayerRow[] =>
  layers.flatMap((layer) => [{ layer, depth }, ...(layer.layers && open.has(layer.id) ? rowsOf(layer.layers, open, depth + 1) : [])]);

const everything = (layers: readonly LayerInfo[]): LayerInfo[] => layers.flatMap((l) => [l, ...everything(l.layers ?? [])]);

/** The layers and closed groups that can be pictures. An open group is only the heading over its own. */
const pictures = (layers: readonly LayerInfo[], open: Choice['open']): LayerInfo[] =>
  rowsOf(layers, open).map((r) => r.layer).filter((l) => !l.reason && !(l.layers && open.has(l.id)));

const idsOf = (layers: readonly LayerInfo[]): number[] => layers.map((l) => l.id);
/** What people see in the file, or all of it when nothing there is switched on. */
const seen = (layers: readonly LayerInfo[]): LayerInfo[] => (layers.some((l) => l.shown) ? layers.filter((l) => l.shown) : [...layers]);

/** Everything that can be seen is picked. Several designs in one file are never taken for one group. */
export function begin({ layers }: Pick<LayersOfFile, 'layers'>, each: Each): Choice {
  const open = new Set(idsOf(everything(layers).filter((l) => l.layers && (each === 'layer' || l.kind === 'board'))));
  return { open, picked: new Set(idsOf(pictures(layers, open).filter((l) => l.shown))) };
}

/** More pictures than this are hard to work with, so a file with that many begins with its groups. */
const MANY = 12;
export const firstChoice = (file: Pick<LayersOfFile, 'layers'>): Each =>
  begin(file, 'layer').picked.size > MANY && begin(file, 'group').picked.size < begin(file, 'layer').picked.size ? 'group' : 'layer';

/** The numbers of what is picked, from the top down. */
export const chosen = (layers: readonly LayerInfo[], { open, picked }: Choice): number[] => idsOf(pictures(layers, open)).filter((id) => picked.has(id));

/** How a row stands: an open group is as picked as what is in it. */
export function stateOf(layer: LayerInfo, { open, picked }: Choice): 'all' | 'some' | 'none' {
  const own = pictures([layer], open);
  const count = own.filter((l) => picked.has(l.id)).length;
  return !count ? 'none' : count < own.length ? 'some' : 'all';
}

export function toggle(layer: LayerInfo, choice: Choice): Choice {
  const own = pictures([layer], choice.open);
  const picked = new Set(choice.picked);
  // Switched off in the file, a layer is only picked when somebody asks for that one.
  const on = !own.some((l) => picked.has(l.id));
  for (const { id } of on ? seen(own) : own) if (on) picked.add(id); else picked.delete(id);
  return { ...choice, picked };
}

/** Opens a closed group, so that its layers can be picked one by one, or makes it one picture again. */
export function fold(layer: LayerInfo, { open, picked }: Choice): Choice {
  const next = { open: new Set(open), picked: new Set(picked) };
  if (open.has(layer.id)) {
    const any = stateOf(layer, { open, picked }) !== 'none';
    for (const { id } of everything([layer])) next.picked.delete(id);
    next.open.delete(layer.id);
    if (any && !layer.reason) next.picked.add(layer.id);
  } else {
    next.open.add(layer.id);
    if (next.picked.delete(layer.id)) for (const { id } of seen(pictures([layer], next.open))) next.picked.add(id);
  }
  return next;
}

export const only = (layer: LayerInfo, choice: Choice): Choice => ({ ...choice, picked: new Set(idsOf(seen(pictures([layer], choice.open)))) });

/** All of it is words, some of it is, or nothing. */
function wordsIn(layer: LayerInfo): 'all' | 'some' | 'none' {
  if (!layer.layers) return layer.kind === 'text' ? 'all' : 'none';
  const inside = layer.layers.filter((l) => l.shown && !l.reason).map(wordsIn);
  return inside.length && inside.every((w) => w === 'all') ? 'all' : inside.some((w) => w !== 'none') ? 'some' : 'none';
}

/** Without words and without what lies behind it all: the product, in most files. Null when that is nothing, or no different from everything. */
export function withoutTextAndBackground({ width, height, layers }: LayersOfFile, choice: Choice): Choice | null {
  // A group with words and other things in it cannot be one picture then.
  const open = new Set([...choice.open, ...idsOf(everything(layers).filter((l) => l.layers && wordsIn(l) === 'some'))]);
  const boards = layers.filter((l) => l.kind === 'board' && open.has(l.id));
  const picked: number[] = [];
  let all = 0;
  for (const [design, size] of [...boards.map((b) => [b.layers!, b] as const), [layers.filter((l) => !boards.includes(l)), { width, height }] as const]) {
    const shown = pictures(design, open).filter((l) => l.shown);
    all += shown.length;
    const rest = shown.filter((l) => wordsIn(l) !== 'all');
    while (rest.length && rest.at(-1)!.width >= size.width && rest.at(-1)!.height >= size.height) rest.pop();
    picked.push(...idsOf(rest));
  }
  return picked.length && picked.length < all ? { open, picked: new Set(picked) } : null;
}

export const KIND_NAMES: Record<LayerKind, string> = {
  group: 'Group', board: 'Artboard', picture: 'Picture', text: 'Text', shape: 'Shape', smart: 'Smart object', fill: 'Colour', adjustment: 'Adjustment', empty: 'Empty',
};

/** What stands below the name of a layer. */
export function aboutLayer({ kind, width, height, blend, filters, opacity, shown, reason }: LayerInfo): string {
  return [KIND_NAMES[kind], !reason && `${width} × ${height}`, filters && `with ${filters.join(' and ')}`, blend, opacity < 0.995 && `${Math.round(opacity * 100)}%`, !shown && 'Hidden in the file'].filter(Boolean).join(', ');
}
