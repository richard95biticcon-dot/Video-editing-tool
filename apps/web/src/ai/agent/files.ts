/** Tools for files on this computer: taking them into the library, and writing finished videos. */
import { chapterList, chaptersOf, type Asset, type Job } from '@cutroom/core';
import { z } from 'zod';
import { askToDelete, olderThan, onDisk, roomOf, type OnDisk } from '../../export/deleting';
import { exportFolder, sizeInWords, whyNot } from '../../export/facts';
import { patternFor, useChoice } from '../../export/form';
import { holders } from '../../export/made';
import { PRESETS, presetOf } from '../../export/presets';
import { startExports, unfinished, useKept, useQueue } from '../../export/queue';
import { lostIn } from '../../export/run';
import { fileNames, filesFrom, formatOf, hasVersion, nextVersion, partsOf, takesChapters, unavailable } from '../../export/settings';
import { api, ApiFailure } from '../../lib/api';
import { ago, bytes, clock, plural } from '../../lib/format';
import { until } from '../../lib/until';
import { reviewSequence, ruleOf } from '../../review';
import { useApp } from '../../state/app';
import { getProject, importAssets, useProjectStore } from '../../state/project';
import { whenUsable } from '../../state/uploads';
import { describeFile } from './reading';
import { id, tool, type Hands } from './tool';
import { telling } from './waiting';

/** Long enough to learn the lengths of a few files. Large folders go on by themselves. */
const LOOK_MS = 20_000;

const usable = (assets: Asset[], signal: AbortSignal): Promise<unknown> =>
  Promise.race([Promise.allSettled(assets.map((a) => whenUsable(a.id, signal))), new Promise((resolve) => setTimeout(resolve, LOOK_MS))]);

const presetIds = PRESETS.map((p) => p.id) as [string, ...string[]];
const busy = (job: Job | undefined): boolean => job?.status === 'queued' || job?.status === 'running';

/** Resolves when nothing is being written any more. */
const allWritten = (signal: AbortSignal): Promise<void> => until((listen) => useApp.subscribe(listen), () => !unfinished().some(({ job }) => busy(job)), signal);

const finishedFiles = async (projectId: string): Promise<OnDisk[]> => {
  const [exports, { made }] = await Promise.all([api.exports(projectId), api.pages(projectId)]);
  return onDisk(exports, made);
};

async function describeExports(): Promise<string> {
  const { id: projectId } = getProject();
  const folder = exportFolder(useApp.getState().settings?.dataDir ?? '', projectId);
  const under = unfinished().map(({ id, fileName, job, here, carryOn }) => {
    if (busy(job)) return `BEING WRITTEN ${id} ${fileName}${here ? '' : ' in another window'}${job.progress === null ? '' : `, ${Math.round(job.progress * 100)}%`}${job.message ? ` (${job.message})` : ''}`;
    if (job.status !== 'failed') return `${job.status.toUpperCase()} ${id} ${fileName}`;
    return `${carryOn ? 'STOPPED, CAN CARRY ON' : 'FAILED'} ${id} ${fileName}: ${job.error?.message ?? 'no reason given'} ${job.error?.hint ?? ''}`.trim();
  });
  const downloads = useQueue.getState().entries.filter((e) => e.projectId === projectId && e.made && !e.made.jobId).map((e) => `DONE ${e.fileName} (in the downloads of the browser)`);
  const { facts } = useKept.getState();
  const files = await finishedFiles(projectId);
  const done = files.slice(0, LISTED).map(({ jobId, fileName, sizeBytes, at, isPage }) => {
    const { seconds, width, height, loudness } = facts[jobId] ?? {};
    const about = [seconds && clock(seconds), width && `${width}x${height}`, loudness && `${loudness.integrated.toFixed(1)} LUFS`, sizeInWords(sizeBytes), ago(at)].filter(Boolean).join(', ');
    return `${isPage ? 'PAGE TO SHOW' : 'DONE'} ${jobId} ${folder}${fileName} (${about})`;
  });
  const all = files.length > 1 ? [`All ${files.length} finished files take ${bytes(roomOf(files))}${files.length > LISTED ? `. Only the newest ${LISTED} are listed here` : ''}.`] : [];
  return [...under, ...downloads, ...done, ...all].join('\n') || 'Nothing has been exported from this project yet.';
}
const LISTED = 40;

