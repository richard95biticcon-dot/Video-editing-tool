/**
 * The project documents. The browser owns the document and sends all of it with every save; the server owns the facts
 * about the media files, and puts the two together again whenever a project is opened.
 */
import { EDITABLE_ASSET_FIELDS, SCHEMA_VERSION, checkSequence, isId, makeId, makeProject, type Asset, type CreateProjectBody, type Job, type OpenProject, type Project, type ProjectBackup, type ProjectSummary, type SaveProjectBody } from '@cutroom/core';
import { copyFile, link, mkdir, readdir, readFile, rename, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { ServerError } from './contracts';
import { notFound } from './errors';
import { linkOrCopy, Lock, writeAtomic } from './files';
import type { AssetRecord, Library } from './library';
import type { Paths } from './paths';

interface Saved {
  rev: number;
  savedAt: number;
  project: Project;
}

/** What has to happen to the media when the document changes. Set by the import side. */
export interface MediaCare {
  /** Checks linked files and picks up imports that were cut short. */
  wake(projectId: string): Promise<void>;
  /** Stops work on media a person removed. */
  stop(projectId: string, assetId: string): Promise<void>;
  jobs(projectId: string): Job[];
  dropJobs(projectId: string): Promise<void>;
}

const DOCUMENT = 'project.json';
const BACKUP_EVERY_MS = 2 * 60_000;
const KEEP_BACKUPS = 20;
const KEEP_LOADED = 4;
const DAY_MS = 86_400_000;
/** How long removed media stays on disk. */
export const KEEP_TRASH_MS = 7 * DAY_MS;

const backupId = ({ savedAt, rev }: Pick<Saved, 'savedAt' | 'rev'>): string => `${savedAt}-${rev}`;
const isBackupId = (id: string): boolean => /^\d{10,16}-\d{1,9}$/.test(id);

export class Projects {
  private readonly loaded = new Map<string, Saved>();
  /** Media the browser was told about when it opened the project. If one is missing from the next save, a person removed it. */
  private readonly shown = new Map<string, Set<string>>();
  private readonly lock = new Lock();
  private readonly summaries = new Map<string, { stamp: string; summary: ProjectSummary }>();
  private lastWarning = '';

  constructor(private readonly paths: Paths, private readonly library: Library, private readonly care: MediaCare) {}

  async list(): Promise<ProjectSummary[]> {
    const ids = (await readdir(this.paths.projects).catch(() => [])).filter((id) => isId(id, 'prj'));
    const all = await Promise.all(ids.map((id) => this.summary(id).catch(() => null)));
    return all.filter((s) => s !== null).sort((a, b) => b.updatedAt - a.updatedAt);
  }

  async create({ name, kind }: CreateProjectBody): Promise<OpenProject> {
    const project = makeProject(name.trim() || 'Untitled', kind);
    await mkdir(this.paths.project(project.id), { recursive: true });
    await this.write({ rev: 1, savedAt: Date.now(), project });
    return this.open(project.id);
  }

  async open(projectId: string): Promise<OpenProject> {
    const saved = await this.lock.run(projectId, () => this.read(projectId));
    await this.care.wake(projectId);
    const project = await this.merge(saved.project, true);
    this.shown.set(projectId, new Set(Object.keys(project.assets)));
    return { project, rev: saved.rev, jobs: this.care.jobs(projectId) };
  }

  /** The document as it was last saved, with the newest facts about its media. */
  async current(projectId: string): Promise<Project> {
    return this.merge((await this.lock.run(projectId, () => this.read(projectId))).project, false);
  }

  /** The folders of the media library as they were last saved. */
  async bins(projectId: string): Promise<Project['bins']> {
    return (await this.lock.run(projectId, () => this.read(projectId))).project.bins;
  }

  save(projectId: string, { project, rev }: SaveProjectBody): Promise<{ rev: number }> {
    return this.lock.run(projectId, async () => {
      const before = await this.read(projectId);
      checkShape(project, projectId);
      if (rev !== before.rev) {
        // The answer to an earlier save got lost on the way, and the browser sends the same thing again.
        if (rev === before.rev - 1 && isDeepStrictEqual(project, before.project)) return { rev: before.rev };
        throw new ServerError('conflict', 'This project was changed in another window.', 'Choose which version to keep.', 409);
      }
      this.warnAbout(project);
      // First the media, then the document: if the power goes out in between, removed media is back instead of lost.
      await this.syncMedia(before.project, project);
      await this.backUp(before);
      const next = { rev: rev + 1, savedAt: Date.now(), project };
      await this.write(next);
      return { rev: next.rev };
    });
  }

  async backups(projectId: string): Promise<ProjectBackup[]> {
    const names = await readdir(this.paths.project(projectId, 'history')).catch(() => []);
    const list = await Promise.all(names.flatMap((name) => {
      const id = name.replace(/\.json$/, '');
      return isBackupId(id) ? [stat(this.backup(projectId, id)).then(({ size }) => ({ id, savedAt: Number(id.split('-')[0]), sizeBytes: size }), () => null)] : [];
    }));
    // By time, then by revision: two saves can fall into the same millisecond.
    return list.filter((b) => b !== null).sort((a, b) => b.id.localeCompare(a.id, 'en', { numeric: true }));
  }

  async restore(projectId: string, id: string): Promise<OpenProject> {
    if (!isBackupId(id)) throw notFound('That version');
    await this.lock.run(projectId, async () => {
      const before = await this.read(projectId);
      const chosen = await this.parse(this.backup(projectId, id)).catch(() => null);
      if (!chosen) throw notFound('That version', 'It may have been cleaned up. Choose another one.');
      await this.backUp(before, true);
      for (const assetId of Object.keys(chosen.project.assets)) await this.setTrashed(projectId, assetId, false);
      await this.write({ rev: before.rev + 1, savedAt: Date.now(), project: chosen.project });
    });
    return this.open(projectId);
  }

  /** Files are shared between the copies where the disk allows it, so this is quick and takes hardly any space. */
  async duplicate(projectId: string): Promise<OpenProject> {
    const source = await this.current(projectId);
    const now = Date.now();
    const project: Project = { ...source, id: makeId('prj'), name: `${source.name} copy`, createdAt: now, updatedAt: now };
    for (const record of (await this.library.all(projectId)).values()) {
      const { id } = record.asset;
      if (!(id in project.assets)) continue;
      const [from, to] = [this.paths.asset(projectId, id), this.paths.asset(project.id, id)];
      await mkdir(to, { recursive: true });
      for (const name of [...Object.entries(record.files).flatMap(([file, name]) => (file === 'original' && record.linked ? [] : [name])), 'transcript.json']) {
        await linkOrCopy(join(from, name), join(to, name)).catch((error: NodeJS.ErrnoException) => {
          if (error.code !== 'ENOENT') throw error;
        });
      }
      await writeAtomic(join(to, 'asset.json'), JSON.stringify(record));
    }
    await mkdir(this.paths.project(project.id), { recursive: true });
    await this.write({ rev: 1, savedAt: now, project: await this.merge(project, false) });
    return this.open(project.id);
  }

  async remove(projectId: string): Promise<void> {
    await this.lock.run(projectId, async () => {
      if (!(await stat(this.paths.project(projectId)).catch(() => null))) throw notFound('That project', 'It may have been deleted already.');
      await this.care.dropJobs(projectId);
      const bin = join(this.paths.trash, projectId);
      await mkdir(this.paths.trash, { recursive: true });
      await rm(bin, { recursive: true, force: true });
      await rename(this.paths.project(projectId), bin);
      this.loaded.delete(projectId);
      this.shown.delete(projectId);
      this.summaries.delete(projectId);
      this.library.forget(projectId);
    });
    await this.emptyTrash();
  }

  /** Deletes removed projects, and media that was removed more than a week ago and that no version of the last week uses. */
  async purge(now = Date.now()): Promise<void> {
    await this.emptyTrash();
    for (const projectId of (await readdir(this.paths.projects).catch(() => [])).filter((id) => isId(id, 'prj'))) {
      await this.lock.run(projectId, () => this.purgeProject(projectId, now)).catch((error) => console.error(`Cleaning up ${projectId} failed:`, error));
    }
  }

  private async purgeProject(projectId: string, now: number): Promise<void> {
    const old = [...(await this.library.all(projectId)).values()].filter((r) => r.trashedAt && now - r.trashedAt > KEEP_TRASH_MS);
    if (!old.length) return;
    const versions = (await this.backups(projectId)).filter((b) => now - b.savedAt <= KEEP_TRASH_MS).map((b) => this.backup(projectId, b.id));
    const used = new Set<string>();
    for (const path of [this.paths.project(projectId, DOCUMENT), ...versions]) {
      // A version that cannot be read might use anything, so nothing is deleted then.
      for (const id of Object.keys((await this.parse(path)).project.assets)) used.add(id);
    }
    for (const { asset } of old) if (!used.has(asset.id)) await this.library.remove(projectId, asset.id);
  }

  private async emptyTrash(): Promise<void> {
    await rm(this.paths.trash, { recursive: true, force: true }).catch((error) => console.error('The trash could not be emptied:', error));
  }

  // -------------------------------------------------------------------------------------------------------------------
  // Document and media

  private async merge(document: Project, repair: boolean): Promise<Project> {
    const records = await this.library.all(document.id);
    const project: Project = { ...document, assets: {}, bins: { ...document.bins } };
    for (const own of Object.values(document.assets)) {
      const record = records.get(own.id);
      if (!record) {
        project.assets[own.id] = { ...own, files: {}, status: 'offline', error: 'Its files are no longer in the project folder. Import it again.' };
        continue;
      }
      if (repair && record.trashedAt) await this.setTrashed(document.id, own.id, false);
      project.assets[own.id] = withEdits(this.library.asset(document.id, record), own);
    }
    // Media that finished importing after the browser was closed.
    for (const record of records.values()) {
      const { id, binId } = record.asset;
      if (project.assets[id] || record.trashedAt) continue;
      for (const bin of record.bins ?? []) project.bins[bin.id] ??= bin;
      project.assets[id] = { ...this.library.asset(document.id, record), binId: binId && project.bins[binId] ? binId : null };
    }
    return project;
  }

  private async syncMedia(before: Project, after: Project): Promise<void> {
    const records = await this.library.all(after.id);
    const known = new Set([...Object.keys(before.assets), ...(this.shown.get(after.id) ?? [])]);
    for (const id of known) if (!after.assets[id]) await this.setTrashed(after.id, id, true);
    this.shown.delete(after.id);
    for (const own of Object.values(after.assets)) {
      const record = records.get(own.id);
      if (!record) continue;
      if (record.trashedAt) await this.setTrashed(after.id, own.id, false);
      const earlier = before.assets[own.id];
      const edited = EDITABLE_ASSET_FIELDS.filter((field) => !isDeepStrictEqual(own[field], earlier ? earlier[field] : (own[field] === undefined ? undefined : record.asset[field])));
      // Kept with the media too, so that news about a file never brings old names back.
      if (edited.length) await this.library.change(after.id, own.id, (r) => void (r.asset = withEdits(r.asset, own, edited)));
    }
  }

  private async setTrashed(projectId: string, assetId: string, trashed: boolean): Promise<void> {
    const record = (await this.library.all(projectId)).get(assetId);
    if (!record || Boolean(record.trashedAt) === trashed) return;
    await this.library.change(projectId, assetId, (r: AssetRecord) => {
      if (trashed) r.trashedAt = Date.now();
      else delete r.trashedAt;
    });
    if (trashed) await this.care.stop(projectId, assetId);
    else void this.care.wake(projectId).catch((error) => console.error('Picking up an import failed:', error));
  }

  // -------------------------------------------------------------------------------------------------------------------
  // Files

  private backup(projectId: string, id: string): string {
    return this.paths.project(projectId, 'history', `${id}.json`);
  }

  private async write(saved: Saved): Promise<void> {
    const { id } = saved.project;
    await writeAtomic(this.paths.project(id, DOCUMENT), JSON.stringify(saved));
    this.keep(id, saved);
  }

  private async parse(path: string): Promise<Saved> {
    const saved = JSON.parse(await readFile(path, 'utf8')) as Saved;
    checkShape(saved?.project);
    if (!Number.isInteger(saved.rev)) throw new Error('No revision');
    return saved;
  }

  private async read(projectId: string): Promise<Saved> {
    const known = this.loaded.get(projectId);
    if (known) {
      this.keep(projectId, known);
      return known;
    }
    const path = this.paths.project(projectId, DOCUMENT);
    let saved: Saved;
    try {
      saved = await this.parse(path);
    } catch (error) {
      if (!(await stat(this.paths.project(projectId)).catch(() => null))) throw notFound('That project', 'It may have been deleted.');
      if (error instanceof ServerError && error.code === 'newer') throw error;
      saved = await this.recover(projectId, path);
    }
    this.keep(projectId, saved);
    return saved;
  }

  /** Only the documents used last stay in memory; everything is on disk anyway. */
  private keep(projectId: string, saved: Saved): void {
    this.loaded.delete(projectId);
    this.loaded.set(projectId, saved);
    if (this.loaded.size > KEEP_LOADED) this.loaded.delete(this.loaded.keys().next().value!);
  }

  /** The document is damaged or gone: keeps it aside for a closer look and goes back to the newest version that is fine. */
  private async recover(projectId: string, path: string): Promise<Saved> {
    for (const { id, savedAt } of await this.backups(projectId)) {
      const saved = await this.parse(this.backup(projectId, id)).catch(() => null);
      if (!saved) continue;
      console.warn(`${path} is damaged. Continuing with the version saved at ${new Date(savedAt).toLocaleString()}.`);
      await rename(path, `${path}.damaged-${Date.now()}`).catch(() => {});
      const next = { ...saved, rev: saved.rev + 1 };
      await this.write(next);
      return next;
    }
    throw new ServerError('damaged', 'This project file is damaged, and there is no earlier version to go back to.', `The file is ${path}. The media next to it is untouched.`, 500);
  }

  /** Keeps the version on disk before it is replaced: one every two minutes, and always the last one before a break. */
  private async backUp(before: Saved, always = false): Promise<void> {
    const { id } = before.project;
    const list = await this.backups(id);
    const keep = always || !list[0] || Math.max(before.savedAt - list[0].savedAt, Date.now() - before.savedAt) >= BACKUP_EVERY_MS;
    if (!keep) return;
    await mkdir(this.paths.project(id, 'history'), { recursive: true });
    const [from, to] = [this.paths.project(id, DOCUMENT), this.backup(id, backupId(before))];
    // The document is always replaced as a whole, never changed in place, so a second name for it is a full backup.
    await link(from, to).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'EEXIST') return copyFile(from, to);
    });
    for (const old of thin([{ id: backupId(before), savedAt: before.savedAt, sizeBytes: 0 }, ...list])) await rm(this.backup(id, old.id), { force: true });
  }

  private async summary(projectId: string): Promise<ProjectSummary> {
    const path = this.paths.project(projectId, DOCUMENT);
    const stamp = await stat(path).then(({ mtimeMs, size }) => `${mtimeMs}/${size}`, () => '');
    const known = this.summaries.get(projectId);
    if (known && known.stamp === stamp) return known.summary;
    // A damaged project stays in the list: opening it repairs it, or explains where its files are.
    const { project, savedAt } = await this.parse(path).catch(() => this.lock.run(projectId, () => this.read(projectId))).catch(() => ({ project: null, savedAt: 0 }));
    if (!project) return { id: projectId, name: 'Damaged project', kind: 'edit', createdAt: 0, updatedAt: 0, assetCount: 0, sequenceCount: 0, posterUrl: null };
    const media = Object.values(project.assets).sort((x, y) => x.createdAt - y.createdAt);
    const poster = media.find((m) => m.kind === 'video' && m.files.poster) ?? media.find((m) => m.files.poster);
    const summary = {
      id: project.id, name: project.name, kind: project.kind, createdAt: project.createdAt, updatedAt: savedAt,
      assetCount: media.length, sequenceCount: Object.keys(project.sequences).length, posterUrl: poster?.files.poster ?? null,
    };
    this.summaries.set(projectId, { stamp, summary });
    return summary;
  }

  private warnAbout(project: Project): void {
    const problems = Object.values(project.sequences).flatMap((seq) => checkSequence(seq, project).map((p) => `"${seq.name}": ${p}`));
    const warning = problems.slice(0, 5).join('; ');
    if (warning && warning !== this.lastWarning) console.warn(`Project ${project.id} was saved with timeline problems: ${warning}`);
    this.lastWarning = warning;
  }
}

