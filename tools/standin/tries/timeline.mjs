export default async (page, shot) => {
  // Click a clip, drag it, split, undo: the basics with a real mouse.
  const clip = page.locator('[data-clip]').filter({ hasText: 'phone b-roll' });
  const box = await clip.boundingBox();
  await page.mouse.click(box.x + 40, box.y + 20);
  await page.waitForTimeout(200);
  await shot('t-selected');
  await page.mouse.move(box.x + 40, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(box.x + 120, box.y + 22, { steps: 6 });
  await shot('t-drag');
  await page.mouse.up();
  const after = await clip.boundingBox();
  console.log('moved by', Math.round(after.x - box.x), 'px');
  await page.keyboard.press('ControlOrMeta+z');
  await page.waitForTimeout(200);
  console.log('undo puts it back:', Math.round((await clip.boundingBox()).x - box.x));
  // Right-click menu, then zoom to fit.
  await page.mouse.click(box.x + 40, box.y + 20, { button: 'right' });
  await page.waitForTimeout(200);
  await shot('t-menu');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Shift+Z');
  await page.waitForTimeout(200);
  await page.locator('button[aria-label="View"]').click();
  await page.waitForTimeout(200);
};
