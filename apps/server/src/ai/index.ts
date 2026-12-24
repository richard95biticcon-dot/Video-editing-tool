/**
 * The AI half of the server: keys, settings and spend, the models and what is made with them, whether their services still
 * take them so, voices, stock footage, product pages and the way to Claude. Addresses and payloads are described in @cutroom/core api.ts.
 */
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { Job, ProviderId, ProviderStatus, Settings } from '@cutroom/core';
import { Hono } from 'hono';
import { z } from 'zod';
import { ServerError, type CreateAi } from '../contracts';
import { toServerError } from '../errors';
import { Ffmpeg } from '../ffmpeg';
import { safeFetch } from '../net';
import { readBody } from './body';
import { CAPABILITIES, VENDORS } from './catalog';
import { Claude, anthropic } from './claude';
import { Connections } from './connections';
import { Generator, Question, Request } from './generate';
import { VendorError } from './http';
import { KeyStore } from './keys';
import type { Provider, Vendor } from './model';
import { readProductPage } from './productPage';
import { ModelCheckup } from './published';
import { Runner } from './runner';
import { Patch, SettingsStore } from './settings';
import { SpendLedger } from './spend';
import { SoundBody, SoundQuery, Sounds } from './sounds';
import { ImportBody, SearchQuery, Stock } from './stock';
import { CloneBody, Voices } from './voices';

const KeyBody = z.strictObject({ key: z.string().max(10_000).nullable() });
const PageBody = z.strictObject({ url: z.string().max(4000) });
const CheckBody = z.strictObject({ provider: z.string().max(40).optional() });
const SHOWN_CHARGES = 200;

const isUnfinished = ({ status }: Job): boolean => status === 'queued' || status === 'running';

