import { captionPreset, emptyBrand, emptyProduct, neutralGrade, type ImportResult, type OpenProject, type ProjectBackup, type ShelfItem, type ShelfItemOf, type ShelfUse } from '@cutroom/core';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { startServer, type RunningServer } from './server';
import { make, numbered, tempDir, testConfig, until } from './testing';

const dir = tempDir('shelf-routes');
// The AI half looks for keys and sign-ins. Tests must not find those of this computer.
for (const name of Object.keys(process.env)) if (/^ANTHROPIC_|_API_KEY$|_TOKEN$/.test(name)) delete process.env[name];
process.env.ANTHROPIC_CONFIG_DIR = join(dir, 'no-sign-in');

let server: RunningServer;
let picture: string;
let logoId: string;
let project: OpenProject['project'];

const send = (method: string, path: string, body?: string | Buffer, type = 'application/json') =>
  fetch(`http://127.0.0.1:${server.port}${path}`, { method, headers: method === 'GET' ? {} : { origin: `http://127.0.0.1:${server.port}`, 'x-cutroom': '1', 'content-type': type }, ...(body === undefined ? {} : { body: body as string }) });
async function ask<T>(method: string, path: string, body?: unknown): Promise<T> {
  const answer = await send(method, `/api${path}`, body === undefined ? undefined : JSON.stringify(body));
  expect(answer.status, `${method} ${path}`).toBe(200);
  return (await answer.json()) as T;
}

beforeAll(async () => {
  const webDir = join(dir, 'web');
  mkdirSync(webDir, { recursive: true });
  writeFileSync(join(webDir, 'index.html'), '<!doctype html><title>Cutroom</title>');
  server = await startServer({ ...testConfig(join(dir, 'data')), webDir });
  picture = make(join(dir, 'logo.png'), ...numbered(1), '-frames:v', '1');
  ({ project } = await ask<OpenProject>('POST', '/projects', { name: 'First', kind: 'ad' }));
  const uploaded = await send('POST', `/api/projects/${project.id}/assets?name=logo.png&role=logo`, readFileSync(picture), 'application/octet-stream');
  logoId = ((await uploaded.json()) as ImportResult).assets[0]!.id;
  await until(async () => (await server.services.media.asset(project.id, logoId)).status === 'ready', 'the import');
}, 30_000);
afterAll(() => server.close());

it('keeps a brand kit with its logo, shows both, and brings them into the next project', async () => {
  const content = { ...emptyBrand(), name: 'House', logoAssetId: logoId };
  const item = await ask<ShelfItemOf<'brand'>>('POST', '/shelf', { kind: 'brand', projectId: project.id, name: '  House  ', content, picture: `data:image/png;base64,${readFileSync(picture).toString('base64')}` });
  expect(item).toMatchObject({ kind: 'brand', name: 'House', files: 1, content });
  expect(await ask<ShelfItem[]>('GET', '/shelf')).toEqual([item]);
  for (const address of [item.pictureUrl!, item.assets[0]!.files.original!]) {
    const shown = await send('GET', address);
    expect(shown.headers.get('content-type')).toBe('image/png');
    expect(Buffer.from(await shown.arrayBuffer()).equals(readFileSync(picture))).toBe(true);
  }

  await ask('PUT', `/shelf/${item.id}`, { standard: true, note: 'Since May' });
  const next = await ask<OpenProject>('POST', '/projects', { name: 'Second', kind: 'edit' });
  expect(next.project.brand).toEqual(content);
  expect(Object.keys(next.project.assets)).toEqual([logoId]);
  expect(await ask<ShelfItem>('GET', `/shelf/${item.id}`)).toMatchObject({ standard: true, note: 'Since May' });
  const used = await ask<ShelfUse>('POST', `/shelf/${item.id}/use`, { projectId: next.project.id });
  expect(used.assets.map((a) => a.id)).toEqual([logoId]);

  await ask('DELETE', `/shelf/${item.id}`);
  expect(await ask<ShelfItem[]>('GET', '/shelf')).toEqual([]);
  expect((await send('GET', item.pictureUrl!)).status).toBe(404);
});

