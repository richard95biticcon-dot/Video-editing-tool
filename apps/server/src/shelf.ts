/**
 * The shelf: styles, looks, effects, pieces, brand kits, products and templates that a person wants to have in every project. Each one is a folder
 * with everything it needs, so that deleting the project it came from takes nothing away from it, and deleting it takes nothing from a project.
 */
import {
  beginFor, dressed, EDITABLE_ASSET_FIELDS, factsOf, firstKit, fits, isId, makeId, mediaIn, onlyProduct, ownName, templateOf, type Asset, type BrandKit, type CreateProjectBody, type Product, type Project, type SavedPiece, type SaveToShelfBody,
  type ShelfChange, type ShelfItem, type ShelfUse,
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

  /** With a project: only what may be seen there, which is nothing of another client. */
  async list(projectId?: string): Promise<ShelfItem[]> {
    const of = projectId ? await this.whose(projectId) : undefined;
    const all = [...(await this.all()).values()].filter(({ item }) => of === undefined || fits(item, of)).map((stored) => this.shown(stored, !stored.content));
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
    const clientId = await this.owner(body.clientId, projectId);
    if (before && (before.item.kind !== kind || (before.item.clientId ?? null) !== clientId)) throw new ServerError('invalid', `"${before.item.name}" is something else, so it cannot be replaced by this.`, 'Save it under a new name.', 422);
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
        item: { id, kind, name, ...(note ? { note } : {}), ...(clientId ? { clientId } : {}), createdAt: before?.item.createdAt ?? now, updatedAt: now, ...(facts ? { facts } : {}) } as Stored['item'],
        media, ...(picture ? { picture: await keepPicture(folder, picture) } : {}), ...(LARGE.has(kind) ? {} : { content }),
      };
      if (LARGE.has(kind)) await writeAtomic(join(folder, CONTENT), JSON.stringify(content));
      await this.lock.run(EVERYTHING, async () => {
        const items = await this.all();
        const old = before && items.get(before.item.id);
        if (old?.item.standard) stored.item.standard = true;
        stored.item.name = ownName(name, [...items.values()].filter((s) => s !== old && besides(stored.item, s.item)).map((s) => s.item));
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

  async change(id: string, { name, note, standard, clientId }: ShelfChange): Promise<ShelfItem> {
    const owner = clientId === undefined ? undefined : await this.owner(clientId);
    const changed = await this.lock.run(EVERYTHING, async () => {
      const items = await this.all();
      const { item: { clientId: before, ...item }, ...rest } = await this.find(id);
      if (standard !== undefined && item.kind !== 'brand') throw new ServerError('invalid', 'Only a brand kit can be the one new projects start with.', undefined, 422);
      const of = owner === undefined ? before : owner ?? undefined;
      // What was the first choice of one client is not that of the next.
      const first = standard ?? (item.standard && of === before);
      const next = { ...item, ...(of ? { clientId: of } : {}), ...(note === undefined ? {} : { note }), ...(first === undefined ? {} : { standard: first }), updatedAt: Date.now() };
      const others = [...items.values()].filter((s) => s.item.id !== id && besides(next, s.item));
      if (standard) for (const other of others) if (other.item.standard) await this.store({ ...other, item: { ...other.item, standard: false } });
      return this.store({ ...rest, item: { ...next, name: ownName(name ?? item.name, others.map((s) => s.item)) } });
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
    const stored = await this.offered(id, await this.whose(projectId));
    const assets = await this.lock.run(projectId, () => this.bring(stored, projectId, { arrived: Date.now() }));
    return { item: await this.get(id), assets };
  }

  /** Puts what a client has in the place of the brand kit and the product of a project that is theirs from now on. */
  async dress(projectId: string, clientId: string): Promise<void> {
    const { kit, product } = await this.having(clientId);
    for (const stored of [kit, product]) if (stored) await this.lock.run(projectId, () => this.bring(stored, projectId, { arrived: Date.now() }));
    await this.projects.rewrite(projectId, (project) => dressed(project, { brand: kitOf(kit), product: productIn(product) }));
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

  /** A template, or an empty project, with the brand kit and the product of the client it is for. Without a client: the standard brand kit. */
  private async beginning({ kind, template, client, product }: CreateProjectBody): Promise<Beginning | null> {
    const from = template ? await this.find(template) : null;
    if (from && from.item.kind !== 'template') throw new ServerError('invalid', `"${from.item.name}" is not a template.`, 'Choose a template.', 422);
    const owner = from?.item.clientId;
    if (owner && client && owner !== client) throw notFound('That template', 'It is kept for another client.');
    const clientId = client ?? owner;
    const { kit, product: only } = await this.having(clientId ?? null);
    const goods = product ? await this.offered(product, clientId ?? null) : product === null ? null : only;
    if (goods && goods.item.kind !== 'product') throw new ServerError('invalid', `"${goods.item.name}" is not a product.`, 'Choose a product.', 422);
    if (!from && !kit && !goods && !clientId) return null;
    const project = beginFor({ kind, clientId: clientId ?? null, brand: kitOf(kit), product: productIn(goods), template: from && { project: (await this.contentOf(from)) as Project, shared: !owner } });
    return {
      project, ...(clientId ? { clientId } : {}),
      bring: async (projectId) => {
        for (const stored of [from, kit, goods]) if (stored) await this.bring(stored, projectId, { within: project });
      },
    };
  }

  /** The brand kit and the product that a new project starts with. */
  private async having(clientId: string | null): Promise<{ kit: Stored | null; product: Stored | null }> {
    const all = await this.all();
    const items = [...all.values()].map((s) => s.item);
    const [kit, product] = [firstKit(items, clientId), clientId ? onlyProduct(items, clientId) : null];
    return { kit: kit && all.get(kit.id)!, product: product && all.get(product.id)! };
  }

  private async whose(projectId: string): Promise<string | null> {
    return (await this.projects.belonging.of(projectId))?.id ?? null;
  }

  /** Whose something is that is saved or given to somebody. Without a word about it, it belongs to the client of the project it comes from. */
  private async owner(clientId: string | null | undefined, projectId?: string): Promise<string | null> {
    if (clientId) return (await this.projects.belonging.find(clientId)).id;
    return clientId === undefined && projectId ? this.whose(projectId) : null;
  }

  /** Something of another client is not there, as far as this project is concerned. */
  private async offered(id: string, of: string | null): Promise<Stored> {
    const stored = await this.find(id);
    if (!fits(stored.item, of)) throw notFound('That saved item', 'It is not kept for this project.');
    return stored;
  }

  /** With `within`, only the files that are used there. */
  private async bring({ item, media }: Stored, projectId: string, { arrived, within }: { arrived?: number; within?: Project }): Promise<Asset[]> {
    const known = await this.library.all(projectId);
    const wanted = within && new Set(mediaIn(within, Object.fromEntries(media.map(({ asset }) => [asset.id, asset]))));
    const assets: Asset[] = [];
    for (const record of media) {
      const { id } = record.asset;
      if (wanted && !wanted.has(id)) continue;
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
const kitOf = (stored: Stored | null): BrandKit | null => stored && (stored.content as BrandKit);
const productIn = (stored: Stored | null): Product | null => stored && (stored.content as Product);
/** Two things stand side by side in a list when they are of one kind and belong to the same client, or to none. */
const besides = (one: Stored['item'], other: Stored['item']): boolean => one.kind === other.kind && one.clientId === other.clientId;

async function keepPicture(folder: string, address: string): Promise<string> {
  const [, type, data] = PICTURE.exec(address) ?? [];
  if (!type || !data) throw new ServerError('invalid', 'The picture did not arrive in a form that can be kept.', 'Try again.', 422);
  const name = `picture.${type}`;
  await writeFile(join(folder, name), Buffer.from(data, 'base64'));
  return name;
}