export const createAi: CreateAi = async ({ config, events, jobs, media, clients }) => {
  const tempDir = join(config.dataDir, 'ai-temp');
  await mkdir(tempDir, { recursive: true });
  const ffmpeg = new Ffmpeg(config.ffmpeg, config.ffprobe);
  const vendors = VENDORS.filter((v) => v.id !== 'local');
  const cards: Provider[] = [anthropic, ...vendors];

  const settings = await SettingsStore.open(config.dataDir);
  const keys = await KeyStore.open(config.dataDir, Object.fromEntries(cards.map(({ id, env }) => [id, env])));
  const spend: SpendLedger = await SpendLedger.open(join(config.dataDir, 'spend.jsonl'), {
    budget: () => settings.value.monthlyBudget,
    pending: (except) => jobs.list().reduce((sum, job) => (isUnfinished(job) && job.id !== except && !spend.has(job.id) ? sum + (job.estimateUsd ?? 0) : sum), 0),
    changed: (summary) => events.publish({ type: 'spend', spend: summary }),
  });

  keys.onVerdict = () => events.publish({ type: 'settings' });
  const connections = new Connections(keys);
  const checkup = await ModelCheckup.open(config.dataDir, connections);
  const services = { config, events, jobs, media };
  const generator = new Generator({ services, connections, spend, settings, troubled: checkup.trouble });
  const runner = new Runner({ services, ffmpeg, connections, spend, tempDir });
  const voices = new Voices({ connections, media, ffmpeg, tempDir });
  const stock = new Stock(connections, media);
  const sounds = new Sounds(media);
  const claude = new Claude({ keys, spend, model: () => settings.value.claudeModel });
  await runner.tidy();

  async function current(): Promise<Settings> {
    const [info, login] = await Promise.all([ffmpeg.info(), claude.status()]);
    const providers = cards.map(({ id, name, unlocks, keyUrl, keyHint }): ProviderStatus => ({ id, name, unlocks, keyUrl, keyHint, ...(id === 'anthropic' ? login : keys.status(id)) }));
    return { providers, ...settings.value, dataDir: config.dataDir, ffmpeg: info && { version: info.version, encoders: [...info.encoders] } };
  }

  const card = (id: string): Provider => {
    const found = cards.find((p) => p.id === id);
    if (!found) throw new ServerError('not_found', `There is no service called “${id}” that takes a key.`, undefined, 404);
    return found;
  };

  const app = new Hono();
  app.get('/settings', async (c) => c.json(await current()));
  app.put('/settings', async (c) => {
    await settings.change(await readBody(c, Patch));
    events.publish({ type: 'settings' });
    return c.json(await current());
  });
  app.put('/settings/keys/:provider', async (c) => {
    const { id } = card(c.req.param('provider'));
    await keys.set(id, (await readBody(c, KeyBody)).key);
    voices.forget(id);
    events.publish({ type: 'settings' });
    return c.json(await current());
  });
  app.post('/settings/keys/:provider/test', async (c) => {
    const { id, name } = card(c.req.param('provider'));
    const key = keys.get(id);
    try {
      const vendor = vendors.find((v): v is Vendor => v.id === id);
      const message = await (vendor ? vendor.test(connections.open(vendor)) : claude.test());
      keys.judged(id, key, true);
      return c.json({ ok: true, message });
    } catch (error) {
      const { message, hint } = toServerError(error);
      // Whoever reads this is in the settings already.
      if (error instanceof VendorError && error.trouble === 'key') return c.json({ ok: false, message: `${message} Copy it from ${name} once more, or make a new one there.` });
      return c.json({ ok: false, message: [message, hint].filter(Boolean).join(' ') });
    }
  });
  app.get('/spend', (c) => c.json({ ...spend.summary(), entries: spend.newest(SHOWN_CHARGES) }));

  app.get('/ai/models', (c) => c.json(generator.models(z.enum(CAPABILITIES).optional().parse(c.req.query('capability')))));
  app.get('/ai/models/check', (c) => c.json(checkup.last));
  app.post('/ai/models/check', async (c) => {
    const { provider } = await readBody(c, CheckBody);
    const found = await checkup.run(provider === undefined ? undefined : card(provider).id);
    // A model that its service would refuse is not picked by itself any more.
    events.publish({ type: 'settings' });
    return c.json(found);
  });
  app.post('/ai/estimate', async (c) => c.json(await generator.estimate(await readBody(c, Question))));
  app.post('/ai/generate', async (c) => c.json(await generator.generate(await readBody(c, Request))));
  app.get('/ai/voices', async (c) => {
    const [all, projectId] = [await voices.list(c.req.query('provider') as ProviderId | undefined), c.req.query('project')];
    return c.json(clients && projectId ? await clients.voicesFor(projectId, all) : all);
  });
  app.get('/ai/voices/sample', async (c) => c.body(new Uint8Array(await voices.sample(c.req.query('voice') ?? '')), 200, { 'content-type': 'audio/wav', 'cache-control': 'private, max-age=3600' }));
  app.post('/ai/voices', async (c) => {
    const body = await readBody(c, CloneBody);
    const voice = await voices.clone(body);
    return c.json(clients ? await clients.keepVoice(body.projectId, voice) : voice);
  });
  app.get('/ai/avatars', async (c) => c.json(await voices.presenters()));
  app.get('/stock', async (c) => c.json(await stock.search(SearchQuery.parse(c.req.query()))));
  app.post('/projects/:id/assets/stock', async (c) => c.json(await stock.bringIn(c.req.param('id'), (await readBody(c, ImportBody)).item)));
  app.get('/sounds', async (c) => c.json(await sounds.search(SoundQuery.parse(c.req.query()))));
  app.post('/projects/:id/assets/sound', async (c) => c.json(await sounds.bringIn(c.req.param('id'), await readBody(c, SoundBody))));
  app.post('/ai/product-page', async (c) => c.json(await readProductPage(safeFetch, (await readBody(c, PageBody)).url)));
  app.post('/ai/claude', (c) => claude.reply(c));

  return { routes: app, keys, spend };
};
