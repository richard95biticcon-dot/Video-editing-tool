/** The addresses of clients, and of finding and placing projects, as described in @cutroom/core api.ts. */
import { LABEL_COLORS, LESSON_LENGTH, MOST_LESSONS, type ClientBody, type PlaceBody } from '@cutroom/core';
import { Hono } from 'hono';
import { z } from 'zod';
import { read } from './routes';
import type { MediaServices } from './services';

const name = z.string().trim().min(1, 'Give it a name').max(120);
const lesson = z.object({ id: z.string().min(1), text: z.string().trim().min(1).max(LESSON_LENGTH), at: z.number() });
const client = z.object({ name, color: z.enum(LABEL_COLORS), note: z.string().trim().max(2000).optional(), away: z.boolean().optional(), learned: z.array(lesson).max(MOST_LESSONS).optional() });
const place = z.object({ name: name.max(300).optional(), away: z.boolean().optional(), clientId: z.string().nullable().optional(), dress: z.boolean().optional() });

export function clientRoutes({ clients, finder }: MediaServices): Hono {
  const app = new Hono();
  app.get('/clients', async (c) => c.json(await clients.list()));
  app.post('/clients', async (c) => c.json(await clients.add((await read(c, client)) as ClientBody)));
  app.put('/clients/:id', async (c) => c.json(await clients.edit(c.req.param('id'), (await read(c, client.partial())) as Partial<ClientBody>)));
  app.delete('/clients/:id', async (c) => {
    await clients.remove(c.req.param('id'));
    return c.json({ ok: true });
  });
  app.put('/projects/:id/place', async (c) => c.json(await clients.place(c.req.param('id'), (await read(c, place)) as PlaceBody)));
  app.get('/search', async (c) => c.json(await finder.find((c.req.query('q') ?? '').slice(0, 200), c.req.raw.signal)));
  return app;
}
