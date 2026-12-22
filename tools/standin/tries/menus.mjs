export default async (page, shot) => {
  const clip = page.locator('[data-clip]').filter({ hasText: 'phone b-roll' });
  const box = await clip.boundingBox();
  const menus = () => page.evaluate(() => [...document.querySelectorAll('[role=menu]')].map((m) => m.dataset.state + ' focus-inside=' + m.contains(document.activeElement)).join(', ') || 'none');
  const zoom = () => page.evaluate(() => JSON.parse(localStorage.getItem('cutroom.view') ?? '{}').state?.zoom);
  console.log('zoom', await zoom());
  await page.mouse.click(box.x + 40, box.y + 20, { button: 'right' });
  await page.waitForTimeout(200);
  console.log('after right click:', await menus());
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  console.log('after escape:', await menus());
  await page.mouse.click(700, 200);
  await page.waitForTimeout(300);
  console.log('after a click elsewhere:', await menus());
  await page.keyboard.press('Shift+Z');
  await page.waitForTimeout(300);
  console.log('zoom after fit', await zoom());
  for (const label of ['View', 'What is running', 'Undo history', 'Sequence: Sequence 1']) {
    const button = page.locator(`button[aria-label^="${label}"]`).first();
    if (!(await button.count())) { console.log('no button', label); continue; }
    await button.click({ timeout: 1500 }).catch((e) => console.log(label, 'not clickable:', e.message.split('\n')[0]));
    await page.waitForTimeout(150);
    const open = await page.evaluate(() => document.querySelectorAll('[role=menu],[role=dialog]').length);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    console.log(label, 'open', open, 'after escape', await page.evaluate(() => document.querySelectorAll('[role=menu],[role=dialog]').length));
  }
  await page.keyboard.press('?');
  await page.waitForTimeout(250);
  await shot('shortcuts');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);
  console.log('dialogs left', await page.evaluate(() => document.querySelectorAll('[role=dialog]').length));
  await page.locator('[class*=jobsButton]').click();
  await page.waitForTimeout(200);
};
