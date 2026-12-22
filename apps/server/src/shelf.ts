/**
 * The shelf: styles, looks, effects, pieces, brand kits, products and templates that a person wants to have in every project. Each one is a folder
 * with everything it needs, so that deleting the project it came from takes nothing away from it, and deleting it takes nothing from a project.
 */
import {
  EDITABLE_ASSET_FIELDS, emptyBrand, factsOf, isId, makeId, makeProject, mediaIn, ownName, templateOf, type Asset, type BrandKit, type CreateProjectBody, type Project, type SavedPiece, type SaveToShelfBody, type ShelfChange, type ShelfItem,
  type ShelfUse,
} from '@cutroom/core';
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ServerError } from './contracts';
import { notFound } from './errors';
import type { EventHub } from './events';
import { exists, Lock, readJson, TEMP_SUFFIX, writeAtomic } from './files';
import { addressed, copyMedia, type AssetRecord, type Library } from './library';
import { checkId, type Paths } from './paths';
import type { Beginning, Projects } from './projects';

interface Stored {
  item: Omit<ShelfItem, 'pictureUrl' | 'files' | 'sizeBytes' | 'assets' | 'content'>;
  /** File name. */
  picture?: string;
  media: AssetRecord[];
  /** Left out where it can be large: then it has a file of its own. */
  content?: ShelfItem['content'];
}

const ITEM = 'item.json';
const CONTENT = 'content.json';
const LARGE: ReadonlySet<ShelfItem['kind']> = new Set(['piece', 'template']);
const PICTURE = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+=*)$/;
const EVERYTHING = 'shelf';

export class Shelf {
  private items: Promise<Map<string, Stored>> | null = null;
  private readonly lock = new Lock();

  constructor(private readonly paths: Paths, private readonly library: Library, private readonly projects: Projects, private readonly events: EventHub) {
    projects.beginWith = (body) => this.beginning(body);
  }

  async list(): Promise<ShelfItem[]> {
    const all = [...(await this.all()).values()].map((stored) => this.shown(stored, !stored.content));
    return all.sort((a, b) => b.createdAt - a.createdAt || b.id.localeCompare(a.id));
  }

  async get(id: string): Promise<ShelfItem> {
    const stored = await this.find(id);
    return { ...this.shown(stored), content: await this.contentOf(stored) } as ShelfItem;
  }

  /** Copies what is needed out of the project. It appears on the shelf as a whole or not at all. */
  async save(body: SaveToShelfBody): Promise<ShelfItem> {
    const { kind, name, note, projectId, picture } = body;
    const before = body.replaces ? await this.find(body.replaces) : null;
    if (before && before.item.kind !== kind) throw new ServerError('invalid', `"${before.item.name}" is something else, so it cannot be replaced by this.`, 'Save it under a new name.', 422);
    await this.all();
    const project = await this.projects.current(projectId);
    const content = body.kind === 'template' ? templateOf(project, (asset) => body.withMedia && asset.status === 'ready') : body.content;
    const needed = body.kind === 'template' ? Object.keys((content as Project).assets) : mediaIn(content, project.assets);
    const id = makeId('shf');
    const folder = this.paths.saved(id) + TEMP_SUFFIX;
    const now = Date.now();
    const facts = kind === 'piece' ? factsOf((content as SavedPiece).from) : kind === 'template' ? factsOf(activeOf(content as Project), project.kind) : undefined;
    await mkdir(folder, { recursive: true });
    try {
      const media: AssetRecord[] = [];
      for (const assetId of needed) media.push(await this.take(project, assetId, join(folder, 'media', assetId)));
      const stored: Stored = {
        item: { id, kind, name, ...(note ? { note } : {}), createdAt: before?.item.createdAt ?? now, updatedAt: now, ...(facts ? { facts } : {}) } as Stored['item'],
        media, ...(picture ? { picture: await keepPicture(folder, picture) } : {}), ...(LARGE.has(kind) ? {} : { content }),
      };
      if (LARGE.has(kind)) await writeAtomic(join(folder, CONTENT), JSON.stringify(content));
      await this.lock.run(EVERYTHING, async () => {
        const items = await this.all();
        const old = before && items.get(before.item.id);
        if (old?.item.standard) stored.item.standard = true;
        stored.item.name = ownName(name, [...items.values()].filter((s) => s !== old && s.item.kind === kind).map((s) => s.item));
        await writeAtomic(join(folder, ITEM), JSON.stringify(stored));
        await rename(folder, this.paths.saved(id));
        items.set(id, stored);
        if (old) await this.discard(old.item.id);
      });
      this.events.publish({ type: 'shelf' });
      return this.shown(stored);
    } catch (error) {
      await rm(folder, { recursive: true, force: true });
      throw error;
    }
  }

