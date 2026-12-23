/** Tools for files from designers: what layers a Photoshop file has, and its layers as pictures. */
import type { Asset, LayerInfo } from '@cutroom/core';
import { z } from 'zod';
import { aboutLayer, begin, chosen, rowsOf } from '../../editor/panels/media/layers/plan';
import { hasLayers, takeLayers } from '../../editor/panels/media/layers/work';
import { api, ApiFailure } from '../../lib/api';
import { plural } from '../../lib/format';
import { getProject } from '../../state/project';
import { material } from '../claude';
import { id, short, tool } from './tool';

function layered(assetId: string): Asset {
  const { assets } = getProject();
  const file = assets[assetId];
  if (file && hasLayers(file)) return file;
  const others = Object.values(assets).filter(hasLayers).map((a) => `${a.id} "${a.name}"`);
  throw new ApiFailure('invalid', file ? `"${file.name}" is not a Photoshop file, so it has no layers.` : `There is no media "${assetId}".`, others.length ? `Photoshop files here: ${others.join(', ')}.` : 'There is no Photoshop file in the library.', 422);
}

const line = ({ layer, depth }: { layer: LayerInfo; depth: number }): string =>
  `${'  '.repeat(depth)}- ${layer.id} "${layer.name}": ${[aboutLayer(layer), layer.lacks.length && `the picture will be without ${layer.lacks.join(', ')}`, layer.reason && `cannot be a picture: ${layer.reason}`].filter(Boolean).join('; ')}`;

const nameOf = (assetId: string): string => short(getProject().assets[assetId]?.name ?? assetId, 36);

export const layerTools = [
  tool({
    name: 'get_layers',
    description: 'Lists the layers and groups of a Photoshop file (PSD or PSB) in the library, from the top down, with a number for each, what kind it is, whether it is hidden, and what a picture of it cannot have (effects, adjustment layers). Free. Use it before take_layers.',
    input: z.object({ assetId: id }),
    title: ({ assetId }) => `Reading the layers of "${nameOf(assetId)}"`,
    async run({ assetId }, { signal }) {
      const file = layered(assetId);
      const { layers, width, height, notes } = await api.layers(getProject().id, file.id, signal);
      if (!layers.length) return 'This file was saved without layers. It is one picture, which is in the library already. remove_background can cut out what is on it.';
      const rows = rowsOf(layers, begin({ layers }, 'layer').open);
      return material(`layers of ${file.name}`, [`${width}x${height}, ${plural(rows.length, 'layer')}, from the top down:`, ...rows.map(line), ...notes].join('\n'));
    },
  }),

  tool({
    name: 'take_layers',
    changes: true,
    description: 'Takes layers out of a Photoshop file (PSD or PSB): each becomes a PNG with transparency, cut to what is visible, in a folder named after the file. Free. The number of a group gives the whole group as one picture. For the product alone, take only its layer or group. To rebuild the design on the timeline, so that every part can be animated, take everything and give the ids to place_layers; for one part by itself use add_clip.',
    input: z.object({
      assetId: id,
      layers: z.array(z.number().int().positive()).min(1).max(300).optional().describe('Numbers from get_layers. Left out: everything that is visible.'),
      each: z.enum(['layer', 'group']).default('group').describe('Without "layers": every layer as a picture of its own, or every group as one picture.'),
    }),
    title: ({ assetId, layers }) => `Taking ${layers ? plural(layers.length, 'layer') : 'the layers'} out of "${nameOf(assetId)}"`,
    async run({ assetId, layers, each }, { signal }) {
      const file = layered(assetId);
      const found = await api.layers(getProject().id, file.id, signal);
      const wanted = layers ?? chosen(found.layers, begin(found, each));
      if (!wanted.length) return 'Nothing in this file is visible. Give the numbers of the layers you want.';
      const { assetIds, skipped } = await takeLayers(file, [...new Set(wanted)], { signal });
      const { assets } = getProject();
      return material('pictures of layers', [
        `${plural(assetIds.length, 'picture')}:`, ...assetIds.map((a) => `- ${a} "${assets[a]!.name}", ${assets[a]!.width}x${assets[a]!.height}${assets[a]!.layer?.off ? ', hidden in the file' : ''}`),
        ...skipped.map((s) => `Left out: "${s.name}". ${s.reason}`),
      ].join('\n'));
    },
  }),
];
