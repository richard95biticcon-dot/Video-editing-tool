import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startServer } from '../../main.ts';
import { FIXTURE_CONTENT_DIR } from '../../testing.ts';
import type { AiClientFactory } from './anthropic.ts';
import { createFakeAnthropic } from './fake-anthropic.ts';
import { createAiModule } from './index.ts';

const dataDir = mkdtempSync(join(tmpdir(), 'guild-ai-dev-'));
const fake = createFakeAnthropic();
const OFFER = { summary: 'The offer is clear and low-risk, but it describes the product rather than the result.', levers: [
  { lever: 'dream_outcome', score: 5, assessment: 'Fresh beans and variety are named, but not what that changes for the drinker.', evidence: 'freshly roasted beans from a different small roaster each month' },
  { lever: 'perceived_likelihood', score: 3, assessment: 'Nothing shows how fresh "fresh" is.', evidence: '' },
  { lever: 'time_delay', score: 6, assessment: 'Monthly delivery is clear; when the first bag arrives is not.', evidence: 'a monthly subscription' },
  { lever: 'effort_sacrifice', score: 8, assessment: 'Free shipping and easy cancellation remove most of the friction.', evidence: 'Free shipping, cancel any time.' } ],
  bottleneck: { lever: 'perceived_likelihood', why: 'The buyer already believes fresh coffee is better. What they cannot tell is whether this subscription will reliably deliver it.' },
  fixes: [ { title: 'State the roast-to-door window', lever: 'perceived_likelihood', change: 'Say how many days after roasting a bag ships, and print the roast date on the bag.', example: 'Roasted, packed and shipped within [N] days.', effort: 'low' },
           { title: 'Turn variety into a result', lever: 'dream_outcome', change: 'Describe what trying a new roaster each month gives the drinker.', example: 'Find the coffees you would never have picked off a shelf.', effort: 'medium' } ],
  rewrittenOffer: 'Second Crack Coffee sends home brewers one bag from a different small roaster every month, shipped within [N] days of roasting.', caveats: ['No price was given, so price was not assessed.'] };
const CHAT = ['Start by finding out **why** before you change the offer.\n\n', '1. **The product did not match the promise.**\n2. **They have too much coffee.**\n3. **Nothing happened after box one.**\n\n', '| Reason | Fix |\n| --- | --- |\n| Too much coffee | Let them skip a box |\n| Mismatch | Rewrite the sign-up page |\n\n', '**This week:** add one required question to the cancellation flow and email the last ten people who cancelled.'];
const factory: AiClientFactory = (key) => {
  const client = fake.factory(key);
  return { beta: { messages: { stream(body, options) {
    const structured = Boolean(body.output_config?.format);
    fake.reply(structured ? { text: JSON.stringify(OFFER), usage: { input: 2400, output: 1300 } } : { text: CHAT, usage: { input: 1800, output: 420 } });
    return client.beta.messages.stream(body, options);
  } } } };
};
const server = await startServer({ port: 0, standalone: true, dataDir, contentDir: FIXTURE_CONTENT_DIR, webDist: join(dataDir, 'web'), processEnv: {}, env: 'development', logLevel: 'warn',
  appSecret: 'dev-secret-dev-secret-dev-secret-dev-secret-0', anthropicApiKey: 'sk-ant-api03-platform-key-0000000000000000PLAT', corsOrigins: [], modules: [createAiModule({ clientFactory: factory })] });
writeFileSync(process.argv[2]!, JSON.stringify({ url: server.url, pid: process.pid, dataDir }));
console.log('ready', server.url, process.pid);
