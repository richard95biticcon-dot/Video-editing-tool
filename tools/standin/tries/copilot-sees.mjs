// The copilot looks at frames, and gets a picture the person dropped in. What it was sent is in .work/last-copilot.json.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const work = fileURLToPath(new URL('../.work/', import.meta.url));
export default async (page, shot) => {
  await page.evaluate(() => fetch('/api/settings/keys/anthropic', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: 'sk-stand-in-0000' }) }));
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('cutroom.chat')) localStorage.removeItem(k); });
  await page.reload();
  await page.waitForTimeout(1500);
  await page.getByRole('tab', { name: 'Copilot' }).click();
  const field = page.locator('[data-copilot-input]');
  await page.getByRole('button', { name: 'Add files' }).click();
  await page.getByRole('menuitem', { name: 'From the library' }).click();
  await page.waitForTimeout(400);
  await shot('sees-1-choose');
  await page.getByRole('dialog').getByText('bottle.png').first().click();
  await page.getByRole('dialog').getByRole('button', { name: /^(Add|Attach|Use|Choose)/ }).last().click();
  await page.waitForTimeout(300);
  await field.fill('Use this picture and look at the video.');
  await shot('sees-2-attached');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Not now' }).click({ timeout: 15000 });
  await page.getByText('I left the music alone').first().waitFor({ timeout: 12000 });
  const sent = JSON.parse(readFileSync(`${work}last-copilot.json`, 'utf8'));
  let n = 0;
  sent.messages.forEach((m, i) => (typeof m.content === 'string' ? [{ type: 'text', text: m.content }] : m.content).forEach((b) => {
    const parts = b.type === 'tool_result' && Array.isArray(b.content) ? b.content : [b];
    for (const p of parts) {
      if (p.type === 'image') { n++; writeFileSync(`${work}shots/sent-${n}.jpg`, Buffer.from(p.source.data, 'base64')); console.log(i, m.role, b.type, 'picture', p.source.media_type, Math.round(p.source.data.length * 0.75 / 1024) + ' KB'); }
      else console.log(i, m.role, b.type, (p.text ?? p.name ?? JSON.stringify(p.content) ?? '').slice(0, 260).replace(/\n/g, ' / '));
    }
  }));
};
