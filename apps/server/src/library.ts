/**
 * What the server knows about each piece of media. One asset.json per asset is the truth on disk; while the app runs,
 * the records of opened projects stay in memory.
 */
import { isId, type Asset, type Bin, type MediaFile } from '@cutroom/core';
import { mkdir, readdir, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import type { EventHub } from './events';
import { notFound } from './errors';
import { exists, Lock, readJson, TEMP_SUFFIX, writeAtomic } from './files';
import type { Paths } from './paths';
import type { Facts } from './probe';

/** Parts of an import that can fail on their own. */
export type Step = 'poster' | 'sound' | 'proxy' | 'thumbs' | 'mezzanine' | 'matte';

export interface AssetRecord {
  /** Its `files` stay empty here; addresses are worked out from `files` below whenever the asset is handed out. */
  asset: Asset;
  /** File names inside the folder of the asset. */
  files: Partial<Record<MediaFile, string>>;
  /** Goes up when files are made again, so that browsers do not keep showing the old ones. */
  edition: number;
  facts?: Facts;
  /** Whether any pixel is see-through. Undefined until it was looked at. */
  clear?: boolean;
  problems?: Partial<Record<Step, string>>;
  /** Folders it was imported with, to rebuild them when the browser was closed before it could save them. */
  bins?: Bin[];
  linked?: { path: string; sizeBytes: number; mtimeMs: number };
  /** Address of a download, so that it can be tried again. */
  url?: string;
  /** When a person removed it from the project. Its files stay for a while, because of undo and of earlier versions. */
  trashedAt?: number;
}

const FILE = 'asset.json';

export class Library {
  private readonly projects = new Map<string, Promise<Map<string, AssetRecord>>>();
  private readonly writes = new Lock();

  constructor(private readonly paths: Paths, private readonly events: EventHub) {}

  /** Every record of a project, also of media in the trash. */
  all(projectId: string): Promise<Map<string, AssetRecord>> {
    let records = this.projects.get(projectId);
    if (!records) {
      records = this.load(projectId);
      this.projects.set(projectId, records);
      records.catch(() => this.projects.delete(projectId));
    }
    return records;
  }

  async find(projectId: string, assetId: string): Promise<AssetRecord> {
    const record = (await this.all(projectId)).get(assetId);
    if (!record) throw notFound('That media', 'It may have been removed. Reload the page.');
    return record;
  }

  async add(projectId: string, record: AssetRecord): Promise<Asset> {
    const records = await this.all(projectId);
    await mkdir(this.paths.asset(projectId, record.asset.id), { recursive: true });
    records.set(record.asset.id, record);
    return this.save(projectId, record);
  }

  /** Changes a record at once, then stores it and tells the browser. */
  async change(projectId: string, assetId: string, edit: (record: AssetRecord) => void): Promise<Asset> {
    const record = await this.find(projectId, assetId);
    edit(record);
    return this.save(projectId, record);
  }

  /** The asset as the browser sees it. */
  asset(projectId: string, { asset, files, edition }: AssetRecord): Asset {
    const version = edition ? `?v=${edition}` : '';
    return structuredClone({ ...asset, files: Object.fromEntries(Object.entries(files).map(([file, name]) => [file, `/media/${projectId}/${asset.id}/${encodeURIComponent(name)}${version}`])) });
  }

  /** Where a file is on this computer, or null when there is none. Linked originals stay where they are. */
  path(projectId: string, { asset, files, linked }: AssetRecord, file: MediaFile): string | null {
    if (file === 'original' && linked) return linked.path;
    const name = files[file];
    return name ? this.paths.asset(projectId, asset.id, name) : null;
  }

  folder(projectId: string, assetId: string): string {
    return this.paths.asset(projectId, assetId);
  }

  /** Deletes the media for good. */
  async remove(projectId: string, assetId: string): Promise<void> {
    (await this.all(projectId)).delete(assetId);
    const folder = this.paths.asset(projectId, assetId);
    await this.writes.run(folder, () => rm(folder, { recursive: true, force: true }));
  }

  /** Forgets what is in memory about a project whose folder is going away or was replaced. */
  forget(projectId: string): void {
    this.projects.delete(projectId);
  }

  private async save(projectId: string, record: AssetRecord): Promise<Asset> {
    const folder = this.paths.asset(projectId, record.asset.id);
    await this.writes.run(folder, () => writeAtomic(join(folder, FILE), JSON.stringify(record)));
    const asset = this.asset(projectId, record);
    if (!record.trashedAt) this.events.publish({ type: 'asset', projectId, asset, ...(record.bins?.length ? { bins: record.bins } : {}) });
    return asset;
  }

  private async load(projectId: string): Promise<Map<string, AssetRecord>> {
    if (!(await exists(this.paths.project(projectId)))) throw notFound('That project');
    const ids = (await readdir(this.paths.project(projectId, 'media')).catch(() => [])).filter((id) => isId(id, 'ast'));
    const records = await Promise.all(ids.map((id) => this.read(projectId, id)));
    return new Map(records.flatMap((record) => (record ? [[record.asset.id, record] as const] : [])));
  }

  private async read(projectId: string, assetId: string): Promise<AssetRecord | null> {
    const folder = this.paths.asset(projectId, assetId);
    const record = await readJson<AssetRecord>(join(folder, FILE));
    if (record?.asset?.id === assetId) return record;
    const names = await readdir(folder).catch(() => []);
    if (!names.some((name) => name.startsWith('original.'))) return null;
    // Never thrown away without being asked: a person may still want to rescue the file by hand.
    console.warn(`The notes about ${folder} are damaged, so this media was left out. Its files are still there.`);
    await rename(join(folder, FILE), join(folder, `${FILE}.damaged`)).catch(() => {});
    return null;
  }

  /** Removes what a crash left half written. */
  async tidy(projectId: string, assetId: string): Promise<void> {
    const folder = this.paths.asset(projectId, assetId);
    for (const name of await readdir(folder).catch(() => [])) if (name.endsWith(TEMP_SUFFIX)) await rm(join(folder, name), { force: true });
  }
}
