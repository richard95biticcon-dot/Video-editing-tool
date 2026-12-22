/** Another assistant at work in the window: the settings, the sign, and its question about a price. */
export default async (page, shot) => {
  const play = (name, input = {}) => page.evaluate(([n, i]) => fetch('/api/outside/play', { method: 'POST', body: JSON.stringify({ name: n, input: i }) }).then(() => {}), [name, input]);
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Other assistants' }).click();
  await page.getByRole('switch').first().click();
  await page.waitForTimeout(300);
  await shot('settings');
  await page.keyboard.press('Escape');
  await play('get_editor');
  await play('add_text', { text: 'Half the weight', at: 1 });
  await play('add_text', { text: 'All of the heat', at: 4 });
  await page.waitForTimeout(400);
  await shot('done');
  await play('generate', { title: 'three pictures of the pan', items: [1, 2, 3].map((n) => ({ capability: 'text-to-image', name: `Pan ${n}`, prompt: 'A carbon steel pan on a gas flame' })) });
  await page.waitForTimeout(700);
  await shot('price');
};
