/** The media library, bins and the brand kit. */
import { z } from 'zod';
import { EDITABLE_ASSET_FIELDS } from '../api';
import { followBrand } from '../captionLook';
import { CAPTION_PRESETS } from '../captions';
import { emptyBrand } from '../defaults';
import { fontsOf, ownFonts } from '../fonts';
import { recountWords } from '../heardAgain';
import { markInset } from '../pieces';
import { carryWords } from '../sameSound';
import { allClips, removeClip } from '../timeline';
import { LABEL_COLORS, type Asset, type Bin, type MediaRights, type TranscriptWord } from '../types';
import { clone } from '../util';
import { command, CommandError } from './define';
import { inset } from './pieces';
import { font, hex } from './schemas';
import { holdWords } from './seam';

export const role = z.enum(['product', 'cutout', 'logo', 'talking-head', 'broll', 'testimonial', 'screen-recording', 'voiceover', 'music', 'sfx', 'reference', 'export']);

export const libraryCommands = [
  command({
    name: 'add_assets', title: 'Import', group: 'library', ai: false, undoable: false,
    description: 'Registers media the server has received.',
    input: z.object({ assets: z.array(z.custom<Asset>((v) => typeof v === 'object' && v !== null && 'id' in v)), bins: z.array(z.custom<Bin>((v) => typeof v === 'object' && v !== null && 'id' in v)).default([]) }),
    run(ctx, input) {
      for (const bin of input.bins) ctx.project.bins[bin.id] ??= bin;
      for (const asset of input.assets) {
        const existing = ctx.project.assets[asset.id];
        // A person may already have renamed or tagged it while it was still importing.
        const edited = existing ? Object.fromEntries(EDITABLE_ASSET_FIELDS.filter((key) => existing[key] !== undefined).map((key) => [key, existing[key]])) : {};
        ctx.project.assets[asset.id] = { ...asset, ...edited };
      }
      return { added: input.assets.length };
    },
  }),

  command({
    name: 'patch_asset', title: 'Media updated', group: 'library', ai: false, undoable: false,
    description: 'Applies facts the server found out about a file.',
    input: z.object({ assetId: z.string(), fields: z.record(z.string(), z.unknown()) }),
    run(ctx, input) {
      const asset = ctx.project.assets[input.assetId];
      if (asset) Object.assign(asset, input.fields);
      const before = ctx.project.assets[asset?.ai?.sourceAssetIds?.[0] ?? ''];
      if (asset && before && input.fields.status === 'ready') carryWords(ctx.project, ctx.transcripts, before, asset);
      return { found: Boolean(asset) };
    },
  }),

  command({
    name: 'recount_words', title: 'Listened to again', group: 'library', ai: false, undoable: false,
    description: 'After a recording got another transcript, corrections and captions find their words in it, which are counted differently.',
    input: z.object({ assetId: z.string(), before: z.array(z.custom<TranscriptWord>((v) => typeof v === 'object' && v !== null && 'text' in v)) }),
    run(ctx, { assetId, before }) {
      recountWords(ctx.project, assetId, before, ctx.transcripts[assetId]?.words ?? []);
      return {};
    },
  }),

  command({
    name: 'drop_unmade_asset', title: 'Cancelled', group: 'library', ai: false, undoable: false,
    description: 'Takes out a file whose making was called off before there was anything of it. One that a clip uses stays.',
    input: z.object({ assetId: z.string() }),
    run(ctx, { assetId }) {
      const asset = ctx.project.assets[assetId];
      const used = Object.values(ctx.project.sequences).some((seq) => allClips(seq).some(({ clip }) => clip.assetId === assetId));
      const dropped = asset?.status === 'error' && !asset.duration && !asset.width && !used;
      if (dropped) delete ctx.project.assets[assetId];
      return { dropped };
    },
  }),

  command({
    name: 'set_asset', title: 'Edit media details', group: 'library',
    description: 'Labels media: name, what it is for (role), tags, a description of what it shows, favourite, a colour, its bin, where it came from and what it may be used for, whether it shows an AI-made person, or whether a picture is kept as a reference still. Good labels are what lets the ad builder pick the right shot.',
    input: z.object({ assetIds: z.array(z.string()).min(1), name: z.string().min(1).max(300).optional(), role: role.nullable().optional(), tags: z.array(z.string().max(60)).max(40).optional(), addTags: z.array(z.string().max(60)).max(40).optional(), description: z.string().max(4000).optional(), favorite: z.boolean().optional(), label: z.enum(LABEL_COLORS).nullable().optional().describe('A colour to sort by. The person decides what it stands for.'), binId: z.string().nullable().optional(),
      rights: z.object({ source: z.string().max(300), author: z.string().max(300).optional(), url: z.string().max(2000).optional(), license: z.string().max(300).optional(), limits: z.string().max(500).optional(), expires: z.iso.date().optional() }).nullable().optional(),
      syntheticPerson: z.boolean().optional().describe('True when it shows an AI-made person. Ads with one may have to say so.'),
      filmedFor: z.string().nullable().optional().describe('Id of the hook or beat this is a take of. The person can switch between the takes on its card.'),
      still: z.boolean().optional().describe('Keeps a picture among the reference stills, which the person lays over the preview to compare shots with. false takes it out again; it stays in the library.'),
      inset: inset.nullable().optional().describe('For a recording of a screen, a stream or a call with a small camera picture in it: where that picture is, without its border, as fractions of width and height from the top left. camera_and_screen and the clip layout "screen" use it.') }),
    run(ctx, input) {
      if (input.binId && !ctx.project.bins[input.binId]) throw new CommandError(`No bin "${input.binId}".`, `Bins: ${Object.values(ctx.project.bins).map((b) => `${b.id} (${b.name})`).join(', ') || 'none yet; use create_bin'}.`);
      for (const id of input.assetIds) {
        const asset = ctx.asset(id);
        if (input.name) asset.name = input.name;
        if (input.role === null) delete asset.role;
        else if (input.role) asset.role = input.role;
        if (input.tags) asset.tags = [...new Set(input.tags)];
        if (input.addTags) asset.tags = [...new Set([...asset.tags, ...input.addTags])];
        if (input.description !== undefined) asset.description = input.description;
        if (input.favorite !== undefined) asset.favorite = input.favorite;
        if (input.label === null) delete asset.label;
        else if (input.label) asset.label = input.label;
        if (input.binId !== undefined) asset.binId = input.binId;
        if (input.rights === null) delete asset.rights;
        else if (input.rights) asset.rights = Object.fromEntries(Object.entries(input.rights).filter(([, v]) => v !== undefined)) as unknown as MediaRights;
        if (input.syntheticPerson !== undefined) asset.syntheticPerson = input.syntheticPerson;
        if (input.filmedFor === null) delete asset.filmedFor;
        else if (input.filmedFor) asset.filmedFor = input.filmedFor;
        if (input.still === false) delete asset.still;
        else if (input.still) {
          if (asset.kind !== 'image') throw new CommandError(`"${asset.name}" is not a picture, so it cannot be a still.`, 'Keep a frame of it instead: put it on the timeline and save the frame there.');
          asset.still ??= {};
        }
        if (input.inset === null) delete asset.inset;
        else if (input.inset) {
          const settle = holdWords(ctx.project, ctx.seq);
          markInset(ctx.seq, ctx.editableTracks(), asset, input.inset);
          settle();
        }
      }
      return { changed: input.assetIds };
    },
  }),

  command({
    name: 'remove_assets', title: 'Remove media', group: 'library',
    description: 'Takes media out of the project. Refuses when it is used on a timeline unless removeClips is true: then those clips go too, looks are switched off, and text goes back to a built-in font.',
    input: z.object({ assetIds: z.array(z.string()).min(1), removeClips: z.boolean().default(false) }),
    run(ctx, input) {
      const ids = new Set(input.assetIds);
      const uses: string[] = [];
      const { assets } = ctx.project;
      const kept = fontsOf(Object.fromEntries(Object.entries(assets).filter(([id]) => !ids.has(id))));
      // A font can come in several files. It is only gone when none of them is left.
      const lost = new Set(ownFonts(assets).map((f) => f.family).filter((family) => !kept.some((f) => f.family === family)));
      const styled = (style: { font?: string } | undefined, where: string) => {
        if (!style?.font || !lost.has(style.font)) return;
        if (input.removeClips) style.font = 'Inter';
        else uses.push(where);
      };
      for (const seq of Object.values(ctx.project.sequences)) {
        for (const track of seq.tracks) {
          styled(track.captionStyle, `the captions of "${seq.name}"`);
          for (const clip of [...track.clips]) {
            const where = `${clip.name} in "${seq.name}"`;
            styled(clip.text?.style, where);
            styled(clip.caption?.style, where);
            styled(clip.card?.fields as { font?: string } | undefined, where);
            for (const [key, value] of Object.entries(clip.card?.fields ?? {})) {
              if (typeof value !== 'string' || !ids.has(value)) continue;
              if (input.removeClips) clip.card!.fields[key] = null;
              else uses.push(where);
            }
            if (clip.color?.lut && ids.has(clip.color.lut)) {
              if (input.removeClips) clip.color.lut = null;
              else uses.push(where);
            }
            if (!clip.assetId || !ids.has(clip.assetId)) continue;
            if (input.removeClips) {
              ctx.assertEditable(track);
              removeClip(track, clip.id);
            } else uses.push(where);
          }
        }
      }
      if (uses.length) throw new CommandError(`Still used ${uses.length} time${uses.length > 1 ? 's' : ''}: ${uses.slice(0, 3).join(', ')}${uses.length > 3 ? ', …' : ''}.`, 'Remove those clips first, or set removeClips.');
      const { brand, ad, clip: clips } = ctx.project;
      for (const id of ids) {
        ctx.asset(id);
        delete ctx.project.assets[id];
      }
      if (brand.logoAssetId && ids.has(brand.logoAssetId)) brand.logoAssetId = null;
      if (brand.show?.artAssetId && ids.has(brand.show.artAssetId)) brand.show.artAssetId = null;
      for (const key of ['headingFont', 'bodyFont'] as const) if (lost.has(brand[key])) brand[key] = emptyBrand()[key];
      for (const { captionStyle } of [brand, ad, clips.recipe]) if (captionStyle && lost.has(captionStyle.font)) captionStyle.font = 'Inter';
      if (ad.musicAssetId && ids.has(ad.musicAssetId)) ad.musicAssetId = null;
      ad.product.imageAssetIds = ad.product.imageAssetIds.filter((id) => !ids.has(id));
      for (const item of [...ad.hooks, ...ad.scripts.flatMap((s) => s.beats)]) {
        if (item.assetId && ids.has(item.assetId)) item.assetId = null;
        if (item.voAssetId && ids.has(item.voAssetId)) item.voAssetId = null;
      }
      if (clips.sourceAssetId && ids.has(clips.sourceAssetId)) clips.sourceAssetId = null;
      if (clips.recipe.backdropAssetId && ids.has(clips.recipe.backdropAssetId)) clips.recipe.backdropAssetId = null;
      if (clips.recipe.musicAssetId && ids.has(clips.recipe.musicAssetId)) clips.recipe.musicAssetId = null;
      clips.candidates = clips.candidates.filter((c) => !ids.has(c.assetId));
      return { removed: input.assetIds };
    },
  }),

  command({
    name: 'create_bin', title: 'New bin', group: 'library',
    description: 'Creates a folder in the media library, to organize files. set_asset puts them into it.',
    input: z.object({ name: z.string().min(1).max(120), parentId: z.string().nullable().default(null) }),
    run(ctx, input) {
      const bin = { id: ctx.newId('bin'), name: input.name, parentId: input.parentId };
      ctx.project.bins[bin.id] = bin;
      return { binId: bin.id };
    },
  }),

  command({
    name: 'set_bin', title: 'Edit bin', group: 'library',
    description: 'Renames a bin or moves it inside another.',
    input: z.object({ binId: z.string(), name: z.string().min(1).max(120).optional(), parentId: z.string().nullable().optional() }),
    run(ctx, input) {
      const bin = ctx.project.bins[input.binId];
      if (!bin) throw new CommandError(`No bin "${input.binId}".`);
      if (input.name) bin.name = input.name;
      if (input.parentId !== undefined) {
        for (let p = input.parentId; p; p = ctx.project.bins[p]?.parentId ?? null) if (p === bin.id) throw new CommandError('A bin cannot be placed inside itself.');
        bin.parentId = input.parentId;
      }
      return { binId: bin.id };
    },
  }),

  command({
    name: 'remove_bin', title: 'Remove bin', group: 'library',
    description: 'Removes a bin. Its media and sub-bins move up one level.',
    input: z.object({ binId: z.string() }),
    run(ctx, input) {
      const bin = ctx.project.bins[input.binId];
      if (!bin) throw new CommandError(`No bin "${input.binId}".`);
      for (const other of Object.values(ctx.project.bins)) if (other.parentId === bin.id) other.parentId = bin.parentId;
      for (const asset of Object.values(ctx.project.assets)) if (asset.binId === bin.id) asset.binId = bin.parentId;
      delete ctx.project.bins[bin.id];
      return { ok: true };
    },
  }),

  command({
    name: 'set_brand', title: 'Brand kit', group: 'library',
    description: 'Changes the brand kit: name, logo, colours, fonts, tone of voice, words to avoid, spellings, website, default caption style and voice, and their podcast with its name and cover. colors are [text, background, accent]. What is made from now on takes its colours and type from it: titles, end cards, and the captions and headlines of new clips and ads.',
    input: z.object({
      name: z.string().max(200), logoAssetId: z.string().nullable(), colors: z.array(hex).min(1).max(8), headingFont: font, bodyFont: font,
      headingWeight: z.number().int().min(100).max(900).nullable().describe('How heavy headings are: 400 is regular, 600 semibold, 700 bold, 900 black. null: each style as it is meant.'),
      tone: z.string().max(4000), avoid: z.array(z.string().max(200)).max(100),
      spellings: z.array(z.object({ heard: z.string().min(1).max(200), write: z.string().min(1).max(200) })).max(300).describe('Names the transcriber gets wrong and how to write them. Replaces the whole list.'),
      website: z.string().max(500), captionPreset: z.enum(CAPTION_PRESETS.map((p) => p.id) as [string, ...string[]]), voiceId: z.string().nullable(),
      show: z.object({ name: z.string().max(200), by: z.string().max(200), artAssetId: z.string().nullable().describe('A square picture.') }).partial().nullable().describe('Their podcast: its name, who makes it, its cover. It goes into the sound file of every episode. null: they have none.'),
    }).partial(),
    run(ctx, { show, headingWeight, ...input }) {
      const was = clone(ctx.project.brand);
      if (headingWeight) ctx.project.brand.headingWeight = headingWeight;
      else if (headingWeight === null) delete ctx.project.brand.headingWeight;
      if (show?.artAssetId) ctx.asset(show.artAssetId);
      if (show) ctx.project.brand.show = { name: '', by: '', artAssetId: null, ...ctx.project.brand.show, ...show };
      if (show === null || Object.values(ctx.project.brand.show ?? {}).every((value) => !value)) delete ctx.project.brand.show;
      if (input.logoAssetId) ctx.asset(input.logoAssetId).role = 'logo';
      for (const key of ['headingFont', 'bodyFont'] as const) if (input[key]) input[key] = ctx.font(input[key]);
      for (const [key, value] of Object.entries(input)) if (value !== undefined) (ctx.project.brand as unknown as Record<string, unknown>)[key] = value;
      if (input.captionPreset) delete ctx.project.brand.captionStyle;
      followBrand(ctx.project, was);
      return { ok: true };
    },
  }),

  command({
    name: 'rename_project', title: 'Rename project', group: 'library',
    description: 'Gives the project a new name.',
    input: z.object({ name: z.string().min(1).max(200) }),
    run(ctx, input) {
      ctx.project.name = input.name;
      return { name: input.name };
    },
  }),
];
