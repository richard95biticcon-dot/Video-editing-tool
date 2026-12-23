import { type ServerModule, defineModule } from '../../core/index.ts';
import { type AiClientFactory, createAnthropicClient } from './anthropic.ts';
import { migrations } from './migrations.ts';
import { registerAccountRoutes } from './routes-account.ts';
import { registerCoachRoutes } from './routes-coach.ts';
import { registerToolRoutes } from './routes-tools.ts';
import { seedAi } from './seed.ts';
import { createAiService } from './service.ts';

export interface AiModuleOptions {
  /**
   * Builds the API client for a key. The default is the official Anthropic SDK; tests pass a fake so that
   * nothing ever leaves the process.
   */
  clientFactory?: AiClientFactory;
}

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * The AI coach, the AI tools and "connect your API credits".
 *
 * - A platform connection (ANTHROPIC_API_KEY, or a key an admin saves) spends members' AI credits: one credit
 *   is one US cent of list-price API cost, charged from the token usage each response reports.
 * - A member's own key spends no credits. Keys are encrypted at rest and never returned or logged.
 */
export function createAiModule(options: AiModuleOptions = {}): ServerModule {
  const clientFactory = options.clientFactory ?? createAnthropicClient;
  return defineModule({
    name: 'ai',
    migrations,
    register(app, ctx) {
      const service = createAiService(ctx, clientFactory);

      ctx.features.set('ai', () => service.platformKey() !== null);

      // A new plan applies at once: the balance is topped up to the new allowance.
      ctx.bus.on('tier.changed', ({ userId }) => service.onTierChanged(userId));
      // A balance changed by another module (billing or an admin) still belongs in the member's ledger.
      ctx.bus.on('credits.adjusted', (event) => service.recordOutsideChange(event));

      ctx.stats.register('ai', () => {
        const since = new Date(Date.now() - THIRTY_DAYS_MS).toISOString();
        const usage = ctx.db.get<{ requests: number; credits: number | null }>('SELECT COUNT(*) AS requests, SUM(credits) AS credits FROM ai_usage WHERE created_at >= ?', since);
        return {
          conversations: ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM ai_conversations')?.n ?? 0,
          requestsLast30Days: usage?.requests ?? 0,
          creditsSpentLast30Days: usage?.credits ?? 0,
          toolRunsLast30Days: ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM ai_tool_runs WHERE created_at >= ?', since)?.n ?? 0,
          ownKeys: ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM ai_user_keys')?.n ?? 0,
        };
      });

      registerAccountRoutes(app, ctx, service);
      registerCoachRoutes(app, ctx, service);
      registerToolRoutes(app, ctx, service);
    },
    seed: seedAi,
  });
}

export default createAiModule();
