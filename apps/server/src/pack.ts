/**
 * A whole project as one file, to keep it or to take it to another computer: a tar archive with the document, the versions that have a
 * name, and all media. Linked files come along, because the other computer does not have them. Finished exports stay behind.
 *
 * Whoever made such a file may mean harm. So nothing in it decides where something is written or which other file of this computer is
 * read, and what its media are is found out here again.
 */
import { isId, makeId, MEDIA_FILES, PACK_ENDING, PACK_MARK, unasked, type Asset, type MediaFile, type OpenProject, type PackFacts, type Project } from '@cutroom/core';
import { mkdir, open, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Readable } from 'node:stream';
import { z } from 'zod';
import { ServerError } from './contracts';
import { moveInto, safeName } from './files';
import { TRANSCRIPT, transcriptShape, type AssetRecord, type Library } from './library';
import type { Paths } from './paths';
import type { NamedVersion, Projects } from './projects';
import { tar, TarError, tarSize, untar, type TarFile, type Unpacked } from './tar';

const FORMAT = 1;
const DOCUMENT = 'project.json';
const NOTES = 'asset.json';
/** Longer than any document, short enough to be read at once. */
const MAX_TEXT = 256 * 2 ** 20;
/** Made from the original, so the file can do without. */
const AGAIN: ReadonlySet<string> = new Set<MediaFile>(['proxy', 'mezzanine', 'audio', 'peaks', 'thumbs']);

const mark = z.object({ app: z.literal('cutroom'), format: z.number() });
const document = z.looseObject({}) as unknown as z.ZodType<Project>;
const version = z.object({ id: z.string().regex(/^\d{10,16}-\d{1,9}$/), name: z.string().min(1).max(120), note: z.string().max(2000).optional(), project: document });
const notes = z.object({
  asset: z.looseObject({ id: z.string(), kind: z.enum(['video', 'audio', 'image', 'lut', 'font', 'document']), name: z.string(), createdAt: z.number() }),
  files: z.partialRecord(z.enum(MEDIA_FILES), z.string()).refine((files) => Object.entries(files).every(([file, name]) => new RegExp(`^${file}\\.[a-z0-9]{1,8}$`).test(name!))),
  clear: z.boolean().optional(),
});

const damaged = (why: string): ServerError => new ServerError('damaged', `This project file cannot be opened. ${why}`, 'Copy or download it again from where it came from, and open that copy.', 422);
const stranger = (): ServerError => new ServerError('unsupported', 'This is not a project that was saved by Cutroom.', `Projects end in ${PACK_ENDING}. Open a project first to import a picture, video or sound into it.`, 415);

interface Contents {
  project: Project;
  files: TarFile[];
  small: TarFile[];
  media: number;
  versions: number;
  lost: string[];
  unfinished: string[];
}

export class Packer {
  constructor(private readonly paths: Paths, private readonly library: Library, private readonly projects: Projects) {}

  async look(projectId: string): Promise<PackFacts> {
    const { project, files, small, media, versions, lost, unfinished } = await this.contents(projectId);
    return { name: nameOf(project), sizeBytes: tarSize(files), smallBytes: tarSize(small), files: media, versions, lost, unfinished };
  }

  /** The file itself. Nothing is written to the disk for it, so a project may be larger than the space that is left. */
  async write(projectId: string, small = false): Promise<{ name: string; sizeBytes: number; body: Readable }> {
    const contents = await this.contents(projectId);
    const files = small ? contents.small : contents.files;
    return { name: nameOf(contents.project), sizeBytes: tarSize(files), body: tar(files) };
  }

