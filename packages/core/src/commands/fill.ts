/** One timeline per row of a table: ads for every product, city or person, from one original. */
import { z } from 'zod';
import { retimeWords, wordsText } from '../captions';
import { changeCard, rewriteCard } from '../cards';
import { colorNamed, fieldKey, fieldsOf, isPainted, pictureLike, pictureNamed, readRow, spokenValues, writeLines, writeRow } from '../fill';
import { picturesOn } from '../readyScenes';
import { allClips, findClip } from '../timeline';
import type { Clip, Sequence } from '../types';
import { freeName } from '../versions';
import { command, CommandError, invoke, type CommandContext } from './define';
import { editCommands } from './edit';
import { rewriteScene, swapOnScene } from './readyScenes';
import { insideOf } from './scenes';
import { clipIds } from './schemas';
import { inkTitles, paintCard, readableTitles, watchSeats } from './stage';
import { addCopy, copySequence } from './structure';

/** More than this at once is a mistake more often than a wish. */
const MOST = 60;

const replaceMedia = editCommands.find((c) => c.name === 'replace_media') as Extract<(typeof editCommands)[number], { name: 'replace_media' }>;

/** Writes a row into a clip. Returns the fields it needed and did not get. */
function writeClip(clip: Clip, row: ReadonlyMap<string, string>): string[] {
  const missing: string[] = [];
  const write = (text: string): string => {
    const done = writeRow(text, row);
    missing.push(...done.missing);
    return done.text;
  };
  if (clip.text) {
    const { pattern, ...own } = clip.text;
    const text = write(pattern ?? own.text);
    if (pattern !== undefined || text !== own.text) Object.assign(clip, { name: text.replace(/\*/g, '').replace(/\s+/g, ' ').slice(0, 60), text: { ...own, text } });
  }
  if (clip.caption) {
    const [before, text] = [wordsText(clip.caption.words), write(wordsText(clip.caption.words))];
    if (text !== before) Object.assign(clip, { name: text, caption: { ...clip.caption, words: retimeWords(clip.caption.words, text) } });
  }
  if (clip.card) changeCard(clip, (card) => rewriteCard(card, write));
  return missing;
}

/** Writes a row onto a scene. A text that needs what the row does not have goes, and the rest stays. Returns what is missing when nothing would be left. */
function writeScene(ctx: CommandContext, clip: Clip, row: ReadonlyMap<string, string>, lacks: (missing: string[], what: string) => void): string[] {
  const gone: { was: string; missing: string[] }[] = [];
  const left = rewriteScene(ctx, clip, (was) => {
    const { text, missing } = writeRow(was, row);
    if (missing.length) gone.push({ was, missing });
    return missing.length ? '' : text;
  });
  if (!left) return gone.flatMap((g) => g.missing);
  for (const { was, missing } of gone) lacks(missing, `"${was}" is left out of "${clip.name}"`);
  return [];
}