  async change(id: string, { name, note, standard }: ShelfChange): Promise<ShelfItem> {
    const changed = await this.lock.run(EVERYTHING, async () => {
      const items = await this.all();
      const { item, ...rest } = await this.find(id);
      if (standard !== undefined && item.kind !== 'brand') throw new ServerError('invalid', 'Only a brand kit can be the one new projects start with.', undefined, 422);
      const others = [...items.values()].filter((s) => s.item.id !== id && s.item.kind === item.kind);
      if (standard) for (const other of others) if (other.item.standard) await this.store({ ...other, item: { ...other.item, standard: false } });
      const next = { ...item, ...(name === undefined ? {} : { name: ownName(name, others.map((s) => s.item)) }), ...(note === undefined ? {} : { note }), ...(standard === undefined ? {} : { standard }), updatedAt: Date.now() };
      return this.store({ ...rest, item: next });
    });
    this.events.publish({ type: 'shelf' });
    return this.shown(changed);
  }

  async remove(id: string): Promise<void> {
    await this.lock.run(EVERYTHING, async () => {
      await this.find(id);
      await this.discard(id);
    });
    this.events.publish({ type: 'shelf' });
  }

  /** The item with its content. Its media is in the project afterwards, once, however often it is used. */
  async use(id: string, projectId: string): Promise<ShelfUse> {
    const stored = await this.find(id);
    const assets = await this.lock.run(projectId, () => this.bring(stored, projectId, Date.now()));
    return { item: await this.get(id), assets };
  }

  async picture(id: string): Promise<{ path: string; mime: string }> {
    const { picture } = await this.find(id);
    if (!picture) throw notFound('That picture');
    return { path: this.paths.saved(id, picture), mime: `image/${picture.split('.').at(-1)}` };
  }

  /** A piece of media that is kept with an item, and the folder of its files. */
  async media(id: string, assetId: string): Promise<{ record: AssetRecord; folder: string }> {
    const record = (await this.find(id)).media.find((r) => r.asset.id === assetId);
    if (!record) throw notFound('That media');
    return { record, folder: this.paths.saved(id, 'media', checkId(assetId, 'ast')) };
  }

  // -------------------------------------------------------------------------------------------------------------------

  /** A template, or else the brand kit that every new project starts with. */
  private async beginning({ kind, template }: CreateProjectBody): Promise<Beginning | null> {
    if (template) {
      const stored = await this.find(template);
      if (stored.item.kind !== 'template') throw new ServerError('invalid', `"${stored.item.name}" is not a template.`, 'Choose a template.', 422);
      return { project: (await this.contentOf(stored)) as Project, bring: async (projectId) => void (await this.bring(stored, projectId)) };
    }
    const standard = [...(await this.all()).values()].find((s) => s.item.standard);
    if (!standard) return null;
    const brand = { ...emptyBrand(), ...(standard.content as BrandKit) };
    const fresh = makeProject('', kind);
    const { captionPreset } = brand;
    return {
      project: { ...fresh, brand, ad: { ...fresh.ad, captionPreset }, clip: { ...fresh.clip, recipe: { ...fresh.clip.recipe, captionPreset } } },
      bring: async (projectId) => void (await this.bring(standard, projectId)),
    };
  }

  private async bring({ item, media }: Stored, projectId: string, arrived?: number): Promise<Asset[]> {
    const known = await this.library.all(projectId);
    const assets: Asset[] = [];
    for (const record of media) {
      const { id } = record.asset;
      const there = known.get(id);
      if (there && (there.asset.status === 'ready' || (!there.trashedAt && there.asset.status === 'processing'))) {
        assets.push(there.trashedAt ? await this.library.change(projectId, id, (r) => void delete r.trashedAt) : this.library.asset(projectId, there));
        continue;
      }
      const to = this.paths.asset(projectId, id);
      await copyMedia(record, this.paths.saved(item.id, 'media', id), to);
      if (!(await exists(join(to, record.files.original!)))) throw new ServerError('damaged', `"${record.asset.name}" is missing from "${item.name}".`, 'Its file was deleted outside of Cutroom. Save it to the shelf again.', 500);
      // It is only in the project already when its file was not usable there. What a person called it stays.
      const own = there ? Object.fromEntries(EDITABLE_ASSET_FIELDS.map((field) => [field, there.asset[field]])) : {};
      const copy = structuredClone(record);
      assets.push(await this.library.add(projectId, { ...copy, asset: { ...copy.asset, ...own, ...(arrived ? { createdAt: arrived } : {}) } }));
    }
    return assets;
  }

