/** The media side as the rest of the server uses it: entries for things still being made, stored files and copies to send elsewhere. */
import { makeAsset, makeId, onVoice, type Asset, type MediaFile, type Project, type Transcript } from '@cutroom/core';
import { createWriteStream } from 'node:fs';
import { copyFile, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { setTimeout as wait } from 'node:timers/promises';
import { ServerError, type Media, type NewMedia, type PreparedFile, type SafeFetch } from './contracts';
import type { EventHub } from './events';
import { notFound, toServerError } from './errors';
import { exists, moveFile, moveInto, readJson, tempPath, writeAtomic } from './files';
import { readFontFile } from './fontfile';
import { describe, fail, settle, type Importer } from './importer';
import { TRANSCRIPT, type AssetRecord, type Library } from './library';
import type { Preparer } from './prepare';
import { probe, type Facts } from './probe';
import type { Projects } from './projects';
import { sniff } from './sniff';
import { fromUs, fromUser, type Ffmpeg } from './ffmpeg';

const MAX_DOWNLOAD = 10 * 1024 ** 3;
const DOWNLOAD_MS = 2 * 3_600_000;
/** How long a request for a picture waits for an import. */
const PATIENCE_MS = 10 * 60_000;

export class MediaService implements Media {
  constructor(
    private readonly library: Library, private readonly projects: Projects, private readonly importer: Importer, private readonly preparer: Preparer,
    private readonly ffmpeg: Ffmpeg, private readonly events: EventHub, private readonly fetch: SafeFetch,
  ) {}

  project(projectId: string): Promise<Project> {
    return this.projects.current(projectId);
  }

  reserve(projectId: string, fields: Partial<Asset> & Pick<Asset, 'kind' | 'name'>, extra: Partial<AssetRecord> = {}): Promise<Asset> {
    return this.library.add(projectId, { files: {}, edition: 0, ...extra, asset: makeAsset({ ...fields, id: makeId('ast'), files: {}, status: 'processing' }) });
  }

  async fulfil(projectId: string, assetId: string, media: NewMedia, patch: Partial<Asset> = {}): Promise<Asset> {
    const record = await this.library.find(projectId, assetId);
    if (record.files.original) {
      // The job was restarted after its file had already arrived.
      await this.library.change(projectId, assetId, (r) => void Object.assign(r.asset, patch, { id: assetId }));
      return this.importer.start(projectId, assetId);
    }
    const temp = tempPath(join(this.library.folder(projectId, assetId), 'original'));
    try {
      if ('url' in media) {
        await this.fetchAgain(media.url, temp, media.headers);
        if (media.soundOf) await this.giveSound(temp, media.soundOf);
      } else if ('bytes' in media) await writeFile(temp, media.bytes);
      else if (media.move) await moveFile(media.path, temp);
      else await copyFile(media.path, temp);
      return await this.store(projectId, assetId, temp, patch);
    } catch (error) {
      const { message, hint } = toServerError(error);
      await this.fail(projectId, assetId, [message, hint].filter(Boolean).join(' '));
      throw error;
    } finally {
      await rm(temp, { force: true });
    }
  }

  fail(projectId: string, assetId: string, message: string): Promise<Asset> {
    return this.library.change(projectId, assetId, (r) => fail(r, message));
  }

  note(projectId: string, assetId: string, facts: Partial<Asset>): Promise<Asset> {
    return this.library.change(projectId, assetId, (r) => void Object.assign(r.asset, facts, { id: assetId }));
  }

  async asset(projectId: string, assetId: string): Promise<Asset> {
    return this.library.asset(projectId, await this.library.find(projectId, assetId));
  }

  async file(projectId: string, assetId: string, file: MediaFile): Promise<string> {
    const path = this.library.path(projectId, await this.library.find(projectId, assetId), file);
    if (!path || !(await exists(path))) throw notFound('That file', file === 'original' ? 'It may have been moved. Import it again.' : 'It may still be in the making.');
    return path;
  }

  async prepare(projectId: string, assetId: string, as: 'image' | 'audio' | 'video', options: Parameters<Media['prepare']>[3] = {}): Promise<PreparedFile> {
    const record = await (as === 'audio' ? this.library.find(projectId, assetId) : this.presentable(projectId, assetId));
    const original = await this.file(projectId, assetId, 'original');
    const better = record.files.mezzanine && (await this.file(projectId, assetId, 'mezzanine'));
    return this.preparer.prepare({ original, better: better || null, record, folder: this.library.folder(projectId, assetId) }, as, options);
  }

  /** HDR, interlaced and drawn pictures only look right in the copy made for browsers, which may still be in the making. */
  private async presentable(projectId: string, assetId: string): Promise<AssetRecord> {
    for (const end = Date.now() + PATIENCE_MS; ; await wait(200)) {
      const record = await this.library.find(projectId, assetId);
      const { asset, facts, files } = record;
      if (asset.status !== 'processing' || !facts?.video || facts.playable || files.mezzanine || Date.now() > end) return record;
    }
  }

  async transcript(projectId: string, assetId: string): Promise<Transcript | null> {
    const { asset } = await this.library.find(projectId, assetId);
    const heard = await readJson<Transcript>(join(this.library.folder(projectId, assetId), TRANSCRIPT));
    return heard && { ...heard, words: onVoice(heard.words, asset.silences ?? []) };
  }

  async setTranscript(projectId: string, assetId: string, transcript: Transcript): Promise<Asset> {
    await this.library.find(projectId, assetId);
    await writeAtomic(join(this.library.folder(projectId, assetId), TRANSCRIPT), JSON.stringify({ ...transcript, assetId }));
    const asset = await this.library.change(projectId, assetId, (r) => void (r.asset.hasTranscript = transcript.words.length > 0));
    this.events.publish({ type: 'transcript', projectId, assetId });
    return asset;
  }

  // -------------------------------------------------------------------------------------------------------------------
  // For the import side

  /** Works out what a file is, gives it its final place and starts the import. The file is left alone when it cannot be used. */
  async store(projectId: string, assetId: string, temp: string, patch: Partial<Asset> = {}, called = ''): Promise<Asset> {
    const facts = await this.identify(temp, called);
    const { size } = await stat(temp);
    const name = `original.${facts.ext}`;
    await moveInto(temp, join(this.library.folder(projectId, assetId), name));
    await this.library.change(projectId, assetId, (r) => {
      r.files.original = name;
      if ('audio' in facts) {
        r.facts = facts;
        Object.assign(r.asset, patch, describe(facts, size, { ...r.asset, ...patch }), { id: assetId });
      } else {
        Object.assign(r.asset, patch, facts.asset, { id: assetId, sizeBytes: size });
        settle(r);
      }
    });
    return this.importer.start(projectId, assetId);
  }

  /** Facts of a playable file, or the ready-made description of a look, a font or, if it comes with a name, a document. Anything else is refused with the reason. */
  async identify(path: string, name = ''): Promise<Facts | { ext: string; asset: Partial<Asset> }> {
    const found = await sniff(path, name);
    if (found.type === 'document') return { ext: found.ext, asset: { kind: 'document', mime: found.mime } };
    if (found.type === 'lut') return { ext: 'cube', asset: { kind: 'lut', mime: 'text/plain' } };
    if (found.type === 'font') return { ext: found.ext, asset: { kind: 'font', mime: found.mime, font: await readFontFile(path) } };
    if (found.type === 'subtitles') throw new ServerError('unsupported', 'This is a subtitle file, not media.', undefined, 415);
    return probe(this.ffmpeg, path, found.type === 'still' ? found : undefined);
  }

  /** Puts the sound of one film under the picture of another. Neither is encoded again. */
  private async giveSound(film: string, from: string): Promise<void> {
    const both = tempPath(film);
    try {
      await this.ffmpeg.run([...fromUser(film), ...fromUs(from), '-map', '0:v:0', '-map', '1:a:0?', '-c', 'copy', '-movflags', '+faststart', '-f', 'mp4', both]);
      await moveFile(both, film);
    } finally {
      await rm(both, { force: true });
    }
  }

  /** Results of paid work are worth a few attempts: one dropped connection must not lose them. */
  private async fetchAgain(url: string, to: string, headers?: Record<string, string>): Promise<void> {
    for (let attempt = 1; ; attempt++) {
      try {
        await this.download(await this.request(url, headers), to);
        return;
      } catch (error) {
        const { code } = toServerError(error);
        if (attempt >= 4 || !['unreachable', 'timeout', 'busy'].includes(code)) throw error;
        await wait(1000 * 2 ** attempt);
      }
    }
  }

  /** Opens a download and turns a refusal by the other side into plain words. */
  async request(url: string, headers?: Record<string, string>, signal?: AbortSignal): Promise<Awaited<ReturnType<SafeFetch>>> {
    const response = await this.fetch(url, { maxBytes: MAX_DOWNLOAD, timeoutMs: DOWNLOAD_MS, ...(headers ? { headers } : {}), ...(signal ? { signal } : {}) });
    const { status } = response;
    if (status >= 200 && status < 300) return response;
    if (status === 404 || status === 410) throw new ServerError('not_found', 'There is no file at that address.', 'Check the link. It may have expired.', 404);
    if (status === 401 || status === 403) throw new ServerError('unsupported', `The other site refused the download (${status}).`, 'The link may have expired, or the file may need a login. Download it in your browser and drop it here.', 422);
    if (status === 429 || status >= 500) throw new ServerError('busy', `The other site could not send the file right now (${status}).`, 'Try again in a minute.', 502);
    throw new ServerError('unsupported', `The other site answered with an error (${status}).`, 'Download the file in your browser and drop it here.', 422);
  }

  async download({ body }: Pick<Awaited<ReturnType<SafeFetch>>, 'body'>, to: string, onBytes: (total: number) => void = () => {}): Promise<void> {
    let total = 0;
    const counted = async function* () {
      for await (const chunk of body) {
        total += chunk.length;
        onBytes(total);
        yield chunk;
      }
    };
    await pipeline(counted, createWriteStream(to));
  }
}