/** Puts a row into a copy that is part of the project. Returns what could not be filled in, in words. */
export function fillSequence(ctx: CommandContext, seq: Sequence, values: Readonly<Record<string, string>>): string[] {
  const row = readRow(values);
  const gaps: string[] = [];
  const lacks = (missing: string[], what: string) => gaps.push(`has no ${[...new Set(missing)].join(' and no ')}, so ${what}`);
  // A lock keeps the original from being changed. This is a copy that is still being made.
  const locks = seq.tracks.map(({ locked, aiLocked }) => ({ locked, aiLocked }));
  const open = ctx.project.activeSequenceId;
  ctx.project.activeSequenceId = seq.id;
  const settle = watchSeats(ctx, seq);
  for (const track of seq.tracks) {
    Object.assign(track, { locked: false, aiLocked: false });
    track.clips = track.clips.filter((clip) => {
      const was = clip.name;
      const missing = clip.sequenceId ? writeScene(ctx, clip, row, lacks) : writeClip(clip, row);
      // Half a sentence is worse than none.
      if (missing.length) lacks(missing, `"${was}" is left out`);
      return !missing.length;
    });
  }
  const marked = (clip: Clip) => picturesOn(ctx.project, clip).filter((c) => c.column);
  const pictures = seq.tracks.flatMap((t) => t.clips).filter((c) => marked(c).length).flatMap((clip) => {
    const scene = clip.sequenceId ? insideOf(ctx, clip) : null;
    return marked(clip).map((piece) => ({ clip, scene, piece, column: piece.column! }));
  });
  for (const { clip, scene, piece, column } of pictures) {
    const { assets } = ctx.project;
    const value = row.get(fieldKey(column)) ?? '';
    const [shown, named] = [assets[piece.assetId ?? ''], pictureNamed(assets, value)];
    const asset = named && pictureLike(assets, shown, named);
    if (asset && shown?.hasAlpha && !asset.hasAlpha) gaps.push(`shows "${asset.name}" with its background, because nobody has cut it out yet`);
    if (!value) lacks([column], 'the picture of the original stays');
    else if (!asset) throw new CommandError(`There is no picture "${value}" in the library.`, 'Add it first, or leave the cell empty to keep the picture of the original. The file behind a web address has to be in the library too, see import_from_web.');
    else if (scene) swapOnScene(ctx, clip, scene, findClip(scene, piece.id)!.clip, asset);
    else {
      // The other versions are of the picture of the original.
      delete clip.takes;
      invoke(ctx, replaceMedia, { clipIds: [clip.id], assetId: asset.id });
    }
  }
  const painted = seq.tracks.flatMap((t) => t.clips).filter((clip) => clip.column && isPainted(clip));
  const clear = painted.length ? readableTitles(ctx) : new Set<string>();
  for (const clip of painted) {
    const value = row.get(fieldKey(clip.column!)) ?? '';
    const color = colorNamed(value);
    if (!value) lacks([clip.column!], 'the colour of the original stays');
    else if (!color) throw new CommandError(`"${value}" is not a colour.`, 'Write it like #c9973f, or leave the cell empty to keep the colour of the original.');
    else if (clip.shape) clip.shape.fill = color;
    else paintCard(clip, color);
  }
  settle();
  // A row may bring the very colour that the words on the card are written in.
  if (clear.size) for (const id of readableTitles(ctx)) clear.delete(id);
  if (clear.size) inkTitles(ctx, clear);
  for (const post of Object.values(seq.posts ?? {})) {
    for (const key of ['title', 'text'] as const) {
      const { text, missing } = writeLines(post[key], row);
      post[key] = text;
      if (missing.length) lacks(missing, 'the text for the post is shorter');
    }
  }
  ctx.project.activeSequenceId = open;
  seq.tracks.forEach((track, i) => Object.assign(track, locks[i]));
  seq.row = { ...values };
  return [...new Set(gaps)];
}

