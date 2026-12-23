/**
 * Deletes finished exports and pages that a person no longer wants. Only what was written here: a file that somebody has changed since,
 * or has put in the place of ours, stays, and so does one that a project uses as footage.
 */
import type { ExportRequest, Job, PageOrder, RemovedExports } from '@cutroom/core';
import { rm, stat } from 'node:fs/promises';
import { beside } from './exporter';
import { isFinished, type JobQueue } from './jobs';
import type { Library } from './library';
import type { Paths } from './paths';
import type { Projects } from './projects';

/** Disks keep times less exactly than the clock does. Some only know every second one. */
const SLACK_MS = 2_000;

/** A file of ours, with its size where that is known. */
interface Made {
  name: string;
  bytes?: number | undefined;
}

/** A file outside of the library that a project plays. */
interface Footage {
  path: string;
  sizeBytes: number;
  project: string;
}

export class Remover {
  constructor(private readonly paths: Paths, private readonly queue: JobQueue, private readonly library: Library, private readonly projects: Projects) {}

  async remove(projectId: string, jobIds: string[]): Promise<RemovedExports> {
    const answer: RemovedExports = { removed: [], left: [], freed: 0 };
    const jobs = new Map([...this.queue.exports(projectId), ...this.queue.exports(projectId, 'page')].map((job) => [job.id, job]));
    const footage = await this.footage();
    for (const jobId of new Set(jobIds)) {
      const job = jobs.get(jobId);
      const known = this.queue.get(jobId);
      if (!job && known) answer.left.push({ jobId, fileName: known.fileName ?? known.title, reason: 'It is not a finished file. Cancel it, or take it off the list.' });
      // Without a job another window was faster.
      if (!job) {
        if (!known) answer.removed.push(jobId);
        continue;
      }
      const [file, ...others] = this.files(job);
      const reason = await this.whyNot(job, file!, footage) ?? await this.erase(job, file!, answer);
      if (reason) {
        answer.left.push({ jobId, fileName: file!.name, reason });
        continue;
      }
      for (const other of others) {
        const kept = await this.erase(job, other, answer);
        if (kept) answer.left.push({ jobId, fileName: other.name, reason: kept });
      }
      // Notes on a page that went out may still come back, and only its job knows what was in it.
      await this.queue.dismiss(jobId, job.kind === 'export');
      answer.removed.push(jobId);
    }
    return answer;
  }

  private async whyNot(job: Job, { name }: Made, footage: Footage[]): Promise<string | null> {
    if (this.queue.list(job.projectId).some((j) => j.kind === 'page' && !isFinished(j.status) && this.queue.state<PageOrder>(j.id)?.videos.some((v) => v.jobId === job.id))) return 'A page to show is being made of it. Try again when that is done.';
    // It may have been reached through a link, or by another spelling of its name, so the files are compared and not their paths.
    const identity = (path: string) => stat(path, { bigint: true }).catch(() => null);
    const mine = await identity(this.path(job, name));
    for (const { path, project } of mine ? footage.filter((f) => BigInt(f.sizeBytes) === mine.size) : []) {
      const other = await identity(path);
      if (other?.ino === mine!.ino && other.dev === mine!.dev) return `The project "${project}" plays this very file as footage. Remove it there first.`;
    }
    return null;
  }

  /** Deletes the file if it is still ours, and otherwise says why it stays. Nothing to do when it is gone already. */
  private async erase({ projectId, createdAt, updatedAt }: Job, { name, bytes }: Made, answer: RemovedExports): Promise<string | null> {
    const path = this.path({ projectId }, name);
    const found = await stat(path).catch(() => null);
    if (!found) return null;
    const ours = found.isFile() && (bytes === undefined || bytes === found.size) && found.mtimeMs >= createdAt - SLACK_MS && found.mtimeMs <= updatedAt + SLACK_MS;
    if (!ours) return 'It is not as it was exported: somebody has changed it, or put another file in its place. If you do not need it, delete it in the folder yourself.';
    try {
      await rm(path);
    } catch (error) {
      return `The system did not allow it (${(error as NodeJS.ErrnoException).code ?? 'no reason given'}). Close other programs that have it open, then try again.`;
    }
    answer.freed += found.size;
    return null;
  }

  /** What a job has written, the file itself first. */
  private files({ id, kind, fileName, sizeBytes }: Job): Made[] {
    const file = { name: fileName!, bytes: sizeBytes };
    const request = kind === 'export' ? this.queue.state<{ request?: ExportRequest }>(id)?.request : undefined;
    return [
      file,
      ...(request?.subtitles?.trim() ? [{ name: beside(file.name, 'subtitles'), bytes: Buffer.byteLength(request.subtitles) }] : []),
      ...(request?.cover ? [{ name: beside(file.name, 'cover') }] : []),
    ];
  }

  private path({ projectId }: Pick<Job, 'projectId'>, name: string): string {
    return this.paths.project(projectId, 'exports', name);
  }

  private async footage(): Promise<Footage[]> {
    const found: Footage[] = [];
    for (const { id, name } of await this.projects.list()) {
      for (const { linked, trashedAt } of (await this.library.all(id)).values()) if (linked && !trashedAt) found.push({ path: linked.path, sizeBytes: linked.sizeBytes, project: name });
    }
    return found;
  }
}