  /** Copies a piece of media out of a project and returns what is known about it, without what only means something there. */
  private async take(project: Project, assetId: string, to: string): Promise<AssetRecord> {
    const asset = project.assets[assetId]!;
    const record = (await this.library.all(project.id)).get(assetId);
    const lost = () => new ServerError('not_found', `The file of "${asset.name}" is not here any more, so this cannot be saved with it.`, 'Import that file again, or replace it, then save.', 404);
    if (asset.status === 'processing' || asset.status === 'uploading') throw new ServerError('busy', `"${asset.name}" is still being imported.`, 'Save this again when that is done.', 409);
    if (!record?.files.original || asset.status !== 'ready') throw lost();
    await copyMedia(record, this.paths.asset(project.id, assetId), to, true).catch((error: NodeJS.ErrnoException) => {
      throw error.code === 'ENOENT' ? lost() : error;
    });
    if (!(await exists(join(to, record.files.original)))) throw lost();
    const { bins: _bins, linked: _linked, trashedAt: _trashed, ...rest } = structuredClone(record);
    const { linkedPath: _path, favorite: _favorite, ...own } = rest.asset;
    return { ...rest, asset: { ...own, binId: null } };
  }

  private shown({ item, picture, media, content }: Stored, brief = false): ShelfItem {
    const base = `/api/shelf/${item.id}`;
    return {
      ...item, pictureUrl: picture ? `${base}/picture?v=${item.updatedAt}` : null, files: media.length, sizeBytes: media.reduce((sum, r) => sum + r.asset.sizeBytes, 0),
      assets: brief ? [] : media.map((record) => addressed(record, `${base}/media`)), content: content ?? null,
    } as ShelfItem;
  }

  private async contentOf({ item, content }: Stored): Promise<ShelfItem['content']> {
    if (content) return structuredClone(content);
    try {
      return JSON.parse(await readFile(this.paths.saved(item.id, CONTENT), 'utf8')) as ShelfItem['content'];
    } catch {
      throw new ServerError('damaged', `"${item.name}" cannot be read any more.`, 'Delete it from the shelf and save it again.', 500);
    }
  }

  private async find(id: string): Promise<Stored> {
    const stored = (await this.all()).get(checkId(id, 'shf'));
    if (!stored) throw notFound('That saved item', 'It may have been deleted in another window.');
    return stored;
  }

  private async store(stored: Stored): Promise<Stored> {
    await writeAtomic(this.paths.saved(stored.item.id, ITEM), JSON.stringify(stored));
    (await this.all()).set(stored.item.id, stored);
    return stored;
  }

  private async discard(id: string): Promise<void> {
    const bin = join(this.paths.trash, id);
    await mkdir(this.paths.trash, { recursive: true });
    await rename(this.paths.saved(id), bin);
    (await this.all()).delete(id);
    await rm(bin, { recursive: true, force: true }).catch((error) => console.error(`${bin} could not be deleted:`, error));
  }

  private all(): Promise<Map<string, Stored>> {
    return (this.items ??= this.load().catch((error) => {
      this.items = null;
      throw error;
    }));
  }

  private async load(): Promise<Map<string, Stored>> {
    const names = await readdir(this.paths.shelf).catch(() => []);
    // What a crash left half made. Nothing else is being saved yet at this moment.
    for (const name of names) if (name.endsWith(TEMP_SUFFIX)) await rm(join(this.paths.shelf, name), { recursive: true, force: true });
    const found = await Promise.all(names.filter((name) => isId(name, 'shf')).map(async (id) => {
      const stored = await readJson<Stored>(this.paths.saved(id, ITEM));
      if (stored?.item?.id === id && Array.isArray(stored.media)) return [[id, stored] as const];
      console.warn(`${this.paths.saved(id)} cannot be read, so it was left off the shelf. Its files are still there.`);
      return [];
    }));
    return new Map(found.flat());
  }
}

const activeOf = (project: Project) => project.sequences[project.activeSequenceId]!;

async function keepPicture(folder: string, address: string): Promise<string> {
  const [, type, data] = PICTURE.exec(address) ?? [];
  if (!type || !data) throw new ServerError('invalid', 'The picture did not arrive in a form that can be kept.', 'Try again.', 422);
  const name = `picture.${type}`;
  await writeFile(join(folder, name), Buffer.from(data, 'base64'));
  return name;
}
