// Records the pretend camera with the prompter, looks at the take and keeps it.
// FLAGS="--use-fake-device-for-media-stream --use-fake-ui-for-media-stream" npm run look -- record /p/prj_edit/edit tools/standin/tries/record.mjs
export default async (page, shot) => {
  await page.getByRole('button', { name: 'Record camera or screen' }).first().click();
  await page.getByRole('switch', { name: 'Show the words to say' }).click();
  await page.getByRole('textbox', { name: 'What you want to say' }).fill('Your pan is lying to you. It says non-stick, and then your egg sticks. Here is what I use now. It costs less than you think, and nothing has stuck to it for thirty days.');
  await page.getByText('Camera, 1920×1080').waitFor();
  await shot('b-record-ready');
  await page.getByRole('button', { name: 'Record', exact: true }).click();
  await page.waitForTimeout(1200);
  await shot('b-record-count');
  await page.getByRole('button', { name: 'Stop' }).waitFor();
  await page.waitForTimeout(3000);
  await shot('b-record-running');
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.waitForTimeout(1000);
  await page.getByRole('button', { name: 'Go on' }).click();
  await page.waitForTimeout(1500);
  await page.keyboard.press('r');
  await page.getByRole('button', { name: 'Watch it' }).click();
  await page.waitForTimeout(1500);
  await shot('b-record-watch');
  await page.getByRole('button', { name: 'Keep it' }).click();
  await page.waitForTimeout(3000);
};
