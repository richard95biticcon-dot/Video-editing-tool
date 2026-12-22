/** Puts the pictures that were taken out of a layered file together again. */
import { z } from 'zod';
import { isKeptClosed, mainTrack } from '../closed';
import { fitSize, type Size } from '../layout';
import { clipEnd, insertClip, isFree } from '../timeline';
import type { Asset, LayerPlace } from '../types';
import { command, CommandError, type CommandContext } from './define';
import { clipFromAsset } from './edit';
import { at } from './schemas';

type Taken = Asset & { layer: LayerPlace };

/** More tracks than this are hard to work with. */
const MANY = 12;

/** Where the picture of a layer lies when the whole design is fitted into the frame. */
export function inFrame({ area, aspect }: LayerPlace, picture: Size, frame: Size, fit: 'contain' | 'cover'): { x: number; y: number; scale: number } {
  const design = fitSize(fit, { width: aspect, height: 1 }, frame);
  return {
    x: ((area.x + area.width / 2 - 0.5) * design.width) / frame.width,
    y: ((area.y + area.height / 2 - 0.5) * design.height) / frame.height,
    scale: (area.width * design.width) / fitSize('contain', picture, frame).width,
  };
}

/** The designs the pictures belong to, each from the bottom up. */
function designs(pictures: readonly Taken[]): Taken[][] {
  const all = new Map<string, Taken[]>();
  for (const picture of [...pictures].sort((a, b) => a.layer.order - b.layer.order)) {
    const key = `${picture.layer.fileId} ${picture.layer.board ?? ''}`;
    all.set(key, [...(all.get(key) ?? []), picture]);
  }
  return [...all.values()];
}

/** Lays one design over what is there at that time, and under the titles. Every layer gets a track with its name. */
function stack(ctx: CommandContext, layers: readonly Taken[], start: number, input: { duration: number; fit: 'contain' | 'cover' }): string[] {
  const { seq } = ctx;
  const end = start + Math.max(1, ctx.frames(input.duration));
  const linkId = layers.length > 1 ? ctx.newId('lnk') : undefined;
  // What nobody could see in the file stays off, unless it is all that was asked for.
  const allOff = layers.every((l) => l.layer.off);
  let row = seq.tracks.findLastIndex((t) => t.kind === 'video' && t.role !== 'captions' && t.role !== 'overlay' && !isFree(t, start, end));
  const main = seq.tracks.findIndex((t) => t.role === 'main' && ctx.canEdit(t));
  return layers.map((asset) => {
    const { layer } = asset;
    const name = asset.name.replace(/\.png$/i, '');
    if (row < 0 && main >= 0) row = main;
    else {
      const own = seq.tracks.findIndex((t, i) => i > row && t.kind === 'video' && !t.role && t.name === name && ctx.canEdit(t) && isFree(t, start, end));
      row = own < 0 ? row + 1 : own;
      if (own < 0) seq.tracks.splice(row, 0, ctx.newTrack('video', { name, height: 36 }));
    }
    const clip = clipFromAsset(ctx, asset, start, { from: 0, seconds: input.duration });
    Object.assign(clip, { name, fit: 'contain', opacity: layer.opacity, blend: layer.blend, enabled: allOff || !layer.off }, linkId && { linkId });
    Object.assign(clip.transform, inFrame(layer, asset, seq, input.fit));
    insertClip(seq.tracks[row]!, clip);
    return clip.id;
  });
}

export const layerCommands = [
  command({
    name: 'place_layers', title: 'Put layers on the timeline', group: 'edit',
    description: 'Puts pictures that were taken out of a layered design (a Photoshop file) on the timeline as they lie in the design: each at its place and in its order, on a track of its own with its name, linked so that they move together. The whole design is fitted into the frame. Use it for every picture that is marked "layer of" a file in the library, instead of add_clip, which would centre each one. Afterwards every layer is an ordinary clip that can be animated, swapped or removed.',
    input: z.object({
      assetIds: z.array(z.string()).min(1).max(300).describe('Pictures that take_layers made. Of designs on several artboards each one follows the other.'),
      at,
      duration: z.number().min(0.1).max(600).default(5).describe('Seconds.'),
      fit: z.enum(['contain', 'cover']).default('contain').describe('contain shows the whole design; cover fills the frame and cuts off what reaches out.'),
    }),
    run(ctx, input) {
      const { seq } = ctx;
      const chosen = [...new Set(input.assetIds)].map((id) => ctx.asset(id));
      const pictures = chosen.filter((a): a is Taken => Boolean(a.layer));
      if (!pictures.length) throw new CommandError(`"${chosen[0]!.name}" was not taken out of a layered file, so nothing says where it belongs.`, 'Take a Photoshop file apart first, or place the picture by itself.');
      if (pictures.length < chosen.length) ctx.note(`${chosen.length - pictures.length} of them did not come out of a layered file and were left out.`);
      const single = pictures.filter((p) => !pictures.some((q) => q.layer.fileId === p.layer.fileId && q.layer.groups?.includes(p.layer.order)));
      if (single.length < pictures.length) ctx.note('Groups were left out where their own layers are there as well. Otherwise the same thing would be seen twice.');
      const all = designs(single);
      const length = Math.max(1, ctx.frames(input.duration));
      let start = ctx.frames(input.at);
      const main = mainTrack(seq);
      const begins = main?.clips.length ? clipEnd(main.clips.at(-1)!) : 0;
      if (main && isKeptClosed(seq, main) && start > begins) start = begins;
      const made = all.map((layers, i) => ({ start: ctx.seconds(start + i * length), clipIds: stack(ctx, layers, start + i * length, input) }));
      if (all.length > 1) ctx.note(`They come from ${all.length} designs, which follow each other.`);
      const tracks = Math.max(...all.map((l) => l.length));
      if (tracks > MANY) ctx.note(`They take ${tracks} tracks. With each group as one picture there would be fewer.`);
      // A person has seen the shape of it and said how it should fit.
      const whole = ctx.actor === 'ai' && single.find(({ layer: { area } }) => area.width > 0.98 && area.height > 0.98);
      if (whole && input.fit === 'contain' && Math.abs(whole.layer.aspect / (seq.width / seq.height) - 1) > 0.02) ctx.note('The design has another shape than the video, so it does not fill the frame. fit "cover" does, and loses what reaches out of it.');
      return { clipIds: made.flatMap((m) => m.clipIds), start: ctx.seconds(start), end: ctx.seconds(start + all.length * length), designs: made };
    },
  }),
];
