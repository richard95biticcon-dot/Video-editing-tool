// "Show me a plan first": no edit runs before the person agrees, and writing instead of agreeing asks for another plan.
import { copyFileSync, readFileSync, renameSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const at = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
export default async (page, shot) => {
  // This conversation instead of the usual one, for as long as the script runs.
  copyFileSync(at('replies/copilot.json'), at('.work/copilot.json'));
  copyFileSync(at('replies/plan.json'), at('replies/copilot.json'));
  try {
    await page.evaluate(() => fetch('/api/settings/keys/anthropic', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: 'sk-stand-in-0000' }) }));
    await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('cutroom.chat')) localStorage.removeItem(k); });
    await page.reload();
    await page.waitForTimeout(1500);
    await page.getByRole('tab', { name: 'Copilot' }).click();
    await page.getByRole('button', { name: 'Model and effort' }).click();
    await shot('plan-1-menu');
    await page.getByRole('menuitemcheckbox', { name: 'Show me a plan first' }).or(page.getByRole('menuitem', { name: 'Show me a plan first' })).first().click();
    const titles = () => page.locator('[data-clip]').filter({ hasText: /Too early|Four minutes/ }).count();
    const before = await titles();
    await page.locator('[data-copilot-input]').fill('Make the opening stronger.');
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: 'Go ahead' }).waitFor({ timeout: 15000 });
    await page.waitForTimeout(400);
    console.log('titles added before agreeing:', (await titles()) - before);
    await shot('plan-2-open');
    await page.getByRole('button', { name: 'Go ahead' }).click();
    await page.getByText('Everything else is as it was').waitFor({ timeout: 12000 });
    await page.waitForTimeout(400);
    console.log('titles added after agreeing:', (await titles()) - before);
    await shot('plan-3-done');
    const sent = JSON.parse(readFileSync(at('.work/last-copilot.json'), 'utf8'));
    for (const m of sent.messages) for (const b of typeof m.content === 'string' ? [] : m.content) if (b.type === 'tool_result') console.log('-', JSON.stringify(b.content).slice(0, 200));
    console.log('told:', /They want a plan first[^\n]*/.exec(JSON.stringify(sent.messages[0]))?.[0].slice(0, 80));
    await page.getByRole('button', { name: 'Model and effort' }).click();
    await page.getByRole('menuitemcheckbox', { name: 'Show me a plan first' }).or(page.getByRole('menuitem', { name: 'Show me a plan first' })).first().click();
  } finally {
    renameSync(at('.work/copilot.json'), at('replies/copilot.json'));
  }
};
