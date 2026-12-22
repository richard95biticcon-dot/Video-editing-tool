// A shorter version: chosen by rules, by hand and by Claude, then made as a copy.
export default async (page, shot) => {
  await page.evaluate(() => fetch('/api/settings/keys/anthropic', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: 'sk-stand-in-0000' }) }));
  await page.waitForTimeout(500);
  const length = () => page.evaluate(() => [...document.querySelectorAll('footer p b')].at(-1)?.textContent);
  await page.getByRole('button', { name: /^Sequence:/ }).click();
  await page.getByRole('menuitem', { name: 'Shorter version' }).click();
  await page.waitForTimeout(400);
  console.log('by rules:', await length());
  await shot('shorter-1-rules');
  await page.getByRole('radio', { name: '10 s' }).click();
  await page.waitForTimeout(150);
  console.log('ten seconds:', await length());
  await page.getByRole('button', { name: 'Let Claude choose' }).click();
  await page.getByText('It opens on the slow way').waitFor({ timeout: 8000 });
  console.log('by Claude:', await length());
  await shot('shorter-2-claude');
  await page.getByRole('dialog').getByRole('listitem').nth(1).getByRole('button').click();
  console.log('one more line by hand:', await length());
  await page.getByRole('button', { name: 'Make it' }).click();
  await page.waitForTimeout(900);
  await shot('shorter-3-made');
  console.log('open now:', await page.getByRole('button', { name: /^Sequence:/ }).getAttribute('aria-label'));
};
