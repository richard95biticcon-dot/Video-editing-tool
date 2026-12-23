/** The addresses of the shelf, as described in @cutroom/core api.ts. */
import type { SaveToShelfBody } from '@cutroom/core';
import { Hono } from 'hono';
import { join } from 'node:path';
import { z } from 'zod';
import { MEDIA_POLICY } from './guard';
import { read, sendMedia } from './routes';
import { sendFile } from './serve';
import type { MediaServices } from './services';

const name = z.string().trim().min(1, 'Give it a name').max(120);
const note = z.string().trim().max(2000);
const font = z.string().min(1);
const timeline = z.looseObject({ tracks: z.array(z.looseObject({ clips: z.array(z.looseObject({})) })) });
const common = { projectId: z.string(), name, note: note.optional(), picture: z.string().max(6 << 20).optional(), replaces: z.string().optional(), clientId: z.string().nullable().optional() };

/** Only as much as the shelf itself relies on. The edits check the rest when something is used. */
const saving = z.discriminatedUnion('kind', [
  z.object({ ...common, kind: z.literal('caption'), content: z.looseObject({ preset: z.string(), font }) }),
  z.object({ ...common, kind: z.literal('title'), content: z.looseObject({ text: z.string(), style: z.looseObject({ font }) }) }),
  z.object({ ...common, kind: z.literal('look'), content: z.looseObject({ exposure: z.number(), lut: z.string().nullable() }) }),
  z.object({ ...common, kind: z.literal('effects'), content: z.array(z.looseObject({ type: z.string(), enabled: z.boolean(), params: z.looseObject({}) })).min(1).max(100) }),
  z.object({ ...common, kind: z.literal('piece'), content: z.object({ from: timeline, sequences: z.record(z.string(), timeline) }) }),
  z.object({ ...common, kind: z.literal('brand'), content: z.looseObject({ name: z.string(), colors: z.array(z.string()), headingFont: font, bodyFont: font, captionPreset: z.string() }) }),
  z.object({ ...common, kind: z.literal('product'), content: z.looseObject({ name: z.string().trim().min(1, 'Give the product a name'), price: z.string(), offer: z.string(), proof: z.array(z.looseObject({})), audiences: z.array(z.looseObject({})), imageAssetIds: z.array(z.string()) }) }),
  z.object({ ...common, kind: z.literal('macro'), content: z.object({ steps: z.array(z.object({ name: z.string(), input: z.looseObject({}), half: z.enum(['picture', 'sound']).optional() })).min(1).max(200) }) }),
  z.object({ ...common, kind: z.literal('template'), withMedia: z.boolean() }),
]);
const change = z.object({ name: name.optional(), note: note.optional(), standard: z.boolean().optional(), clientId: z.string().nullable().optional() });

export function shelfRoutes({ shelf }: MediaServices): Hono {
  const app = new Hono();
  app.get('/shelf', async (c) => c.json(await shelf.list(c.req.query('project'))));
  app.post('/shelf', async (c) => c.json(await shelf.save((await read(c, saving)) as SaveToShelfBody)));
  app.get('/shelf/:id', async (c) => c.json(await shelf.get(c.req.param('id'))));
  app.put('/shelf/:id', async (c) => c.json(await shelf.change(c.req.param('id'), await read(c, change))));
  app.delete('/shelf/:id', async (c) => {
    await shelf.remove(c.req.param('id'));
    return c.json({ ok: true });
  });
  app.post('/shelf/:id/use', async (c) => c.json(await shelf.use(c.req.param('id'), (await read(c, z.object({ projectId: z.string() }))).projectId)));
  app.get('/shelf/:id/picture', async (c) => sendFile(c, { ...(await shelf.picture(c.req.param('id'))), cache: 'no-cache', headers: { 'content-security-policy': MEDIA_POLICY } }));
  app.get('/shelf/:id/media/:assetId/:file', async (c) => {
    const { record, folder } = await shelf.media(c.req.param('id'), c.req.param('assetId'));
    return sendMedia(c, record, c.req.param('file'), (_kind, name) => join(folder, name));
  });
  return app;
}
