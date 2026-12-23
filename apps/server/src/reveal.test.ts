import { expect, it } from 'vitest';
import { fileManager, reveal } from './reveal';

it('picks out a file in its folder, or opens the folder, the way each system wants it', () => {
  expect(fileManager('/Users/me/exports/My ad.mp4', false, 'darwin', {})).toEqual({ program: '/usr/bin/open', args: ['-R', '/Users/me/exports/My ad.mp4'] });
  expect(fileManager('/Users/me/exports', true, 'darwin', {})).toEqual({ program: '/usr/bin/open', args: ['/Users/me/exports'] });
  expect(fileManager('C:\\Users\\me\\My ad.mp4', false, 'win32', { SystemRoot: 'D:\\Windows' })).toEqual({ program: 'D:\\Windows\\explorer.exe', args: ['/select,"C:\\Users\\me\\My ad.mp4"'], raw: true });
  expect(fileManager('/home/me/exports/My ad.mp4', false, 'linux', { DISPLAY: ':0' })).toEqual({ program: 'xdg-open', args: ['/home/me/exports'] });
  expect(fileManager('/home/me/exports', true, 'linux', {})).toBeNull();
});

it.runIf(process.platform === 'linux' && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY)('says where to go when there is no screen to open anything on', async () => {
  await expect(reveal('/home/me/exports', true)).rejects.toMatchObject({ hint: expect.stringContaining('/home/me/exports') });
});
