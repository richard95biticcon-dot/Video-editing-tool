export default async (page, shot) => {
  await page.evaluate(async () => {
    const { pickAssets } = await import('/src/kit/index.ts');
    window.answer = pickAssets({ title: 'Pictures and videos', kinds: ['video', 'image', 'audio'], multiple: true, about: 'Anything you want in this ad.' });
  });
  await page.waitForSelector('[role=dialog]');
  await page.waitForTimeout(500);
  const card = page.locator('[role=dialog] button:has-text("mp4")').first();
  await card.click();
  await card.hover({ position: { x: 90, y: 40 } });
  await page.waitForTimeout(500);
  await shot('kit-picker');
  await page.getByRole('button', { name: /^Use/ }).click();
  console.log('picked', JSON.stringify(await page.evaluate(() => window.answer)));
};
