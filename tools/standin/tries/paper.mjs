// A cut on paper: suggested by rules, changed by hand, chosen by Claude, then made into a timeline.
export default async (page, shot) => {
  await page.evaluate(() => fetch('/api/settings/keys/anthropic', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: 'sk-stand-in-0000' }) }));
  await page.waitForTimeout(500);
  const cut = () => page.locator('section[aria-label="The cut"] [data-id]').evaluateAll((rows) => rows.map((r) => r.innerText.replace(/\s+/g, ' ')));
  await page.locator('button:has-text("Script")').first().click();
  await page.getByRole('button', { name: 'Cut on paper', exact: true }).click();
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: 'Suggest a first cut' }).first().click();
  await page.waitForTimeout(300);
  console.log('by rules:', await cut());
  await shot('paper-1-rules');
  await page.locator('[aria-label*="drag it"]').last().focus();
  await page.keyboard.press('ArrowUp');
  await page.locator('[data-line] p').first().click();
  await page.waitForTimeout(300);
  console.log('by hand:', await cut());
  await shot('paper-2-hand');
  await page.getByLabel('What the video should be about').fill('For people who hate editing');
  await page.getByRole('button', { name: 'Let Claude choose' }).click();
  await page.getByText('It opens on the result').waitFor({ timeout: 8000 });
  console.log('by Claude:', await cut());
  await shot('paper-3-claude');
  await page.getByRole('button', { name: 'Make the timeline' }).click();
  await page.waitForTimeout(900);
  await shot('paper-4-made');
};