/** Asks the person, who sees every file, and says what became of it. */
async function deleteExports(ids: string[] | undefined, days: number | undefined, { signal, outside }: Hands): Promise<string> {
  const files = await finishedFiles(getProject().id);
  const going = ids ? files.filter((f) => ids.includes(f.jobId)) : days === undefined ? [] : olderThan(files, days);
  if (!going.length) throw new ApiFailure('not_found', ids || days === undefined ? 'None of these is a finished file.' : `No finished file is older than ${plural(days, 'day')}.`, 'get_exports lists what there is, with its ids. What is still being made is cancelled instead.', 404);
  outside?.waitsFor('the export window asks them whether these files may be deleted');
  const answer = await askToDelete(going.map((f) => f.jobId), outside?.client ?? 'The copilot', signal);
  if (!answer) return 'Nothing was deleted: the person keeps these files.';
  const gone = going.filter((f) => answer.removed.includes(f.jobId)).map((f) => f.fileName);
  return [gone.length ? `Deleted: ${gone.join(', ')}. ${bytes(answer.freed)} are free again.` : 'Nothing was deleted.', ...answer.left.map(({ fileName, reason }) => `Still there: ${fileName}. ${reason}`)].join('\n');
}

export const fileTools = [
  tool({
    name: 'import_files',
    description:
      'Adds files or whole folders from this computer to the library, by their full paths: video, sound, pictures, fonts, colour tables and subtitles. They stay where they are and are only read. Folders become folders in the library. Use it when the person names a path. Gives the ids of the new media, and says what was left out and why.',
    input: z.object({ paths: z.array(z.string().min(1).max(4000)).min(1).max(100).describe('Full paths, e.g. "/Users/kim/Movies/launch" or "~/Downloads/logo.png".') }),
    changes: true,
    title: ({ paths }) => `Adding ${paths.length === 1 ? 'files' : `${paths.length} files or folders`} from this computer`,
    async run({ paths }, { signal }) {
      const { id: projectId } = getProject();
      const lines: string[] = [];
      const added: Asset[] = [];
      for (const path of paths) {
        signal.throwIfAborted();
        try {
          const { assets, bins, skipped, timelines = [] } = await api.linkPath(projectId, path);
          if (useProjectStore.getState().project?.id !== projectId) throw new ApiFailure('invalid', 'Another project was opened in the meantime.', undefined, 409);
          importAssets(assets, bins);
          added.push(...assets);
          lines.push(...skipped.slice(0, 20).map(({ name, reason }) => `Left out: "${name}". ${reason}`));
          if (skipped.length > 20) lines.push(`… and ${skipped.length - 20} more files were left out.`);
          lines.push(...timelines.slice(0, 20).map((t) => `"${t.name}" is a timeline of another program and was not opened. open_timeline_file does that, with the path ${t.path}`));
        } catch (error) {
          if (!(error instanceof ApiFailure)) throw error;
          lines.push(`"${path}" was not added. ${[error.message, error.hint].filter(Boolean).join(' ')}`);
        }
      }
      if (!added.length) throw new ApiFailure('not_found', 'Nothing was added.', lines.join('\n'), 404);
      await usable(added, signal);
      signal.throwIfAborted();
      const shown = added.slice(0, 60).map((a) => describeFile(a.id));
      return [`Added ${plural(added.length, 'file')}:`, ...shown, ...(added.length > 60 ? [`… and ${added.length - 60} more; get_library lists them.`] : []), ...lines].join('\n');
    },
  }),

  tool({
    name: 'export_video',
    description:
      'Writes finished files from sequences: the video for posting, a small draft, a master, a still, the sound, an MP3 of a podcast episode, captions, or the timeline itself for Premiere, Resolve, Final Cut and other editing programs. Use it when the person asks for a file. It goes on in the background while editing continues; get_exports says when files are done and where they are. Refuses what cannot be exported and says why.',
    input: z.object({
      sequenceIds: z.array(id).min(1).max(200).optional().describe('Left out: the open one.'),
      preset: z.enum(presetIds).optional().describe(`Left out: post, one MP4 for every platform. ${PRESETS.filter((p) => p.group !== 'platform').map((p) => `${p.id}: ${p.name}`).join('. ')}. Before podcast: set_brand (show) holds the name of the show, who makes it and its cover, and set_sequence the number (episode), the title and the show notes (posts.podcast).`),
      timeline: z.enum(['xml', 'fcpxml', 'otio', 'edl']).optional().describe('In place of a preset: the timeline as a file of this kind. xml: for Premiere Pro and DaVinci Resolve. fcpxml: for Final Cut Pro, also read by Resolve. otio: OpenTimelineIO. edl: only the cuts, for programs that read nothing else.'),
      captions: z.enum(['picture', 'file', 'both', 'none']).optional().describe('For a video. Left out: in the picture, where there are any. file: what is said, in whole lines, as an .srt file beside the video, which viewers switch on and off. It needs no captions on the timeline. The preset "captions" writes only that file.'),
      name: z.string().min(1).max(120).optional().describe('The file name without its ending. May hold {sequence}, {project}, {shape}, {size}, {date} and {number}, and for ads {hook} (its number, as H1), {line} (its words), {angle} and {script}. Left out: the way the person names the files of this project, or else the name of the sequence.'),
    }),
    title: ({ sequenceIds = [], timeline }) => (sequenceIds.length > 1 ? `Exporting ${sequenceIds.length} ${timeline ? 'timelines' : 'videos'}` : `Exporting the ${timeline ? 'timeline' : 'video'}`),
    async run({ sequenceIds, preset, timeline, captions, name: wish }, { signal }) {
      const settings = { ...presetOf(timeline ? 'edit' : preset ?? 'post').settings, ...(timeline ? { format: timeline } : {}), ...(captions ? { captions } : {}) };
      const format = formatOf(settings.format);
      const impossible = unavailable(format, useApp.getState().settings?.ffmpeg);
      if (impossible) throw new ApiFailure('unsupported', impossible, undefined, 422);
      const ids = [...new Set(sequenceIds ?? [getProject().activeSequenceId])];
      const check = (sequenceId: string) => (getProject().sequences[sequenceId] ? reviewSequence(getProject(), sequenceId, useProjectStore.getState().transcripts) : []);
      // Files that were just added are still being made ready.
      await until((listen) => useProjectStore.subscribe(listen), () => !ids.some((sequenceId) => check(sequenceId).some((f) => ruleOf(f) === 'importing')), signal);
      const finished = await api.exports(getProject().id);
      const project = getProject();
      const sequences = ids.map((sequenceId) => {
        const seq = project.sequences[sequenceId];
        if (!seq) throw new ApiFailure('not_found', `There is no sequence "${sequenceId}".`, undefined, 404);
        return seq;
      });
      const name = wish ?? patternFor(useChoice.getState(), project.id) ?? '{sequence}';
      const facts = { project, settings, now: new Date() };
      const there = holders(project.id, useApp.getState().jobs, finished);
      const again = filesFrom(name, sequences, facts).filter((file) => there.has(file.toLowerCase()));
      const next = hasVersion(name) && nextVersion(name, (pattern) => filesFrom(pattern, sequences, facts), there);
      if (next) throw new ApiFailure('conflict', `There is a file with this name already: ${again.join(', ')}.`, `Take name "${next.pattern}". Only when the person wants the new files in the place of the old ones, delete those first with manage_exports.`, 409);
      const names = fileNames(name, sequences, facts);
      const files = sequences.map((seq, i) => ({ seq, sequenceId: seq.id, settings, name: names[i]!, stop: whyNot(project, seq, format, settings.range, check(seq.id), useProjectStore.getState().transcripts) }));
      const stopped = files.filter((f) => f.stop);
      if (stopped.length) throw new ApiFailure('invalid', stopped.map((f) => `"${f.seq.name}" cannot be exported: ${f.stop}`).join(' '), format.part === 'captions' ? 'transcribe writes down what is said in a recording.' : 'Put that right, or leave it out. check_video says more.', 422);
      const orders = files.flatMap(({ seq, sequenceId, name: title }) => partsOf(project, seq, title, settings).map((part) => ({ sequenceId, ...part })));
      startExports(orders);
      const lost = format.timeline ? [...new Set(ids.flatMap((sequenceId) => lostIn(project, sequenceId, format)))] : [];
      const chapters = takesChapters(format.id) ? sequences.filter((seq) => chaptersOf(seq).length).map((seq) => `\nThe chapters in "${seq.name}", for the person to paste under the video:\n${chapterList(chaptersOf(seq))}`) : [];
      return `Started: ${orders.map((o) => `${o.name}.${format.ext}`).join(', ')}. The Cutroom window draws them. When it is closed before they are done, they carry on the next time this project is opened. Call get_exports with wait: true to hear when they are done and where they are.${again.length ? ` There is a file called ${again.join(', ')} already, so what is new gets a number at the end of its name.` : ''}${lost.length ? ` Tell the person that this does not come along, because the format cannot hold it: ${lost.join('; ')}.` : ''}${chapters.join('')}`;
    },
  }),

  tool({
    name: 'get_exports',
    description: 'Lists the exported files of this project with their ids, place on the disk, length, size and age, how much room all of them take, those that are being written, and those that have stopped or failed with the reason. manage_exports carries on with them, ends or deletes them.',
    input: z.object({ wait: z.boolean().optional().describe('Answer only when everything that is being written is done. That can take minutes.') }),
    title: ({ wait }) => (wait ? 'Waiting for the export' : 'Looking at the exports'),
    async run({ wait }, { signal, say }) {
      if (wait) await telling(say, () => allWritten(signal), () => unfinished().map(({ job }) => job));
      return describeExports();
    },
  }),

  tool({
    name: 'manage_exports',
    description:
      'Does something with the exports that get_exports lists. carry_on: goes on with those that have stopped, from where they stopped and with the project as it was when they were asked for. cancel: ends those that are being made, and takes stopped ones off the list. delete: deletes finished files and pages to show from this computer, for example to free room. The person sees every file and decides, and the call waits for that, so name exactly what they want gone.',
    input: z.object({
      action: z.enum(['carry_on', 'cancel', 'delete']),
      ids: z.array(id).min(1).max(1000).optional(),
      olderThanDays: z.number().min(0).max(3650).optional().describe('Only for delete, in place of ids: every finished file that is older than this.'),
    }),
    changes: true,
    title: ({ action }) => ({ carry_on: 'Carrying on with exports', cancel: 'Ending exports', delete: 'Asking you what to delete' })[action],
    async run({ action, ids, olderThanDays }, hands) {
      if (action === 'delete') return deleteExports(ids, olderThanDays, hands);
      const found = unfinished().filter((e) => ids?.includes(e.id) && (action === 'cancel' || e.carryOn));
      const names = found.map((e) => e.fileName).join(', ');
      if (!found.length) throw new ApiFailure('not_found', action === 'cancel' ? 'None of these is being made.' : 'None of these has stopped.', 'get_exports lists what there is, with its ids.', 404);
      await Promise.all(found.map((e) => (action === 'cancel' ? e.end() : e.carryOn!())));
      return action === 'cancel' ? `Ended: ${names}.` : `Goes on: ${names}. Call get_exports with wait: true to hear when they are done.`;
    },
  }),
];
