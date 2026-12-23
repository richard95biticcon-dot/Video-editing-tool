import { BRAND, type DomainEvents, type LegalDocument, type PublicConfig, type SiteSettings } from '@guild/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { type TestApp, createTestApp } from '../src/testing.ts';

let t: TestApp;
afterEach(async () => {
  await t?.close();
});

const config = async (): Promise<PublicConfig> => (await t.anon.get<PublicConfig>('/api/config')).data;

describe('site settings', () => {
  it('starts with the built-in support address and no legal documents', async () => {
    t = createTestApp();
    const admin = await t.signUp({ role: 'admin' });
    expect(await config()).toMatchObject({ supportEmail: BRAND.supportEmail, legal: { terms: false, privacy: false } });
    expect((await admin.get<SiteSettings>('/api/site')).data).toEqual({
      supportEmail: BRAND.supportEmail,
      terms: '',
      privacy: '',
      termsUpdatedAt: null,
      privacyUpdatedAt: null,
    });
    expect((await t.anon.get('/api/legal/terms')).status).toBe(404);
    expect((await t.anon.get('/api/legal/privacy')).error?.code).toBe('not_found');
  });

  it('takes the support address from SUPPORT_EMAIL, and from the admin before that', async () => {
    t = createTestApp({ supportEmail: 'Help@Guild.Example ' });
    const admin = await t.signUp({ role: 'admin' });
    expect((await config()).supportEmail).toBe('help@guild.example');

    const saved = await admin.put<SiteSettings>('/api/site', { supportEmail: 'Care@Guild.Example' });
    expect(saved.data.supportEmail).toBe('care@guild.example');
    expect((await config()).supportEmail).toBe('care@guild.example');

    expect((await admin.put('/api/site', { supportEmail: 'not-an-address' })).status).toBe(400);
    // An empty address goes back to the configured one.
    expect((await admin.put<SiteSettings>('/api/site', { supportEmail: '' })).data.supportEmail).toBe('help@guild.example');
  });

  it('publishes, replaces and unpublishes the legal documents, each on its own', async () => {
    t = createTestApp();
    const admin = await t.signUp({ role: 'admin' });
    const actions: DomainEvents['admin.action'][] = [];
    t.ctx.bus.on('admin.action', (action) => void actions.push(action));

    const terms = '# Terms\n\nBe kind. Refunds within 14 days.';
    const saved = await admin.put<SiteSettings>('/api/site', { terms });
    expect(saved.data).toMatchObject({ terms, privacy: '', privacyUpdatedAt: null });
    expect(Date.parse(saved.data.termsUpdatedAt ?? '')).toBeGreaterThan(Date.now() - 5000);
    expect(actions).toMatchObject([{ actorId: admin.id, action: 'core.site_updated', summary: 'Updated the Terms' }]);

    expect((await config()).legal).toEqual({ terms: true, privacy: false });
    const published = await t.anon.get<LegalDocument>('/api/legal/terms');
    expect(published.data).toEqual({ markdown: terms, updatedAt: saved.data.termsUpdatedAt });
    expect((await t.anon.get('/api/legal/privacy')).status).toBe(404);

    // Saving something else leaves the terms and their date alone.
    const privacy = await admin.put<SiteSettings>('/api/site', { privacy: 'We keep your email address and nothing else.', terms });
    expect(privacy.data.termsUpdatedAt).toBe(saved.data.termsUpdatedAt);
    expect((await config()).legal).toEqual({ terms: true, privacy: true });
    expect(actions.at(-1)?.summary).toBe('Updated the Privacy policy');

    expect((await admin.put<SiteSettings>('/api/site', { terms: '' })).data).toMatchObject({ terms: '', termsUpdatedAt: null });
    expect((await config()).legal).toEqual({ terms: false, privacy: true });
    expect((await t.anon.get('/api/legal/terms')).status).toBe(404);
  });

  it('survives a restart', async () => {
    t = createTestApp();
    const admin = await t.signUp({ role: 'admin' });
    await admin.put('/api/site', { supportEmail: 'care@guild.example', privacy: 'Our privacy policy.' });
    const restarted = createTestApp({ dataDir: t.dataDir });
    try {
      expect((await restarted.anon.get<PublicConfig>('/api/config')).data).toMatchObject({ supportEmail: 'care@guild.example', legal: { terms: false, privacy: true } });
      expect((await restarted.anon.get<LegalDocument>('/api/legal/privacy')).data.markdown).toBe('Our privacy policy.');
    } finally {
      await restarted.close();
    }
  });

  it('refuses a document over 60,000 characters, unknown documents and anyone who is not an admin', async () => {
    t = createTestApp();
    const admin = await t.signUp({ role: 'admin' });
    const moderator = await t.signUp({ role: 'moderator' });

    expect((await admin.put('/api/site', { terms: 'x'.repeat(60_001) })).status).toBe(400);
    expect((await admin.put('/api/site', { terms: 'x'.repeat(60_000) })).status).toBe(200);
    expect((await t.anon.get('/api/legal/cookies')).status).toBe(404);

    expect((await t.anon.get('/api/site')).status).toBe(401);
    expect((await moderator.get('/api/site')).status).toBe(403);
    expect((await t.anon.put('/api/site', { terms: 'Mine now' })).status).toBe(401);
    expect((await moderator.put('/api/site', { terms: 'Mine now' })).status).toBe(403);
    expect((await t.anon.get<LegalDocument>('/api/legal/terms')).data.markdown).toHaveLength(60_000);
  });
});
