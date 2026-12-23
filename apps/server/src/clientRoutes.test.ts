import { emptyBrand, type Client, type OpenProject, type ProjectFound, type ProjectSummary, type ShelfItem } from '@cutroom/core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { startServer, type RunningServer } from './server';
import { tempDir, testConfig } from './testing';

const dir = tempDir('client-routes');
// The AI half looks for keys and sign-ins. Tests must not find those of this computer.
for (const name of Object.keys(process.env)) if (/^ANTHROPIC_|_API_KEY$|_TOKEN$/.test(name)) delete process.env[name];
process.env.ANTHROPIC_CONFIG_DIR = join(dir, 'no-sign-in');

let server: RunningServer;
const send = (method: string, path: string, body?: unknown) =>
  fetch(`http://127.0.0.1:${server.port}/api${path}`, { method, headers: method === 'GET' ? {} : { origin: `http://127.0.0.1:${server.port}`, 'x-cutroom': '1', 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
async function ask<T>(method: string, path: string, body?: unknown): Promise<T> {
  const answer = await send(method, path, body);
  expect(answer.status, `${method} ${path}`).toBe(200);
  return (await answer.json()) as T;
}

beforeAll(async () => {
  const webDir = join(dir, 'web');
  mkdirSync(webDir, { recursive: true });
  writeFileSync(join(webDir, 'index.html'), '<!doctype html><title>Cutroom</title>');
  server = await startServer({ ...testConfig(join(dir, 'data')), webDir });
}, 30_000);
afterAll(() => server.close());

it('makes a client, begins and moves its projects, finds them, and shows each project only what is its own', async () => {
  const halden = await ask<Client>('POST', '/clients', { name: ' Halden ', color: 'blue' });
  const osmo = await ask<Client>('POST', '/clients', { name: 'Osmo Tea', color: 'green', note: 'Slow and warm' });
  expect(await ask('GET', '/clients')).toEqual([halden, osmo]);
  expect(halden).toMatchObject({ name: 'Halden', color: 'blue' });

  const { project, client } = await ask<OpenProject>('POST', '/projects', { name: 'Bottle ads', kind: 'ad', client: halden.id });
  expect(client).toEqual(halden);
  const learned = [{ id: 'les_a', text: 'Never say cheap', at: 5 }];
  Object.assign(halden, await ask<Client>('PUT', `/clients/${halden.id}`, { learned }));
  expect(halden).toMatchObject({ name: 'Halden', learned });
  expect((await send('PUT', `/clients/${halden.id}`, { learned: [{ id: 'les_b', text: '  ', at: 5 }] })).status).toBe(422);
  expect((await ask<OpenProject>('GET', `/projects/${project.id}`)).client).toEqual(halden);
  const kit = await ask<ShelfItem>('POST', '/shelf', { kind: 'brand', projectId: project.id, name: 'Halden', content: { ...emptyBrand(), name: 'Halden' } });
  expect(kit.clientId).toBe(halden.id);

  const other = await ask<OpenProject>('POST', '/projects', { name: 'Spring', kind: 'ad', client: osmo.id });
  expect(await ask('GET', `/shelf?project=${other.project.id}`)).toEqual([]);
  expect(await ask<ShelfItem[]>('GET', `/shelf?project=${project.id}`)).toHaveLength(1);
  expect((await send('POST', `/shelf/${kit.id}/use`, { projectId: other.project.id })).status).toBe(404);

  expect(await ask<ProjectSummary>('PUT', `/projects/${other.project.id}/place`, { name: 'Spring ads', clientId: halden.id, dress: true })).toMatchObject({ name: 'Spring ads', clientId: halden.id });
  expect((await ask<ProjectSummary[]>('GET', '/projects')).map((p) => p.clientId)).toEqual([halden.id, halden.id]);
  expect((await ask<ProjectFound[]>('GET', '/search?q=spring%20halden')).map((p) => p.id)).toEqual([other.project.id]);

  expect((await send('DELETE', `/clients/${halden.id}`)).status).toBe(409);
  await ask('DELETE', `/clients/${osmo.id}`);
  expect((await ask<Client>('PUT', `/clients/${halden.id}`, { away: true })).away).toBe(true);
});

it('refuses what makes no sense, and says why', async () => {
  expect((await send('POST', '/clients', { name: '  ', color: 'blue' })).status).toBe(422);
  // Violet means made by AI.
  expect((await send('POST', '/clients', { name: 'Violet', color: 'violet' })).status).toBe(422);
  expect((await send('PUT', '/clients/cli_zzzzzzz', { name: 'Nobody' })).status).toBe(404);
  expect((await send('POST', '/projects', { name: 'Lost', kind: 'ad', client: 'cli_zzzzzzz' })).status).toBe(404);
  expect((await send('PUT', '/projects/prj_zzzzzzzzzz/place', { away: true })).status).toBe(404);
});
