import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { CreateAppOptions } from '../src/app.ts';
import type { ServerModule } from '../src/core/index.ts';
import { DEMO_ADMIN_EMAIL, DEMO_PASSWORD, seed } from '../src/seed.ts';
import { FIXTURE_CONTENT_DIR, createTestApp } from '../src/testing.ts';

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const options = (extra: CreateAppOptions = {}): CreateAppOptions => {
  const dataDir = mkdtempSync(join(tmpdir(), 'guild-seed-'));
  dirs.push(dataDir);
  return {
    env: 'development',
    processEnv: {},
    dataDir,
    contentDir: FIXTURE_CONTENT_DIR,
    appSecret: 'seed-secret-seed-secret-seed-secret-seed',
    logLevel: 'silent',
    scryptCost: 1024,
    ...extra,
  };
};

describe('development seed', () => {
  it('creates a demo admin and members, calls every module seed hook, and is safe to run twice', async () => {
    const seeded: string[] = [];
    const withSeed: ServerModule = {
      name: 'demo',
      migrations: [{ id: 'demo-001-init', sql: 'CREATE TABLE demo_rows (user_id TEXT PRIMARY KEY)' }],
      register() {},
      seed(ctx) {
        seeded.push('demo');
        for (const user of ctx.db.all<{ id: string }>('SELECT id FROM users')) {
          ctx.db.run('INSERT OR IGNORE INTO demo_rows (user_id) VALUES (?)', user.id);
        }
      },
    };
    const failing: ServerModule = {
      name: 'flaky',
      migrations: [],
      register() {},
      seed() {
        throw new Error('seed data missing');
      },
    };
    const silent: ServerModule = { name: 'quiet', migrations: [], register() {} };
    const opts = options({ modules: [withSeed, failing, silent] });

    const first = await seed(opts);
    expect(first.created).toHaveLength(6);
    expect(first.created).toContain(DEMO_ADMIN_EMAIL);
    expect(first.modules).toEqual([
      { name: 'demo', ok: true },
      { name: 'flaky', ok: false, error: 'seed data missing' },
    ]);

    const second = await seed(opts);
    expect(second.created).toEqual([]);
    expect(second.existing).toHaveLength(6);
    expect(seeded).toEqual(['demo', 'demo']);

    const t = createTestApp({ dataDir: opts.dataDir, modules: [withSeed] });
    try {
      expect(t.ctx.users.count()).toBe(6);
      expect(t.ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM demo_rows')?.n).toBe(6);
      const login = await t.anon.post<{ user: { role: string; tier: string; onboarded: boolean } }>('/api/auth/login', {
        email: DEMO_ADMIN_EMAIL,
        password: DEMO_PASSWORD,
      });
      expect(login.data.user).toMatchObject({ role: 'admin', tier: 'elite', onboarded: true });
      const tiers = t.ctx.db.all<{ tier: string; n: number }>('SELECT tier, COUNT(*) AS n FROM users GROUP BY tier ORDER BY tier');
      expect(tiers).toEqual([
        { tier: 'elite', n: 2 },
        { tier: 'free', n: 2 },
        { tier: 'pro', n: 2 },
      ]);
    } finally {
      await t.close();
    }
  });

  it('refuses to run in production', async () => {
    await expect(seed(options({ env: 'production' }))).rejects.toThrow(/never run in production/);
  });
});