/** Takes over the fields a person edits, including that one was cleared. */
function withEdits(asset: Asset, own: Asset, fields: readonly (keyof Asset)[] = EDITABLE_ASSET_FIELDS): Asset {
  const kept = Object.entries(asset).filter(([key]) => !(fields as readonly string[]).includes(key));
  return Object.fromEntries([...kept, ...fields.flatMap((field) => (own[field] === undefined ? [] : [[field, own[field]]]))]) as unknown as Asset;
}

const invalid = (what: string): ServerError => new ServerError('invalid', `This is not a complete project: ${what}.`, 'Reload the page and try again.', 422);

/** Refuses anything that would leave a project that cannot be opened. */
function checkShape(value: unknown, projectId?: string): asserts value is Project {
  const project = value as Project;
  if (typeof project !== 'object' || project === null) throw invalid('it is empty');
  if (typeof project.schema !== 'number') throw invalid('it has no version number');
  if (project.schema > SCHEMA_VERSION) throw new ServerError('newer', 'This project was saved by a newer version of Cutroom.', 'Update Cutroom to open it.', 409);
  if (!isId(project.id, 'prj') || (projectId && project.id !== projectId)) throw invalid('its id is wrong');
  if (typeof project.name !== 'string') throw invalid('it has no name');
  for (const [part, prefix] of [['assets', 'ast'], ['bins', 'bin'], ['sequences', 'seq']] as const) {
    const items = project[part] as Record<string, { id: string }>;
    if (typeof items !== 'object' || items === null || Array.isArray(items)) throw invalid(`"${part}" is missing`);
    for (const [key, item] of Object.entries(items)) if (item?.id !== key || !isId(key, prefix)) throw invalid(`"${part}" holds something without a proper id`);
  }
  for (const seq of Object.values(project.sequences)) if (!Array.isArray(seq.tracks) || !seq.tracks.every((t) => Array.isArray(t?.clips))) throw invalid(`the timeline "${seq.name}" is damaged`);
  if (!project.sequences[project.activeSequenceId]) throw invalid('the open timeline does not exist');
}

/** The backups to delete, so that about twenty stay: close together for the last hour, further and further apart before that. */
export function thin(list: ProjectBackup[], now = Date.now()): ProjectBackup[] {
  const keep = [...list].sort((a, b) => b.savedAt - a.savedAt);
  const drop: ProjectBackup[] = [];
  while (keep.length > KEEP_BACKUPS) {
    let [least, index] = [Infinity, 1];
    for (let i = 1; i < keep.length - 1; i++) {
      const gap = (keep[i - 1]!.savedAt - keep[i + 1]!.savedAt) / (now - keep[i + 1]!.savedAt + 1);
      if (gap < least) [least, index] = [gap, i];
    }
    drop.push(...keep.splice(index, 1));
  }
  return drop;
}
