/** What a layered file is made of, in words for people, and its layers as pictures of their own. */
import type { Asset, ImportResult, LayerInfo, LayersOfFile } from '@cutroom/core';
import { rm } from 'node:fs/promises';
import { extname } from 'node:path';
import { ServerError } from './contracts';
import type { Intake } from './intake';
import { NORMAL, THROUGH } from './layerBlend';
import { places, reach, smallLayer, writeLayer, type Place } from './layerDraw';
import { isEmpty, openLayers, type Layer, type LayeredFile, type Rect } from './layers';
import type { Library } from './library';
import { PRIORITY, type Pool } from './pool';

const SMALL = 160;

const mixes = ({ blend }: Layer): boolean => blend !== NORMAL && blend !== THROUGH;

/** What is missing when a layer is drawn. Of a group, everything that is missing from what is seen in it. */
function undrawn(layer: Layer): string[] {
  const { blend, layers } = layer;
  if (layer.kind === 'adjustment') return [`the adjustment “${layer.name}”`];
  const own = [...layer.lacks, ...(blend.near && !blend.mix && !blend.whole ? [blend.name] : [])];
  if (!layers) return own;
  const seen = layers.filter((l) => l.shown);
  // By itself a group has nothing below it that its layers could mix with.
  const loose = blend === THROUGH ? seen.filter((l) => mixes(l) && !l.clipped).map((l) => `${l.blend.name} of “${l.name}”`) : [];
  return [...own, ...seen.flatMap(undrawn), ...loose];
}

/** The same for a picture that lies on the timeline, where there are fewer ways to mix. */
function lacking(layer: Layer): string[] {
  const { near, name, mode } = layer.blend;
  const instead = mode.replace(/(^|-)(.)/g, (_, dash: string, letter: string) => (dash ? ' ' : '') + letter.toUpperCase());
  return [...new Set([...(near ? [`${name} (${instead} instead)`] : []), ...undrawn(layer).filter((lack) => lack !== name)])];
}

function whyNot(layer: Layer, area: Rect): string | null {
  if (layer.kind === 'adjustment') return 'It changes the colours of what is below it and has no picture of its own.';
  const empty = !layer.layers && isEmpty(layer.rect) && !layer.colour;
  if (layer.kind === 'fill' && empty) return 'Only Photoshop can draw this gradient or pattern. Rasterize the layer there and save the file again.';
  if (layer.kind === 'shape' && empty) return 'The file only has its path. Rasterize the layer in Photoshop and save the file again.';
  if (layer.layers && isEmpty(area)) return layer.layers.some((l) => l.shown) ? 'Nothing in it can be a picture.' : 'There is nothing in it that is switched on.';
  if (empty) return 'It is empty.';
  return isEmpty(area) ? 'It lies outside of the design.' : null;
}

export function listLayers(psd: LayeredFile): LayersOfFile {
  const all = places(psd);
  const place = new Map(all.map((p) => [p.layer.id, p]));
  const info = (layer: Layer): LayerInfo => {
    const { shown, frame } = place.get(layer.id)!;
    const area = reach(layer, frame);
    const reason = whyNot(layer, area);
    return {
      id: layer.id, name: layer.name, kind: layer.kind, shown, opacity: layer.opacity, ...(mixes(layer) ? { blend: layer.blend.name } : {}),
      width: Math.max(0, area.right - area.left), height: Math.max(0, area.bottom - area.top), lacks: layer.kind === 'adjustment' ? [] : lacking(layer),
      ...(layer.filters ? { filters: layer.filters } : {}), ...(reason ? { reason } : {}),
      ...(layer.layers ? { layers: layer.layers.map(info).reverse() } : {}),
    };
  };
  const changing = all.filter((p) => p.shown && p.layer.kind === 'adjustment').map((p) => `“${p.layer.name}”`);
  return {
    width: psd.width, height: psd.height, layers: psd.layers.map(info).reverse(),
    notes: [
      ...(changing.length ? [`${changing.slice(0, 3).join(', ')}${changing.length > 3 ? ` and ${changing.length - 3} more` : ''} ${changing.length > 1 ? 'change' : 'changes'} the colours of layers in Photoshop. Their pictures come without that. To keep it, merge the layers in Photoshop first.`] : []),
      ...(psd.colours === 'cmyk' ? ['The file is made for print (CMYK), and its colours can only be turned into screen colours roughly. For exact ones choose Image > Mode > RGB Color in Photoshop and save it again.'] : []),
    ],
  };
}

