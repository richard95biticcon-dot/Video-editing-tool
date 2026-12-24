/** The addresses of the media half, as described in @cutroom/core api.ts. */
import type { AnalysisKind, AssetRole, MediaFile, ProjectPages } from '@cutroom/core';
import type { HttpBindings } from '@hono/node-server';
import { Hono, type Context } from 'hono';
import { mkdir } from 'node:fs/promises';
import type { Readable } from 'node:stream';
import { finished } from 'node:stream/promises';
import { z } from 'zod';
import { ServerError } from './contracts';
import { notFound } from './errors';
import { exists } from './files';
import { MEDIA_POLICY, SHOWN_POLICY } from './guard';
import { transcriptShape, type AssetRecord } from './library';
import { sendFile, sendMade } from './serve';
import type { MediaServices } from './services';

type Env = { Bindings: HttpBindings };

const ROLES: Record<AssetRole, true> = {
  product: true, cutout: true, logo: true, 'talking-head': true, broll: true, testimonial: true, 'screen-recording': true, voiceover: true, music: true, sfx: true, reference: true, export: true,
};
const role = z.enum(Object.keys(ROLES) as [AssetRole, ...AssetRole[]]);
const binId = z.string().max(40).nullable();
/** What cut something out in the browser, and where somebody clicked for it. */
const madeBy = z.object({ model: z.string().max(100).optional(), points: z.string().max(4000).optional() });
const seconds = z.number().min(0);
const share = z.number().min(-10).max(10);

const newProject = z.object({ name: z.string().max(300), kind: z.enum(['ad', 'clip', 'edit']), template: z.string().max(40).optional(), client: z.string().max(40).optional(), product: z.string().max(40).nullable().optional() });
const label = z.object({ name: z.string().trim().min(1).max(120), note: z.string().trim().max(2000).optional() });
const savedProject = z.object({ rev: z.number().int(), project: z.looseObject({}) });
const download = z.object({ url: z.string().max(8000), name: z.string().max(1000).optional(), role: role.optional(), binId: binId.optional() });
const onDisk = z.object({ path: z.string().max(4000), into: z.string().max(300).optional() });
const look = z.object({ paths: z.array(z.string().max(4000)).max(10_000).optional(), folder: z.string().max(4000).optional(), names: z.array(z.string().max(1000)).max(20_000).optional() });
const analysis = z.object({ what: z.array(z.enum(['silence', 'scenes', 'worth', 'loudness', 'levels', 'beats', 'repeats', 'voice'] satisfies AnalysisKind[])).min(1) });
const stretches = z.array(z.object({ start: seconds, end: seconds })).max(1000).optional();
const faces = z.object({ interval: z.number().positive(), ranges: stretches, mouths: stretches, samples: z.array(z.array(z.object({ x: share, y: share, w: share, h: share, talk: z.number().optional() }))) });

const TYPES: Record<string, string> = { mp4: 'video/mp4', wav: 'audio/wav', jpg: 'image/jpeg', png: 'image/png', bin: 'application/octet-stream' };
const LARGE = new Set<MediaFile>(['original', 'proxy', 'mezzanine', 'audio', 'matte']);

export async function read<T>(c: Context, shape: z.ZodType<T>): Promise<T> {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    throw new ServerError('invalid', 'The request is not valid JSON.');
  }
  return shape.parse(body);
}

/** Takes in the rest of an upload before answering: a browser that is still sending does not hear an early answer. */
async function heard<T>(body: Readable, work: Promise<T>): Promise<T> {
  try {
    return await work;
  } finally {
    if (!body.readableEnded && !body.destroyed) await finished(body.resume(), { writable: false }).catch(() => {});
  }
}

