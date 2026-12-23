/** Tools for timelines of other programs, and for files that are not where they were. */
import { matchMedia, readTimelines, timelineFolder, wantedFor, type ForeignMedia, type ForeignTimelines, type OpenedTimelines, type Project, type TimelineFile } from '@cutroom/core';
import { z } from 'zod';
import { inFolder, linkFiles, putInPlace, usable, whereTheyWere } from '../../foreign/finding';
import { anotherCut, factsOf, inputOf, NOT_LOOKED_AT, outcomeOf, placesOf, RATES } from '../../foreign/outcome';
import { missingFiles } from '../../foreign/store';
import { api, ApiFailure } from '../../lib/api';
import { plural } from '../../lib/format';
import { getProject, importAssets } from '../../state/project';
import { material } from '../claude';
import { short, tool } from './tool';

/** Also the folders that Final Cut and others write in the place of a file. */
const OPENS = /\.(xml|xmeml|fcpxmld?|otio|otiod|edl)$/i;
const LISTED = 40;
const some = (lines: string[]): string[] => [...lines.slice(0, LISTED), ...(lines.length > LISTED ? [`… and ${(lines.length - LISTED).toLocaleString('en')} more`] : [])];
const part = (title: string, lines: string[]): string => (lines.length ? `${title}\n${some(lines.map((line) => `- ${line}`)).join('\n')}` : '');
const was = ({ name, path }: { name: string; path?: string | undefined }): string => (path ? `"${name}", which was at ${path}` : `"${name}"`);

