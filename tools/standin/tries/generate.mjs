// The Generate panel: every group, a price, a start, the result, a presenter, a voice copy.
export default async (page, shot) => {
  const panel = page.locator('[role=tablist][aria-label="What to make"]').locator('..').locator('..');
  const tab = (name) => page.getByRole('tab', { name, exact: true });
  await page.getByRole('button', { name: 'Generate' }).first().click();
  await page.mouse.move(800, 300);
  await page.waitForTimeout(500);
  await shot('generate-1-video');
  await panel.getByRole('button', { name: 'Shots' }).click();
  await page.waitForTimeout(300);
  await shot('generate-2-shots');
  await page.getByRole('button', { name: /Macro texture/ }).click();
  await page.waitForTimeout(600);
  await shot('generate-3-filled');
  await panel.getByRole('radio', { name: '2', exact: true }).click();
  await page.waitForTimeout(500);
  const make = panel.getByRole('button', { name: /^Make/ });
  console.log('button says:', await make.innerText());
  await make.click();
  await page.waitForTimeout(1200);
  await shot('generate-4-started');
  await page.waitForTimeout(6000);
  await shot('generate-5-done');
  for (const name of ['Image', 'Voice', 'Sound', 'Improve']) {
    await tab(name).click();
    await page.waitForTimeout(500);
    await shot(`generate-6-${name.toLowerCase()}`);
  }
  await tab('Voice').click();
  await panel.getByRole('radio', { name: 'Copy a voice' }).click();
  await page.waitForTimeout(300);
  await shot('generate-7-copy');
};
