/**
 * Development seed: `npm run seed`.
 * Creates a demo admin and a handful of demo members, then lets every module add its own demo data.
 * It is safe to run repeatedly, and it refuses to run against a production configuration.
 */
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Role, Tier } from '@guild/shared';
import { type CreateAppOptions, createApp } from './app.ts';
import { ConfigError, loadConfig, loadDotEnv } from './core/config.ts';
import type { NewUserInput } from './core/auth.ts';
import { modules as registeredModules } from './modules/index.ts';

/** Every demo account signs in with this password. Demo accounts exist in development databases only. */
export const DEMO_PASSWORD = 'guild-demo-password';
export const DEMO_ADMIN_EMAIL = 'admin@demo.example.com';

interface DemoMember extends Omit<NewUserInput, 'password'> {
  role: Role;
  tier: Tier;
}

const DEMO_MEMBERS: DemoMember[] = [
  {
    email: DEMO_ADMIN_EMAIL,
    name: 'Demo Admin',
    handle: 'demo_admin',
    role: 'admin',
    tier: 'elite',
    headline: 'Runs this demo community',
    bio: 'Demo account for exploring the admin tools.',
    onboarded: true,
    business: { businessName: 'Demo Community', industry: 'Education', stage: 'growing' },
    settings: { interests: ['offers', 'community-building', 'marketing-strategy'], experience: 'advanced' },
  },
  {
    email: 'maya@demo.example.com',
    name: 'Maya Okafor',
    handle: 'maya_okafor',
    role: 'moderator',
    tier: 'elite',
    headline: 'Fractional marketing lead for B2B software teams',
    bio: 'Demo member. Likes positioning work and long customer interviews.',
    onboarded: true,
    business: {
      businessName: 'Okafor Advisory',
      industry: 'B2B software',
      audience: 'Seed-stage founders without a marketing hire',
      offer: 'A 90-day positioning and pipeline sprint',
      stage: 'growing',
      goals: 'Productize the sprint so it does not depend on my calendar',
    },
    settings: { interests: ['positioning', 'b2b-marketing', 'customer-research'], experience: 'advanced', weeklyGoal: 5 },
  },
  {
    email: 'leo@demo.example.com',
    name: 'Leo Brandt',
    handle: 'leo_brandt',
    role: 'member',
    tier: 'pro',
    headline: 'Founder of a small coffee subscription',
    bio: 'Demo member. Learning paid social and retention the hard way.',
    onboarded: true,
    business: {
      businessName: 'Second Crack Coffee',
      industry: 'Ecommerce',
      audience: 'Home brewers who want fresher beans',
      offer: 'A monthly roaster-rotating coffee subscription',
      stage: 'first-customers',
      goals: 'Lower churn in the first three months',
    },
    settings: { interests: ['ecommerce', 'retention-ltv', 'paid-social', 'email-marketing'], experience: 'intermediate', weeklyGoal: 4 },
  },
  {
    email: 'priya@demo.example.com',
    name: 'Priya Raman',
    handle: 'priya_raman',
    role: 'member',
    tier: 'pro',
    headline: 'Freelance copywriter for health and wellness brands',
    bio: 'Demo member. Collects swipe files and rewrites headlines for fun.',
    onboarded: true,
    business: {
      businessName: 'Raman Copy',
      industry: 'Freelance copywriting',
      audience: 'Wellness brands with a product people already love',
      offer: 'Sales page and email sequence rewrites',
      stage: 'growing',
      goals: 'Move from hourly projects to retainers',
    },
    settings: { interests: ['copywriting', 'sales-pages-vsl', 'email-marketing'], experience: 'intermediate', weeklyGoal: 6 },
  },
  {
    email: 'sam@demo.example.com',
    name: 'Sam Whitfield',
    handle: 'sam_whitfield',
    role: 'member',
    tier: 'free',
    headline: 'Opening a neighborhood climbing gym',
    bio: 'Demo member. New to marketing and starting with the basics.',
    onboarded: true,
    business: {
      businessName: 'Chalk Line Climbing',
      industry: 'Local fitness',
      audience: 'Beginners within a short drive of the gym',
      offer: 'A four-week intro course with a membership discount',
      stage: 'pre-revenue',
      goals: 'Sell out the founding member spots before opening day',
    },
    settings: { interests: ['local-business', 'offers', 'lead-generation'], experience: 'beginner', weeklyGoal: 3 },
  },
  {
    email: 'jo@demo.example.com',
    name: 'Jo Castellano',
    handle: 'jo_castellano',
    role: 'member',
    tier: 'free',
    headline: 'In-house marketer at a regional accounting firm',
    bio: 'Demo member. Just joined and has not finished setting up.',
    onboarded: false,
  },
];

export interface SeedReport {
  created: string[];
  existing: string[];
  /** modules whose seed hook ran, and any that failed */
  modules: { name: string; ok: boolean; error?: string }[];
}

/** Seeds the database described by `options` (or the environment). Returns what it did. */
export async function seed(options: CreateAppOptions = {}): Promise<SeedReport> {
  const { modules = registeredModules, processEnv, logSink, ...overrides } = options;
  // Decide before the database is even opened.
  if (loadConfig(overrides, processEnv ?? process.env).isProduction) {
    throw new ConfigError('The seed creates demo accounts with a public password and must never run in production.');
  }

  const guild = createApp({ ...overrides, processEnv, logSink, modules });
  const { ctx } = guild;
  const log = ctx.log.child('seed');
  const report: SeedReport = { created: [], existing: [], modules: [] };

  try {
    for (const member of DEMO_MEMBERS) {
      if (ctx.users.getByEmail(member.email)) {
        report.existing.push(member.email);
        continue;
      }
      await ctx.auth.createUser({ ...member, password: DEMO_PASSWORD });
      report.created.push(member.email);
    }
    log.info('Demo members ready', { created: report.created.length, existing: report.existing.length });

    for (const module of modules) {
      if (!module.seed) continue;
      try {
        await module.seed(ctx);
        report.modules.push({ name: module.name, ok: true });
        log.info(`Seeded ${module.name}`);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        report.modules.push({ name: module.name, ok: false, error: message });
        log.error(`Seeding ${module.name} failed`, { error: err });
      }
    }
    await ctx.bus.settled();
    return report;
  } finally {
    await guild.close();
  }
}

function isMainModule(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return realpathSync(entry) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isMainModule()) {
  loadDotEnv();
  seed().then(
    (report) => {
      console.log(`\nDemo accounts (password: ${DEMO_PASSWORD})`);
      for (const member of DEMO_MEMBERS) console.log(`  ${member.email.padEnd(26)} ${member.role.padEnd(10)} ${member.tier}`);
      const failed = report.modules.filter((module) => !module.ok);
      if (failed.length > 0) {
        console.error(`\nSeeding failed for: ${failed.map((module) => `${module.name} (${module.error})`).join(', ')}`);
        process.exit(1);
      }
    },
    (err: unknown) => {
      console.error(err instanceof Error ? err.message : err);
      process.exit(1);
    },
  );
}