async function fetchTimeline(path: string): Promise<TimelineFile> {
  if (!OPENS.test(path.trim().replace(/["']$/, ''))) throw new ApiFailure('unsupported', `"${path}" is no timeline of another program.`, 'Those end in .xml, .fcpxml, .otio or .edl. Media comes in with import_files. A project of Premiere or Resolve itself cannot be read: the person exports the timeline there as XML.', 415);
  const { assets, bins, skipped, timelines: [file] = [] } = await api.linkPath(getProject().id, path);
  // Some of these folders hold their media as well.
  importAssets(assets, bins);
  if (!file) throw new ApiFailure('unsupported', `There is no timeline that can be opened in ${path}.`, skipped[0]?.reason, 415);
  return file;
}

/** Ids of the timelines with these names. */
function chosenIn({ sequences }: ForeignTimelines, names: string[] | undefined): string[] | undefined {
  if (!names) return undefined;
  const same = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();
  const unknown = names.find((name) => !sequences.some((s) => same(s.name, name)));
  if (unknown !== undefined) throw new ApiFailure('not_found', `There is no timeline "${unknown}" in this file.`, material('timelines in the file', sequences.map((s) => s.name).join('\n')), 404);
  return sequences.filter((s) => names.some((name) => same(s.name, name))).map((s) => s.id);
}

/** Where these files are on this computer: at their old places, and in a folder. */
async function lookFor(wanted: ForeignMedia[], folder: string | undefined): Promise<{ there: Record<string, string>; cutShort: boolean }> {
  const there = await whereTheyWere(wanted);
  const left = wanted.filter((m) => !there[m.key]);
  if (!folder || !left.length) return { there, cutShort: false };
  const inside = await inFolder(left, folder);
  return { there: { ...there, ...inside.there }, cutShort: inside.cutShort };
}
const PART = 'There is so much in this folder that only a part of it was looked through. Ask for the folder inside it that the files are in.';

/** Whether one of the timelines here comes back with it, and how much of that one was changed. */
function changedIn(before: Project, sequenceIds: string[]): string {
  const after = getProject();
  const found = anotherCut(before, { after, made: sequenceIds.map((id) => after.sequences[id]!) });
  if (!found) return '';
  const { of, seq, differences: { length } } = found;
  return `${seq.id} is another cut of the sequence ${of.id} "${short(of.name)}", ${length ? `with ${plural(length, 'change')}. compare_versions with ${of.id} lists them` : 'and nothing is different'}.`;
}

function report({ guessedFps }: ForeignTimelines, file: TimelineFile, { sequenceIds, media, lost }: OpenedTimelines, failed: Record<string, string>, cutShort: boolean, before: Project): string {
  const { sequences, activeSequenceId } = getProject();
  const [missing, doubtful] = [media.filter((m) => m.missing), media.filter((m) => m.doubt)];
  return [
    `Opened as ${plural(sequenceIds.length, 'new timeline')}, in one step that can be undone. ${plural(media.length, 'file')}, ${missing.length ? `${missing.length} of them missing: their clips keep their places` : 'none of them missing'}.`,
    guessedFps ? `The file does not name its frame rate, so ${sequences[sequenceIds[0]!]!.fps} was taken. Ask the person what the timeline had. With another rate every cut is in a wrong place: undo this, and open it again with fps.` : '',
    changedIn(before, sequenceIds),
    material(`timeline ${file.name}`, [
      part('Timelines', sequenceIds.map((id) => `${id} "${sequences[id]!.name}": ${factsOf(sequences[id]!)}${id === activeSequenceId ? ' (open now)' : ''}`)),
      part('Missing files', missing.map((m) => `${m.assetId} ${was(m)}${failed[m.key] ? `. It is there, but: ${failed[m.key]}` : ''}`)),
      part('Files to look at', doubtful.map((m) => `${m.assetId} "${m.name}": ${m.doubt}`)),
      part('Left out or different here', lost.map((l) => [`${l.what}: ${l.now}`, placesOf(l)].filter(Boolean).join('. '))),
    ].filter(Boolean).join('\n')),
    cutShort ? PART : '',
    NOT_LOOKED_AT,
  ].filter(Boolean).join('\n');
}

export const foreignTools = [
  tool({
    name: 'open_timeline_file',
    changes: true,
    description:
      'Opens a timeline that another program wrote, from a file on this computer: XML from Premiere Pro, DaVinci Resolve or Final Cut Pro 7 (.xml), Final Cut Pro (.fcpxml), OpenTimelineIO (.otio) or an EDL (.edl). It becomes a new timeline with its tracks, cuts, speeds, places, sizes, levels, crossfades, markers and titles, and nothing that is in the project is changed. The files it needs are looked for in the library, where the other program had them, and in `folder`; those on this computer stay where they are and are only read. Clips whose files are missing keep their places, and find_missing_files finds these files later. The answer lists what could not be carried over: tell the person what matters of it, and never say that everything is as it was. When it is a timeline of this project that somebody worked on in another program, the answer says how much they changed.',
    input: z.object({
      path: z.string().min(1).max(4000).describe('Full path of the file, e.g. "/Users/kim/Desktop/Launch.xml".'),
      folder: z.string().min(1).max(4000).optional().describe('Full path of a folder that its media lies in, also in folders inside it.'),
      timelines: z.array(z.string().min(1)).min(1).max(100).optional().describe('Names of the timelines to open, when the file holds several. Left out: all of them. One that lies inside another always comes along with it.'),
      fps: z.literal(RATES).optional().describe('Only for an EDL, which does not name its frame rate: what the timeline had in the other program.'),
    }),
    title: ({ path }) => `Opening "${short(path.split(/[\\/]/).filter(Boolean).at(-1) ?? path, 40)}"`,
    async run({ path, folder, timelines, fps }, { signal, edit }) {
      const file = await fetchTimeline(path);
      const found = readTimelines(file.name, file.text, fps);
      const order = { file, fps, only: chosenIn(found, timelines), media: {} };
      const first = outcomeOf(getProject(), order);
      if ('problem' in first) throw new ApiFailure('invalid', first.problem, first.hint, 422);
      const missing = new Set(first.opened.media.filter((m) => m.missing).map((m) => m.key));
      const { there, cutShort } = await lookFor(found.media.filter((m) => missing.has(m.key)), folder);
      signal.throwIfAborted();
      const { here, failed } = await linkFiles(there, timelineFolder(file.name));
      signal.throwIfAborted();
      const before = getProject();
      const opened = edit('open_timeline', inputOf({ ...order, media: here })).output as OpenedTimelines;
      return { text: report(found, file, opened, failed, cutShort, before), at: 0 };
    },
  }),

  tool({
    name: 'find_missing_files',
    changes: true,
    description:
      'Finds files that the project uses and that were moved or are offline, to relink them, for example after a drive got another name or a timeline of another program was opened. Looks for them in the library, at their old places, and by their names in `folder` and all folders inside it. What is found takes the place of the missing file in every clip, with all cuts and effects, and stays where it is on this computer. Says what is still missing: ask the person which folder that is in. To put one particular file of the library in the place of a missing one, use replace_missing.',
    input: z.object({ folder: z.string().min(1).max(4000).optional().describe('Full path of a folder to look through, e.g. "/Volumes/Footage/Launch".') }),
    title: ({ folder }) => (folder ? `Looking for missing files in "${short(folder.split(/[\\/]/).filter(Boolean).at(-1) ?? folder, 40)}"` : 'Looking for missing files'),
    async run({ folder }, { signal, how }) {
      const all = missingFiles().map(wantedFor);
      if (!all.length) return 'No file is missing: everything that the project uses is where it should be.';
      const matches = matchMedia(all, usable());
      const { there, cutShort } = await lookFor(all.filter((m) => !matches.has(m.key) || matches.get(m.key)!.doubt), folder);
      signal.throwIfAborted();
      const sure = Object.fromEntries([...matches].filter(([key, { doubt }]) => !doubt && !there[key]).map(([key, { assetId }]) => [key, assetId]));
      const { done, failed } = await putInPlace({ here: sure, there }, how);
      const left = all.filter((m) => !done.includes(m.key));
      const perhaps = left.flatMap((m) => { const match = matches.get(m.key); return match && !failed[m.key] ? [`${match.assetId} "${getProject().assets[match.assetId]!.name}" for ${m.key} "${m.name}": ${match.doubt}`] : []; });
      return [
        `${left.length ? `Found ${done.length} of ${all.length} missing files.` : all.length === 1 ? 'The missing file is back.' : `All ${all.length} missing files are back.`}`,
        cutShort ? PART : '',
        left.length > 0 && material('missing files', [
          part('Still missing', left.map((m) => `${m.key} ${was(m)}${failed[m.key] ? `. ${failed[m.key]}` : ''}`)),
          part('Files of the library that may be one of them. replace_missing puts them in place when the person says so', perhaps),
        ].filter(Boolean).join('\n')),
      ].filter(Boolean).join('\n');
    },
  }),
];
