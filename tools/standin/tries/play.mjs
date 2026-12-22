// The preview: pictures at several moments, then real playback, counted.
export default async (page, shot) => {
  await page.waitForTimeout(2500);
  await shot('play-1-start');
  const go = async (frames) => { for (let i = 0; i < frames; i++) await page.keyboard.press('Shift+ArrowRight'); };
  await page.mouse.click(800, 240);
  await go(8);
  await page.waitForTimeout(1500);
  await shot('play-2-later');
  const time = () => page.evaluate(() => document.querySelector('[aria-label="Playhead time"], [aria-label^="Timecode"]')?.value ?? document.querySelector('[aria-label="Playhead time"], [aria-label^="Timecode"]')?.textContent);
  console.log('time before', await time());
  await page.keyboard.press('Space');
  await page.waitForTimeout(3000);
  await page.keyboard.press('Space');
  console.log('time after three seconds of playing', await time());
  await page.waitForTimeout(500);
  await shot('play-3-played');
};