  /** Makes a new project of a file that is still arriving. When something is wrong with it, nothing of it stays behind. */
  async open(source: AsyncIterable<Buffer>): Promise<OpenProject> {
    const folder = join(this.paths.opening, makeId('prj'));
    await mkdir(folder, { recursive: true });
    try {
      const { project, versions } = await this.unpack(source, folder);
      return await this.projects.adopt(project, versions, (projectId) => moveInto(folder, this.paths.project(projectId, 'media')));
    } catch (error) {
      throw error instanceof TarError ? damaged(error.message) : error;
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  }

  // -------------------------------------------------------------------------------------------------------------------

  private async contents(projectId: string): Promise<Contents> {
    const project = await this.projects.current(projectId);
    const named = (await this.projects.backups(projectId)).filter((b) => b.name !== undefined);
    const versions = await Promise.all(named.map(async ({ id, name, note }) => ({ id, name, note, project: await this.projects.look(projectId, id) })));
    const wanted = Object.assign({}, ...versions.map((v) => v.project.assets), project.assets) as Project['assets'];
    const records = await this.library.all(projectId);
    const texts = [text(PACK_MARK, { app: 'cutroom', format: FORMAT }), text(DOCUMENT, portable(project)), ...versions.map((v) => text(`versions/${v.id}.json`, { ...v, project: portable(v.project) }))];
    const [files, small, lost, unfinished] = [[...texts], [...texts], [] as string[], [] as string[]];
    let media = 0;
    for (const { id, name, status } of Object.values(wanted)) {
      const record = records.get(id);
      const found = record ? await this.filesOf(projectId, record) : {};
      if (!record || !found.original) {
        (['processing', 'uploading'].includes(status) ? unfinished : lost).push(name);
        continue;
      }
      media++;
      const asset = placeless(record.asset);
      for (const list of [files, small]) {
        // The matte of a cut-out was worked out in a browser and fits these copies, so there they stay together.
        const kept = Object.entries(found).filter(([file]) => list === files || !AGAIN.has(file) || record.files.matte);
        const names = Object.fromEntries(kept.flatMap(([file]) => (file === TRANSCRIPT ? [] : [[file, record.files[file as MediaFile]]])));
        list.push(text(`media/${id}/${NOTES}`, { asset, files: names, clear: record.clear }), ...kept.map(([, file]) => file));
      }
    }
    return { project, files, small, media, versions: versions.length, lost, unfinished };
  }

  /** What is there of a piece of media, by what it is. */
  private async filesOf(projectId: string, record: AssetRecord): Promise<Record<string, TarFile>> {
    const { id } = record.asset;
    const all = Object.entries(record.files).map(([file, name]) => [file, name, this.library.path(projectId, record, file as MediaFile)!] as const);
    const out: Record<string, TarFile> = {};
    for (const [file, name, from] of [...all, [TRANSCRIPT, TRANSCRIPT, this.paths.asset(projectId, id, TRANSCRIPT)] as const]) {
      const size = await stat(from).then((s) => (s.isFile() ? s.size : null), () => null);
      if (size) out[file] = { name: `media/${id}/${name}`, size, from };
    }
    return out;
  }

  private async unpack(source: AsyncIterable<Buffer>, folder: string): Promise<{ project: Project; versions: NamedVersion[] }> {
    let begun = false;
    let project: Project | undefined;
    const versions: NamedVersion[] = [];
    const media = new Map<string, { known: z.infer<typeof notes>; here: Set<string> }>();
    try {
      for await (const file of untar(source)) {
        const [, id = '', name = ''] = /^media\/(\w+)\/([\w.]+)$/.exec(file.name) ?? [];
        if (!begun) {
          if (file.name !== PACK_MARK) throw stranger();
          if ((await json(file, mark)).format > FORMAT) throw new ServerError('newer', 'This project was saved by a newer version of Cutroom.', 'Update Cutroom to open it.', 409);
          begun = true;
        } else if (file.name === DOCUMENT) project = await json(file, document);
        else if (/^versions\/[\d-]+\.json$/.test(file.name)) versions.push(await json(file, version) as NamedVersion);
        else if (name === NOTES && isId(id, 'ast') && !media.has(id)) {
          const known = await json(file, notes);
          if (known.asset.id !== id) throw damaged('Its notes about the media do not fit together.');
          await mkdir(join(folder, id));
          media.set(id, { known, here: new Set() });
        } else {
          const item = media.get(id);
          if (!item || item.here.has(name)) throw damaged(`It holds something that does not belong there: ${file.name.slice(0, 80)}.`);
          item.here.add(name);
          if (name === TRANSCRIPT) await writeFile(join(folder, id, name), JSON.stringify({ ...(await json(file, transcriptShape)), assetId: id }));
          else if (Object.values(item.known.files).includes(name)) await store(file, join(folder, id, name));
          else throw damaged(`It holds something that does not belong there: ${file.name.slice(0, 80)}.`);
        }
      }
    } catch (error) {
      // Whatever else it may be: a file that does not even begin like a project is none.
      throw !begun && error instanceof TarError ? stranger() : error;
    }
    if (!project) throw damaged('It ends too early.');
    for (const [id, { known, here }] of media) {
      if (!known.files.original || !here.has(known.files.original)) throw damaged(`"${known.asset.name}" is not complete.`);
      const record = {
        asset: placeless(known.asset as unknown as Asset), files: Object.fromEntries(Object.entries(known.files).filter(([, name]) => here.has(name!))), edition: 0, unseen: true,
        ...(known.clear === undefined ? {} : { clear: known.clear }),
        // Only a saved version uses it.
        ...(project.assets?.[id] ? {} : { trashedAt: Date.now() }),
      } as unknown as AssetRecord;
      await writeFile(join(folder, id, NOTES), JSON.stringify(record));
    }
    return { project: unasked(project), versions: versions.map((v) => ({ ...v, project: unasked(v.project) })) };
  }
}

/** Without where its files are on this computer, which is no use on another one and nobody's business. What went wrong with one may say it too, and is found out again. */
const placeless = ({ linkedPath: _path, error: _error, ...asset }: Asset): Asset => ({ ...asset, files: {} });
const portable = (project: Project): Project => ({ ...project, assets: Object.fromEntries(Object.entries(project.assets).map(([id, asset]) => [id, placeless(asset)])) });

const nameOf = (project: Project): string => `${safeName(project.name)}${PACK_ENDING}`;

function text(name: string, value: unknown): TarFile {
  const from = Buffer.from(JSON.stringify(value));
  return { name, size: from.length, from };
}

async function json<T>({ name, size, body }: Unpacked, shape: z.ZodType<T>): Promise<T> {
  if (size > MAX_TEXT) throw damaged(`${name} is far too long.`);
  const parts: Buffer[] = [];
  for await (const part of body) parts.push(part);
  try {
    return shape.parse(JSON.parse(Buffer.concat(parts).toString('utf8')));
  } catch {
    throw damaged(`${name} cannot be read.`);
  }
}

async function store({ body }: Unpacked, path: string): Promise<void> {
  const file = await open(path, 'wx');
  try {
    for await (const part of body) await file.writeFile(part);
  } finally {
    await file.close();
  }
}