/** Slashes would look like folders. */
const plain = (name: string): string => name.replace(/[\\/]+/g, '-');

export class LayerTaker {
  constructor(private readonly library: Library, private readonly intake: Intake, private readonly pool: Pool) {}

  list(projectId: string, assetId: string): Promise<LayersOfFile> {
    return this.reading(projectId, assetId, async (psd) => listLayers(psd));
  }

  /** A small picture for lists, or null when there is nothing to see. */
  small(projectId: string, assetId: string, id: number, signal?: AbortSignal): Promise<Buffer | null> {
    return this.pool.run(() => this.reading(projectId, assetId, (psd) => smallLayer(psd, find(psd, id), SMALL, signal)), { priority: PRIORITY.thumbs, ...(signal ? { signal } : {}) });
  }

  /** Makes one layer or group a picture of the project, in a folder with the name of the file. */
  take(projectId: string, assetId: string, id: number, signal?: AbortSignal): Promise<ImportResult> {
    return this.reading(projectId, assetId, async (psd, asset) => {
      const place = find(psd, id);
      const name = `${plain(place.layer.name)}.png`;
      const file = await this.intake.incoming(projectId);
      try {
        const area = await this.pool.run(() => writeLayer(psd, place, file, signal), { priority: PRIORITY.thumbs, ...(signal ? { signal } : {}) });
        if (!area) return { assets: [], bins: [], skipped: [{ name: place.layer.name, reason: 'Nothing of it can be seen in the design.' }] };
        const { frame } = place;
        const [width, height] = [frame.right - frame.left, frame.bottom - frame.top];
        return await this.intake.take(projectId, file, {
          name, binId: asset.binId, path: plain(asset.name.slice(0, -extname(asset.name).length || undefined)), ...(asset.rights ? { rights: asset.rights } : {}),
          layer: {
            fileId: asset.id, order: id, ...(place.groups.length ? { groups: place.groups } : {}), ...(place.board ? { board: place.board } : {}), aspect: width / height,
            area: { x: (area.left - frame.left) / width, y: (area.top - frame.top) / height, width: (area.right - area.left) / width, height: (area.bottom - area.top) / height },
            opacity: place.opacity, blend: place.blend.mode, ...(place.shown ? {} : { off: true }),
          },
        });
      } finally {
        await rm(file, { force: true });
      }
    });
  }

  private async reading<T>(projectId: string, assetId: string, use: (psd: LayeredFile, asset: Asset) => Promise<T>): Promise<T> {
    const record = await this.library.find(projectId, assetId);
    if (record.facts?.ext !== 'psd') throw new ServerError('invalid', `"${record.asset.name}" is not a Photoshop file.`, 'Only those have layers that can be taken apart.', 422);
    const path = this.library.path(projectId, record, 'original');
    if (!path) throw new ServerError('not_found', `"${record.asset.name}" is not there any more.`, 'It may have been moved. Import it again.', 404);
    const psd = await openLayers(path);
    try {
      return await use(psd, record.asset);
    } finally {
      await psd.close();
    }
  }
}

function find(psd: LayeredFile, id: number): Place {
  const place = places(psd).find((p) => p.layer.id === id);
  if (!place) throw new ServerError('not_found', 'This file has no such layer.', 'Open the list of its layers again.', 404);
  return place;
}