it('takes styles, looks, effects and products, and refuses what is none', async () => {
  const save = (kind: string, content: unknown) => send('POST', '/api/shelf', JSON.stringify({ kind, projectId: project.id, name: 'Mine', content }));
  const effects = [{ type: 'grain', enabled: true, params: { amount: 0.4 } }];
  const product = { ...emptyProduct(), name: 'Halden pan', price: '$79' };
  for (const [kind, content] of [['caption', captionPreset('punch')], ['look', neutralGrade()], ['effects', effects], ['product', product]] as const) {
    const answer = await save(kind, content);
    expect(answer.status, kind).toBe(200);
    expect(((await answer.json()) as ShelfItem).content).toEqual(content);
  }
  for (const [kind, content] of [['caption', { fill: 'red' }], ['look', 'warm'], ['effects', []], ['piece', { from: {} }], ['product', { ...product, name: ' ' }], ['nothing', {}]] as const) expect((await save(kind, content)).status, kind).toBe(422);
  expect((await send('POST', '/api/shelf', JSON.stringify({ kind: 'look', projectId: project.id, name: ' ', content: neutralGrade() }))).status).toBe(422);
  expect((await send('POST', '/api/shelf', JSON.stringify({ kind: 'look', projectId: project.id, name: 'Mine', content: neutralGrade(), picture: 'https://example.com/a.png' }))).status).toBe(422);
});

it('starts a project from a template and says when there is none', async () => {
  const template = await ask<ShelfItemOf<'template'>>('POST', '/shelf', { kind: 'template', projectId: project.id, name: 'Usual ad', withMedia: true });
  expect(template).toMatchObject({ facts: { project: 'ad' }, files: 1 });
  const made = await ask<OpenProject>('POST', '/projects', { name: 'From it', kind: 'edit', template: template.id });
  expect(made.project).toMatchObject({ name: 'From it', kind: 'ad' });
  expect(made.project.id).not.toBe(project.id);
  expect((await send('POST', '/api/projects', JSON.stringify({ name: 'From it', kind: 'edit', template: 'shf_missing00' }))).status).toBe(404);
});

it('names, shows, copies, brings back and deletes versions', async () => {
  const base = `/projects/${project.id}`;
  const opened = await ask<OpenProject>('GET', base);
  const { rev } = await ask<{ rev: number }>('PUT', base, { project: opened.project, rev: opened.rev });
  const version = await ask<ProjectBackup>('POST', `${base}/backups`, { name: 'Before the call', note: 'No price yet' });
  await ask('PUT', base, { project: { ...opened.project, name: 'Changed' }, rev });
  expect(await ask<{ project: OpenProject['project'] }>('GET', `${base}/backups/${version.id}`)).toMatchObject({ project: { name: 'First', assets: { [logoId]: { name: 'logo.png' } } } });
  expect(await ask<ProjectBackup>('PUT', `${base}/backups/${version.id}`, { name: 'Before the second call' })).toEqual({ id: version.id, savedAt: version.savedAt, sizeBytes: version.sizeBytes, name: 'Before the second call' });
  expect((await ask<OpenProject>('POST', `${base}/duplicate`, { backup: version.id })).project).toMatchObject({ name: 'Changed (Before the second call)', assets: { [logoId]: { name: 'logo.png' } } });
  expect((await ask<OpenProject>('POST', `${base}/restore`, { backup: version.id })).project.name).toBe('First');
  expect((await ask<ProjectBackup[]>('GET', `${base}/backups`)).filter((v) => v.name).map((v) => v.name)).toEqual(['Before the second call']);
  await ask('DELETE', `${base}/backups/${version.id}`);
  expect((await ask<ProjectBackup[]>('GET', `${base}/backups`)).some((v) => v.id === version.id)).toBe(false);
  expect((await send('GET', `/api${base}/backups/${version.id}`)).status).toBe(404);
});
