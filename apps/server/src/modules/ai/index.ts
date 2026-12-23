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
  /**
   * How often a streaming reply writes a keep-alive comment while the model is silent. The default stays well
   * under the 60-second idle timeout that reverse proxies and load balancers commonly apply.
   */
  keepAliveMs?: number;
}

const KEEP_ALIVE_MS = 15_000;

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

      // A new plan applies at once, and this module alone decides what it adds to the balance. It does so one
      // step after the event, when the module that changed the plan has finished what it was doing: whatever
      // that module wrote to the balance itself has then been announced below and taken back.
      ctx.bus.on('tier.changed', async ({ userId, from }) => {
        await Promise.resolve();
        service.onTierChanged(userId, from);
      });
      // A balance changed by another module: an admin's correction goes into the member's ledger, credits
      // added along with a plan change are taken back (see `recordOutsideChange`).
      ctx.bus.on('credits.adjusted', (event) => service.recordOutsideChange(event));
      // A closed account keeps nothing that was the member's own: their API key, their conversations with
      // the coach and their tool results go. Usage and ledger rows stay; they are the community's accounts.
      ctx.bus.on('user.deleted', ({ userId }) => service.forgetMember(userId));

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

      const streaming = { keepAliveMs: options.keepAliveMs ?? KEEP_ALIVE_MS };
      registerAccountRoutes(app, ctx, service);
      registerCoachRoutes(app, ctx, service, streaming);
      registerToolRoutes(app, ctx, service, streaming);
    },
    seed: seedAi,
  });
}

export default createAiModule();
