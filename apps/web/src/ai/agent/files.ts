/** Tools for files on this computer: taking them into the library, and writing finished videos. */
import type { Asset, Job } from '@cutroom/core';
import { z } from 'zod';
import { exportFolder, sizeInWords, whyNot } from '../../export/facts';
import { PRESETS, presetOf } from '../../export/presets';
import { startExports, unfinished, useKept, useQueue } from '../../export/queue';
import { fileNames, formatOf, partsOf, unavailable } from '../../export/settings';
import { api, ApiFailure } from '../../lib/api';
import { clock, plural } from '../../lib/format';
import { until } from '../../lib/until';
import { reviewSequence, ruleOf } from '../../review';
import { useApp } from '../../state/app';
import { getProject, importAssets, useProjectStore } from '../../state/project';
import { whenUsable } from '../../state/uploads';
import { describeFile } from './reading';
import { id, tool } from './tool';

/** Long enough to learn the lengths of a few files. Large folders go on by themselves. */
const LOOK_MS = 20_000;

const usable = (assets: Asset[], signal: AbortSignal): Promise<unknown> =>
  Promise.race([Promise.allSettled(assets.map((a) => whenUsable(a.id, signal))), new Promise((resolve) => setTimeout(resolve, LOOK_MS))]);

const presetIds = PRESETS.map((p) => p.id) as [string, ...string[]];
const busy = (job: Job | undefined): boolean => job?.status === 'queued' || job?.status === 'running';

/** Resolves when nothing is being written any more. */
const allWritten = (signal: AbortSignal): Promise<void> => until((listen) => useApp.subscribe(listen), () => !unfinished().some(({ job }) => busy(job)), signal);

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
  const done = (await api.exports(projectId)).slice(0, 30).map((job) => {
    const { seconds, width, height, loudness } = facts[job.id] ?? {};
    const about = [seconds && clock(seconds), width && `${width}x${height}`, loudness && `${loudness.integrated.toFixed(1)} LUFS`, sizeInWords(job.sizeBytes)].filter(Boolean).join(', ');
    return `DONE ${folder}${job.fileName}${about ? ` (${about})` : ''}`;
  });
  return [...under, ...downloads, ...done].join('\n') || 'Nothing has been exported from this project yet.';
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
          const { assets, bins, skipped } = await api.linkPath(projectId, path);
          if (useProjectStore.getState().project?.id !== projectId) throw new ApiFailure('invalid', 'Another project was opened in the meantime.', undefined, 409);
          importAssets(assets, bins);
          added.push(...assets);
          lines.push(...skipped.slice(0, 20).map(({ name, reason }) => `Left out: "${name}". ${reason}`));
          if (skipped.length > 20) lines.push(`… and ${skipped.length - 20} more files were left out.`);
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
      'Writes finished files from sequences: the video for posting, a small draft, a master, a still, the sound, captions, or an edit for Premiere and Resolve. Use it when the person asks for a file. It goes on in the background while editing continues; get_exports says when files are done and where they are. Refuses what cannot be exported and says why.',
    input: z.object({
      sequenceIds: z.array(id).min(1).max(200).optional().describe('Left out: the open one.'),
      preset: z.enum(presetIds).optional().describe(`Left out: post, one MP4 for every platform. ${PRESETS.filter((p) => p.group !== 'platform').map((p) => `${p.id}: ${p.name}`).join('. ')}.`),
      name: z.string().min(1).max(120).optional().describe('The file name without its ending. May hold {sequence}, {project}, {shape}, {size}, {date} and {number}, and for ads {hook} (its number, as H1), {line} (its words), {angle} and {script}. Left out: the name of the sequence.'),
    }),
    title: ({ sequenceIds = [] }) => (sequenceIds.length > 1 ? `Exporting ${sequenceIds.length} videos` : 'Exporting the video'),
    async run({ sequenceIds, preset, name = '{sequence}' }, { signal }) {
      const settings = presetOf(preset ?? 'post').settings;
      const format = formatOf(settings.format);
      const impossible = unavailable(format, useApp.getState().settings?.ffmpeg);
      if (impossible) throw new ApiFailure('unsupported', impossible, undefined, 422);
      const ids = [...new Set(sequenceIds ?? [getProject().activeSequenceId])];
      const check = (sequenceId: string) => (getProject().sequences[sequenceId] ? reviewSequence(getProject(), sequenceId, useProjectStore.getState().transcripts) : []);
      // Files that were just added are still being made ready.
      await until((listen) => useProjectStore.subscribe(listen), () => !ids.some((sequenceId) => check(sequenceId).some((f) => ruleOf(f) === 'importing')), signal);
      const project = getProject();
      const sequences = ids.map((sequenceId) => {
        const seq = project.sequences[sequenceId];
        if (!seq) throw new ApiFailure('not_found', `There is no sequence "${sequenceId}".`, undefined, 404);
        return seq;
      });
      const names = fileNames(name, sequences, { project, settings, now: new Date() });
      const files = sequences.map((seq, i) => ({ seq, sequenceId: seq.id, settings, name: names[i]!, stop: whyNot(project, seq, format, settings.range, check(seq.id)) }));
      const stopped = files.filter((f) => f.stop);
      if (stopped.length) throw new ApiFailure('invalid', stopped.map((f) => `"${f.seq.name}" cannot be exported: ${f.stop}`).join(' '), 'Put that right, or leave it out. check_video says more.', 422);
      const orders = files.flatMap(({ seq, sequenceId, name: title }) => partsOf(project, seq, title, settings).map((part) => ({ sequenceId, ...part })));
      startExports(orders);
      return `Started: ${orders.map((o) => `${o.name}.${format.ext}`).join(', ')}. The Cutroom window draws them. When it is closed before they are done, they carry on the next time this project is opened. Call get_exports with wait: true to hear when they are done and where they are.`;
    },
  }),

  tool({
    name: 'get_exports',
    description: 'Lists the exported files of this project with their place on the disk, length and size, those that are being written, and those that failed with the reason.',
    input: z.object({ wait: z.boolean().optional().describe('Answer only when everything that is being written is done. That can take minutes.') }),
    title: ({ wait }) => (wait ? 'Waiting for the export' : 'Looking at the exports'),
    async run({ wait }, { signal }) {
      if (wait) await allWritten(signal);
      return describeExports();
    },
  }),
];
