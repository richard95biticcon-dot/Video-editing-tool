import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BRAND, type Catalog, type PublicConfig } from '@guild/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { ConfigError, findRepoRoot, loadConfig } from '../src/core/config.ts';
import { type TestApp, FIXTURE, FIXTURE_CONTENT_DIR, createTestApp } from '../src/testing.ts';

let t: TestApp;
const temporary: string[] = [];
const tempDir = (): string => {
  const dir = mkdtempSync(join(tmpdir(), 'guild-config-'));
  temporary.push(dir);
  return dir;
};
afterEach(async () => {
  await t?.close();
  for (const dir of temporary.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('GET /api/health', () => {
  it('reports status, version and the number of published lessons without auth', async () => {
    t = createTestApp();
    const res = await t.anon.get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, data: { status: 'ok', version: '0.1.0', lessons: FIXTURE.lessons.length } });
  });
});

describe('GET /api/config', () => {
  it('describes registration, features and the library to anyone', async () => {
    t = createTestApp();
    const res = await t.anon.get<PublicConfig>('/api/config');
    expect(res.data).toEqual({
      registrationOpen: true,
      inviteOnly: false,
      features: { ai: false, billing: false },
      library: { tracks: 2, lessons: 6 },
      publicUrl: 'http://localhost',
      supportEmail: BRAND.supportEmail,
      legal: { terms: false, privacy: false },
    });
  });

  it('gives no public address when the operator has not set one', async () => {
    t = createTestApp({ publicUrl: undefined });
    expect((await t.anon.get<PublicConfig>('/api/config')).data.publicUrl).toBeNull();
  });

  it('reflects feature flags set by modules, including ones that change at runtime', async () => {
    t = createTestApp();
    let connected = false;
    t.ctx.features.set('ai', () => connected);
    t.ctx.features.set('billing', true);
    expect((await t.anon.get<PublicConfig>('/api/config')).data.features).toEqual({ ai: false, billing: true });
    connected = true;
    expect((await t.anon.get<PublicConfig>('/api/config')).data.features).toEqual({ ai: true, billing: true });
  });

  it('reflects the registration mode once the first member exists', async () => {
    t = createTestApp({ registration: 'invite' });
    expect((await t.anon.get<PublicConfig>('/api/config')).data).toMatchObject({ registrationOpen: true, inviteOnly: false });
    await t.signUp();
    expect((await t.anon.get<PublicConfig>('/api/config')).data).toMatchObject({ registrationOpen: true, inviteOnly: true });
    t.ctx.registration.setMode('closed');
    expect((await t.anon.get<PublicConfig>('/api/config')).data).toMatchObject({ registrationOpen: false, inviteOnly: false });
  });
});

describe('GET /api/catalog and the content service', () => {
  it('lists categories and tracks with counts of published lessons only', async () => {
    t = createTestApp();
    const res = await t.anon.get<Catalog>('/api/catalog');
    expect(res.status).toBe(200);
    expect(res.data.categories).toEqual([
      { id: 'offers-monetization', title: 'Offers & Monetization' },
      { id: 'acquisition', title: 'Lead Generation & Traffic' },
    ]);
    expect(res.data.tracks.map((track) => [track.id, track.lessons])).toEqual([
      ['offers', 4],
      ['email-marketing', 2],
    ]);
    const offers = res.data.tracks[0];
    expect(offers).toMatchObject({ title: 'Irresistible Offers', category: 'offers-monetization' });
    expect(offers?.thinkers.length).toBeGreaterThan(0);
    expect(offers?.minutes).toBeGreaterThan(0);
    expect(res.data.totals).toEqual({ tracks: 2, lessons: 6, minutes: res.data.tracks.reduce((sum, track) => sum + track.minutes, 0) });
    // the catalog is an overview: it must not leak lesson bodies or track scopes
    expect(res.text).not.toContain('The Core Idea');
    expect(res.text).not.toContain('scope');
  });

  it('exposes lessons by id, tracks with their plan, and validation problems', () => {
    t = createTestApp();
    const { content } = t.ctx;
    expect(content.lessons.map((lesson) => lesson.id)).toEqual([...FIXTURE.lessons]);
    expect(content.getLesson(FIXTURE.freeLesson)).toMatchObject({ module: 1, track: 'offers', level: 'beginner' });
    expect(content.getLesson(FIXTURE.proLesson)?.module).toBe(2);
    expect(content.getLesson(FIXTURE.freeLesson)?.quiz.map((question) => question.answer)).toEqual([...FIXTURE.quizAnswers]);
    expect(content.getLesson(FIXTURE.plannedOnlyLesson)).toBeUndefined();
    expect(content.getTrack('offers')?.planned).toHaveLength(40);
    expect(content.lessonsOfTrack('email-marketing')).toHaveLength(2);
    expect(content.lessonsOfTrack('missing')).toEqual([]);
    expect(content.problems).toHaveLength(1);
    expect(content.problems[0]?.file.replaceAll('\\', '/').endsWith(FIXTURE.invalidFile)).toBe(true);
  });

  it('picks up lessons written later and drops broken ones on reload', async () => {
    t = createTestApp({ writableContent: true });
    const { content } = t.ctx;
    const dir = t.ctx.config.contentDir;
    let reloads = 0;
    content.onReload(() => void reloads++);

    // a writer finishes a planned lesson: copy a valid one into the planned slot
    const source = readFileSync(join(FIXTURE_CONTENT_DIR, 'lessons', 'email-marketing', 'welcome-email-first-win.md'), 'utf8');
    const planned = content.getTrack('email-marketing')?.planned.find((lesson) => lesson.module === 1 && lesson.order === 2);
    expect(planned).toBeDefined();
    const added = source
      .replace('id: "email-marketing/welcome-email-first-win"', `id: "email-marketing/${planned?.slug}"`)
      .replace(/^title: .*$/m, `title: ${JSON.stringify(planned?.title)}`)
      .replace('order: 1', 'order: 2');
    writeFileSync(join(dir, 'lessons', 'email-marketing', `${planned?.slug}.md`), added);
    // ...and another file is caught half-written
    writeFileSync(join(dir, 'lessons', 'offers', 'proof-before-promise.md'), source.slice(0, 400));

    const before = content.revision;
    const result = content.reload();

    expect(result).toMatchObject({ ok: true, lessons: 6, error: null });
    expect(content.revision).toBe(before + 1);
    expect(reloads).toBe(1);
    expect(content.getLesson(`email-marketing/${planned?.slug}`)?.order).toBe(2);
    expect(content.getLesson('offers/proof-before-promise')).toBeUndefined();
    expect(content.problems).toHaveLength(2);
    expect((await t.anon.get<Catalog>('/api/catalog')).data.tracks.map((track) => track.lessons)).toEqual([3, 3]);
  });

  it('keeps the previous library when a reload cannot read tracks.json', () => {
    t = createTestApp({ writableContent: true });
    writeFileSync(join(t.ctx.config.contentDir, 'tracks.json'), '{ "categories": [');
    const result = t.ctx.content.reload();
    expect(result.ok).toBe(false);
    expect(result.error).toBeTruthy();
    expect(t.ctx.content.lessons).toHaveLength(6);
  });

  it('starts with an empty library when the content directory is missing or empty', async () => {
    const empty = tempDir();
    t = createTestApp({ contentDir: join(empty, 'does-not-exist') });
    expect(t.ctx.content.lessons).toEqual([]);
    expect(t.ctx.content.problems).toHaveLength(1);
    expect((await t.anon.get<Catalog>('/api/catalog')).data).toEqual({ categories: [], tracks: [], totals: { tracks: 0, lessons: 0, minutes: 0 } });
    expect((await t.anon.get<{ lessons: number }>('/api/health')).data.lessons).toBe(0);
    await t.close();

    // tracks exist but no curriculum and no lesson has been written yet
    mkdirSync(join(empty, 'partial'));
    writeFileSync(join(empty, 'partial', 'tracks.json'), readFileSync(join(FIXTURE_CONTENT_DIR, 'tracks.json')));
    t = createTestApp({ contentDir: join(empty, 'partial') });
    expect(t.ctx.content.tracks).toHaveLength(2);
    expect(t.ctx.content.tracks[0]?.curriculum).toBeNull();
    expect((await t.anon.get<PublicConfig>('/api/config')).data.library).toEqual({ tracks: 2, lessons: 0 });
  });
});

describe('loadConfig', () => {
  it('has safe development defaults and persists a generated secret', () => {
    const dataDir = tempDir();
    const config = loadConfig({ dataDir }, {});
    expect(config).toMatchObject({
      env: 'development',
      port: 8787,
      registration: 'open',
      adminEmail: null,
      anthropicApiKey: null,
      cookieSecure: false,
      publicUrl: 'http://localhost:8787',
      databasePath: join(dataDir, 'guild.sqlite'),
    });
    expect(config.contentDir.replaceAll('\\', '/').endsWith('/content')).toBe(true);
    expect(config.webDist.replaceAll('\\', '/').endsWith('/apps/web/dist')).toBe(true);
    expect(config.stripe).toEqual({
      secretKey: null,
      webhookSecret: null,
      publishableKey: null,
      prices: { proMonthly: null, proYearly: null, eliteMonthly: null, eliteYearly: null },
    });
    expect(config.appSecret.length).toBeGreaterThanOrEqual(32);
    expect(readFileSync(join(dataDir, 'app-secret'), 'utf8').trim()).toBe(config.appSecret);
    expect(loadConfig({ dataDir }, {}).appSecret).toBe(config.appSecret);
    expect(config.corsOrigins).toEqual(expect.arrayContaining(['capacitor://localhost', 'http://localhost', 'app://guild', 'http://localhost:5173']));
  });

  it('reads environment variables, and explicit options win over them', () => {
    const dataDir = tempDir();
    const env = {
      NODE_ENV: 'production',
      PORT: '9000',
      HOST: '127.0.0.1',
      DATA_DIR: dataDir,
      APP_SECRET: 'x'.repeat(40),
      PUBLIC_URL: 'https://guild.example.com/',
      CORS_ORIGINS: 'https://a.example.com, https://b.example.com/path',
      REGISTRATION: 'invite',
      ADMIN_EMAIL: ' Owner@Example.com ',
      ANTHROPIC_API_KEY: 'sk-ant-test',
      STRIPE_SECRET_KEY: 'sk_test_1',
      STRIPE_PRICE_PRO_MONTHLY: 'price_1',
      TRUST_PROXY: '1',
    };
    const config = loadConfig({ port: 9100 }, env);
    expect(config).toMatchObject({
      env: 'production',
      isProduction: true,
      port: 9100,
      host: '127.0.0.1',
      publicUrl: 'https://guild.example.com',
      registration: 'invite',
      adminEmail: 'owner@example.com',
      anthropicApiKey: 'sk-ant-test',
      cookieSecure: true,
      trustProxy: 1,
    });
    expect(config.stripe.secretKey).toBe('sk_test_1');
    expect(config.stripe.prices.proMonthly).toBe('price_1');
    expect(config.corsOrigins).toEqual(expect.arrayContaining(['https://guild.example.com', 'https://a.example.com', 'https://b.example.com']));
    expect(config.corsOrigins).not.toContain('http://localhost:5173');
  });

  it('anchors relative paths to the repository root, whatever the working directory is', () => {
    const root = findRepoRoot();
    const env = { DATA_DIR: './tmp-data', CONTENT_DIR: 'content', WEB_DIST: 'apps/web/dist', APP_SECRET: 'x'.repeat(40) };
    const config = loadConfig({}, env);
    expect(config.dataDir).toBe(join(root, 'tmp-data'));
    expect(config.databasePath).toBe(join(root, 'tmp-data', 'guild.sqlite'));
    expect(config.contentDir).toBe(join(root, 'content'));
    expect(config.webDist).toBe(join(root, 'apps', 'web', 'dist'));
    expect(loadConfig({ databasePath: ':memory:' }, env).databasePath).toBe(':memory:');

    const cwd = process.cwd();
    process.chdir(tmpdir());
    try {
      expect(loadConfig({}, env).dataDir).toBe(config.dataDir);
    } finally {
      process.chdir(cwd);
    }
  });

  it('refuses to start in production without APP_SECRET, unless it is a standalone install', () => {
    const dataDir = tempDir();
    expect(() => loadConfig({ dataDir }, { NODE_ENV: 'production' })).toThrow(ConfigError);
    expect(() => loadConfig({ dataDir, appSecret: 'too-short' }, {})).toThrow(/at least 32 characters/);

    const standalone = loadConfig({ dataDir, standalone: true }, { NODE_ENV: 'production' });
    expect(standalone.appSecret.length).toBeGreaterThanOrEqual(32);
    expect(standalone.host).toBe('127.0.0.1');
    expect(standalone.cookieSecure).toBe(false);
  });

  it('rejects invalid values with a message that names the variable', () => {
    const dataDir = tempDir();
    expect(() => loadConfig({ dataDir }, { PORT: 'eighty' })).toThrow(/PORT/);
    expect(() => loadConfig({ dataDir }, { REGISTRATION: 'maybe' })).toThrow(/REGISTRATION must be one of: open, invite, closed/);
    expect(() => loadConfig({ dataDir }, { PUBLIC_URL: 'guild.example.com' })).toThrow(/PUBLIC_URL/);
  });
});
