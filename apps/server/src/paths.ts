/** Where everything lives on disk. Ids become folder names here, so this is the one place that must never let a bad one through. */
import { isId, type IdPrefix } from '@cutroom/core';
import { join } from 'node:path';
import { notFound } from './errors';

const WHAT: Partial<Record<IdPrefix, string>> = { prj: 'That project', ast: 'That media', job: 'That job', shf: 'That saved item', cli: 'That client' };

export function checkId(id: unknown, prefix: IdPrefix): string {
  if (!isId(id, prefix)) throw notFound(WHAT[prefix] ?? 'That item');
  return id;
}

export class Paths {
  constructor(readonly dataDir: string) {}

  get projects(): string {
    return join(this.dataDir, 'projects');
  }
  /** Removed projects are moved here first, so that one deleted halfway never shows up in the list. */
  get trash(): string {
    return join(this.dataDir, 'trash');
  }
  /** Projects that arrive as one file, until all of it is there. */
  get opening(): string {
    return join(this.dataDir, 'opening');
  }
  /** What is kept for every project: styles, pieces, brand kits, templates. */
  get shelf(): string {
    return join(this.dataDir, 'shelf');
  }
  /** For whom projects are made. */
  get clients(): string {
    return join(this.dataDir, 'clients.json');
  }
  saved(itemId: string, ...rest: string[]): string {
    return join(this.shelf, checkId(itemId, 'shf'), ...rest);
  }
  project(projectId: string, ...rest: string[]): string {
    return join(this.projects, checkId(projectId, 'prj'), ...rest);
  }
  asset(projectId: string, assetId: string, ...rest: string[]): string {
    return this.project(projectId, 'media', checkId(assetId, 'ast'), ...rest);
  }
  job(projectId: string, jobId: string): string {
    return this.project(projectId, 'jobs', `${checkId(jobId, 'job')}.json`);
  }
}
