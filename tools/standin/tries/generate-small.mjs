// The Generate panel in a small window, with Claude connected and a scripted answer to "Write it for me".
export default async (page, shot) => {
  await page.evaluate(() => fetch('/api/settings/keys/anthropic', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: 'sk-stand-in-0000' }) }));
  const panel = page.locator('[role=tablist][aria-label="What to make"]').locator('..').locator('..');
  const tab = (name) => page.getByRole('tab', { name, exact: true });
  await page.getByRole('button', { name: 'Generate' }).first().click();
  await page.mouse.move(800, 200);
  await page.waitForTimeout(500);
  await shot('small-1');
  await panel.getByRole('button', { name: 'Write it for me' }).click();
  await page.waitForTimeout(1500);
  await shot('small-2-written');
  await tab('Sound').click();
  await panel.getByRole('button', { name: 'Lo-fi' }).click();
  await page.waitForTimeout(500);
  await shot('small-3-music');
  await tab('Improve').click();
  await page.waitForTimeout(300);
  await shot('small-4-improve');
};