export const fillCommands = [
  command({
    name: 'set_column', title: 'Picture or colour from a table', group: 'clip',
    description: 'Marks what fill_table changes for each row, by the name of a column. For pictures and videos that is the column with the file names, for colour cards and shapes one with colours such as #c9973f. In the place of a picture without a background goes the cut-out of the new one, once there is one. The clip of a scene stands for the pictures on it. null takes the mark off. Texts get theirs with set_text, as pattern.',
    input: z.object({ clipIds, column: z.string().trim().min(1).max(60).nullable() }),
    run(ctx, input) {
      const at = (id: string, clip: Clip) => picturesOn(ctx.project, clip).some((piece) => piece.id === id);
      for (const id of input.clipIds) {
        // One piece of a scene is found through the clip that lies on the timeline.
        const on = allClips(ctx.seq).find(({ clip }) => clip.id !== id && at(id, clip))?.clip.id;
        const { clip } = ctx.clip(on ?? id);
        const pieces = isPainted(clip) ? [clip] : picturesOn(ctx.project, clip).filter((piece) => !on || piece.id === id);
        if (!pieces.length) throw new CommandError(`"${clip.name}" is not a picture or video.`, clip.text ? 'Give the text a pattern instead, e.g. "Only {price}", with set_text.' : 'Choose a clip that shows a picture or a colour.');
        for (const piece of pieces) {
          if (input.column === null) delete piece.column;
          else piece.column = input.column;
        }
      }
      return { changed: input.clipIds };
    },
  }),

  command({
    name: 'fill_table', title: 'Fill from a table', group: 'sequence',
    description: 'Makes one copy of a timeline for every row of a table: an ad for each product, price, city or person. First say with set_text what the texts become, with fields in curly brackets: pattern "Only {price}" where the original goes on showing "Only $79". Mark the pictures and colours that change with set_column. What is spoken stays the same in all of them. The original stays as it is, and update_versions brings later changes of it into the copies.',
    input: z.object({
      sequenceId: z.string().optional().describe('The original. Left out: the open one.'),
      rows: z.array(z.record(z.string().max(200), z.union([z.string().max(5000), z.number()]))).min(1).describe('The rows by the names of their columns, e.g. { "Name": "Halden 28", "Price": "$79", "Photo": "halden-28.jpg" }. At most 60. A picture is a media id or a file name in the library.'),
      columns: z.record(z.string(), z.string()).optional().describe('For fields whose column has another name: { "name": "Product title" }. "" for a field that is left empty on purpose.'),
      name: z.string().trim().min(1).max(200).optional().describe('What the copies are called, e.g. "{name} 9:16". Left out: the name of the original and the first text.'),
    }),
    run(ctx, input) {
      const source = ctx.sequence(input.sequenceId);
      const fields = fieldsOf(source, ctx.project);
      if (!fields.length) throw new CommandError(`Nothing in "${source.name}" can be filled in.`, 'Write a field into one of its texts, such as "Only {price}", or mark a picture with set_column.');
      if (input.rows.length > MOST) throw new CommandError(`That would make ${input.rows.length} timelines at once.`, `Take ${MOST} rows or fewer, and the rest in a second go.`);
      const headers = [...new Set(input.rows.flatMap((row) => Object.keys(row)))];
      const chosen = new Map(Object.entries(input.columns ?? {}).map(([field, column]) => [fieldKey(field), column]));
      const columns = fields.map((field) => {
        const wanted = chosen.get(fieldKey(field.name));
        if (wanted === '') return null;
        const column = headers.find((h) => h === wanted) ?? headers.find((h) => fieldKey(h) === fieldKey(wanted ?? field.name));
        if (column === undefined) throw new CommandError(`There is no column for {${field.name}}.`, `The columns are ${headers.map((h) => `"${h}"`).join(', ')}. Say which one it is in \`columns\`, or give "" to leave it out.`);
        return column;
      });
      const label = input.name ?? (/\{[^{}]+\}/.test(source.name) ? source.name : `${source.name} · {${(fields.find((f) => f.kind === 'text') ?? fields[0]!).name}}`);
      const made = input.rows.flatMap((cells, i) => {
        const row = Object.fromEntries(Object.entries(cells).map(([key, value]) => [key, String(value).trim()]));
        const values = Object.fromEntries(fields.map((field, n) => [field.name, (columns[n] && row[columns[n]]) || '']));
        if (!Object.values(values).some(Boolean)) {
          ctx.note(`Row ${i + 1} has nothing that goes into this one, so it was left out.`);
          return [];
        }
        const copy = copySequence(source, ctx.newId, ctx.now);
        // The name may use columns that nothing in the picture needs.
        copy.name = freeName(ctx.project, writeRow(label, readRow({ ...row, ...values })).text.replace(/\s+/g, ' ').trim().slice(0, 180) || `${source.name} ${i + 1}`);
        addCopy(ctx, source, copy);
        let gaps: string[];
        try {
          gaps = fillSequence(ctx, ctx.project.sequences[copy.id]!, values);
        } catch (error) {
          throw error instanceof CommandError ? new CommandError(`Row ${i + 1}: ${error.message}`, error.hint) : error;
        }
        for (const gap of gaps) ctx.note(`Row ${i + 1} ${gap}.`);
        return [{ sequenceId: copy.id, name: copy.name, ...(gaps.length ? { gaps } : {}) }];
      });
      if (!made.length) throw new CommandError('No row of the table has anything that goes into this one.', `It needs values for ${fields.map((f) => `{${f.name}}`).join(', ')}.`);
      const said = spokenValues(source).map((value) => `"${value}"`).join(' and ');
      if (said) ctx.note(`The voice says ${said} in ${made.length > 1 ? 'all of them' : 'it too'}. Give that line another voice there, or take it out.`);
      return { sequences: made };
    },
  }),
];