export function apiRoutes({ projects, clients, packer, media, intake, layers, importer, analyzer, exporter, films, pages, remover, reveal, jobs, library, paths, config }: MediaServices): Hono<Env> {
  const app = new Hono<Env>();
  const one = '/projects/:id/assets/:assetId';
  const ids = (c: Context): [projectId: string, assetId: string] => [c.req.param('id')!, c.req.param('assetId')!];

  app.get('/health', (c) => c.json({ app: 'cutroom', version: config.version, pid: process.pid }));

  app.get('/projects', async (c) => c.json(await clients.summaries()));
  app.post('/projects', async (c) => c.json(await projects.create(await read(c, newProject))));
  app.post('/projects/open', async (c) => c.json(await heard(c.env.incoming, packer.open(c.env.incoming))));
  app.get('/projects/:id', async (c) => c.json(await projects.open(c.req.param('id'))));
  app.put('/projects/:id', async (c) => {
    const { rev, project } = await read(c, savedProject);
    return c.json(await projects.save(c.req.param('id'), { rev, project: project as never }));
  });
  app.delete('/projects/:id', async (c) => {
    await projects.remove(c.req.param('id'));
    return c.json({ ok: true });
  });
  app.post('/projects/:id/duplicate', async (c) => c.json(await projects.duplicate(c.req.param('id'), (await read(c, z.object({ backup: z.string().optional() }))).backup)));
  app.get('/projects/:id/pack', async (c) => c.json(await packer.look(c.req.param('id'))));
  app.get('/projects/:id/pack/file', async (c) => {
    const { name, ...made } = await packer.write(c.req.param('id'), c.req.query('small') === '1');
    return sendMade({ ...made, saveAs: name });
  });
  app.get('/projects/:id/backups', async (c) => c.json(await projects.backups(c.req.param('id'))));
  app.post('/projects/:id/backups', async (c) => c.json(await projects.saveVersion(c.req.param('id'), await read(c, label))));
  app.get('/projects/:id/backups/:backup', async (c) => c.json({ project: await projects.look(c.req.param('id'), c.req.param('backup')) }));
  app.put('/projects/:id/backups/:backup', async (c) => c.json(await projects.nameVersion(c.req.param('id'), c.req.param('backup'), await read(c, label))));
  app.delete('/projects/:id/backups/:backup', async (c) => {
    await projects.deleteVersion(c.req.param('id'), c.req.param('backup'));
    return c.json({ ok: true });
  });
  app.post('/projects/:id/restore', async (c) => c.json(await projects.restore(c.req.param('id'), (await read(c, z.object({ backup: z.string() }))).backup)));

  app.post('/projects/:id/assets', async (c) => {
    const { name = '', path, cutOf, ...rest } = c.req.query();
    const arrival = {
      name, ...(path ? { path } : {}), ...z.object({ role: role.optional(), binId: binId.optional() }).parse(rest),
      ...(cutOf ? { cutOut: { of: z.string().max(40).parse(cutOf), ...madeBy.parse(rest) } } : {}),
    };
    return c.json(await heard(c.env.incoming, intake.upload(c.req.param('id'), c.env.incoming, arrival)));
  });
  app.post('/projects/:id/assets/url', async (c) => c.json(await intake.url(c.req.param('id'), await read(c, download))));
  app.post('/projects/:id/assets/link', async (c) => {
    const { path, into } = await read(c, onDisk);
    return c.json(await intake.link(c.req.param('id'), path, into));
  });
  app.post('/projects/:id/assets/look', async (c) => c.json(await intake.look(await read(c, look))));
  app.post(`${one}/relink`, async (c) => c.json({ asset: await importer.relink(...ids(c), (await read(c, onDisk)).path) }));
  app.post(`${one}/analyze`, async (c) => c.json({ job: await analyzer.start(...ids(c), (await read(c, analysis)).what) }));
  app.put(`${one}/faces`, async (c) => {
    const found = await read(c, faces);
    return c.json({ asset: await library.change(...ids(c), (record) => void (record.asset.faces = found)) });
  });
  app.get(`${one}/transcript`, async (c) => {
    const found = await media.transcript(...ids(c));
    if (!found) throw notFound('A transcript of this media', 'Transcribe it first.');
    return c.json(found);
  });
  app.put(`${one}/transcript`, async (c) => c.json({ asset: await media.setTranscript(...ids(c), await read(c, transcriptShape)) }));
  app.post(`${one}/transcript`, async (c) => c.json({ asset: await heard(c.env.incoming, intake.transcript(...ids(c), c.env.incoming)) }));
  app.post(`${one}/retry`, async (c) => c.json({ asset: await importer.retry(...ids(c)) }));
  app.post(`${one}/cutout`, async (c) => {
    const { name, from, to, ...made } = c.req.query();
    const part = to === undefined ? undefined : z.object({ from: z.coerce.number().min(0), to: z.coerce.number() }).refine((p) => p.to > p.from).parse({ from, to });
    return c.json(await heard(c.env.incoming, intake.cutout(...ids(c), c.env.incoming, name, part, madeBy.parse(made))));
  });
  app.get(`${one}/layers`, async (c) => c.json(await layers.list(...ids(c))));
  app.get(`${one}/layers/:layer`, async (c) => {
    const picture = await layers.small(...ids(c), Number(c.req.param('layer')), c.req.raw.signal);
    if (!picture) throw notFound('A picture of this layer', 'Nothing of it can be seen in the design.');
    // The file of a media id never changes.
    return new Response(new Uint8Array(picture), { headers: { 'content-type': 'image/png', 'cache-control': 'private, max-age=86400', 'content-security-policy': MEDIA_POLICY } });
  });
  app.post(`${one}/layers/:layer`, async (c) => c.json(await layers.take(...ids(c), Number(c.req.param('layer')), c.req.raw.signal)));

  app.get('/projects/:id/exports', async (c) => c.json(await exporter.list(c.req.param('id'))));
  app.post('/projects/:id/exports', async (c) => c.json({ job: await exporter.start(c.req.param('id'), await read(c, z.unknown())) }));
  app.post('/projects/:id/exports/remove', async (c) => c.json(await remover.remove(c.req.param('id'), (await read(c, z.object({ jobIds: z.array(z.string()).min(1).max(10_000) }))).jobIds)));
  app.post('/projects/:id/exports/show', async (c) => {
    const id = c.req.param('id');
    if (!(await exists(paths.project(id)))) throw notFound('That project');
    const folder = paths.project(id, 'exports');
    await mkdir(folder, { recursive: true });
    await reveal(folder, true);
    return c.json({ ok: true });
  });
  app.post('/exports/:jobId/show', async (c) => {
    const id = c.req.param('jobId');
    await reveal((await (jobs.get(id)?.kind === 'page' ? pages : exporter).file(id)).path, false);
    return c.json({ ok: true });
  });
  app.put('/exports/:jobId/audio', async (c) => {
    await heard(c.env.incoming, exporter.audio(c.req.param('jobId'), c.env.incoming));
    return c.json({ ok: true });
  });
  app.put('/exports/:jobId/cover', async (c) => {
    await heard(c.env.incoming, exporter.cover(c.req.param('jobId'), c.env.incoming));
    return c.json({ ok: true });
  });
  app.post('/exports/:jobId/carry-on', async (c) => c.json(await exporter.carryOn(c.req.param('jobId'), (await read(c, z.object({ hand: z.string().max(200).optional() }))).hand)));
  app.post('/exports/:jobId/give-up', async (c) => c.json({ job: await exporter.giveUp(c.req.param('jobId'), await read(c, z.object({ message: z.string().min(1).max(4000), hint: z.string().max(4000).optional() }))) }));
  app.post('/exports/:jobId/finish', async (c) => c.json({ job: await exporter.finish(c.req.param('jobId')) }));
  for (const part of ['file', 'subtitles', 'cover'] as const) {
    app.get(`/exports/:jobId/${part}`, async (c) => {
      const { path, mime, name } = await exporter.file(c.req.param('jobId')!, part);
      return sendFile(c, { path, mime, cache: 'no-store', saveAs: name });
    });
  }

  app.post('/projects/:id/films', async (c) => c.json({ ready: await films.use(c.req.param('id'), (await read(c, z.object({ keys: z.array(z.string().max(40)).max(20_000) }))).keys) }));
  app.get('/projects/:id/films/:key', async (c) => sendFile(c, { path: await films.file(c.req.param('id'), c.req.param('key')), mime: TYPES.mp4!, cache: 'no-store', headers: { 'content-security-policy': MEDIA_POLICY } }));

  app.get('/projects/:id/pages', async (c) => {
    const id = c.req.param('id');
    return c.json({ videos: await pages.choices(id), made: await pages.made(id), pages: pages.sent(id) } satisfies ProjectPages);
  });
  app.post('/projects/:id/pages', async (c) => c.json(await pages.start(c.req.param('id'), await read(c, z.unknown()))));
  app.get('/pages/:jobId/file', async (c) => {
    const { path, name } = await pages.file(c.req.param('jobId'));
    const show = c.req.query('show') === '1';
    return sendFile(c, { path, mime: 'text/html; charset=utf-8', cache: 'no-store', ...(show ? {} : { saveAs: name }), headers: { 'content-security-policy': SHOWN_POLICY } });
  });

  app.post('/jobs/:id/cancel', async (c) => c.json({ job: await jobs.cancel(c.req.param('id')) }));
  app.post('/jobs/:id/retry', async (c) => c.json({ job: await jobs.retry(c.req.param('id')) }));
  app.delete('/jobs/:id', async (c) => {
    await jobs.dismiss(c.req.param('id'));
    return c.json({ ok: true });
  });
  return app;
}

/** GET /media/:projectId/:assetId/:file */
export function fileRoutes({ library }: MediaServices): Hono<Env> {
  return new Hono<Env>().get('/:projectId/:assetId/:file', async (c) => {
    const { projectId, assetId, file } = c.req.param();
    const record = await library.find(projectId, assetId);
    return sendMedia(c, record, file, (kind) => library.path(projectId, record, kind));
  });
}

/** Sends one of the files of a piece of media. Only names from our own list are opened; what was asked for never becomes part of a path. */
export function sendMedia(c: Context, { asset, files }: AssetRecord, wanted: string, pathOf: (kind: MediaFile, name: string) => string | null): Promise<Response> {
  const known = (Object.entries(files) as [MediaFile, string][]).find(([kind, name]) => wanted === name || wanted === kind);
  const path = known && pathOf(...known);
  if (!known || !path) throw notFound('That file');
  const mime = known[0] === 'original' ? asset.mime : TYPES[known[1].split('.').at(-1)!];
  return sendFile(c, { path, mime: mime || 'application/octet-stream', cache: LARGE.has(known[0]) ? 'no-store' : 'no-cache', headers: { 'content-security-policy': MEDIA_POLICY } });
}
