import { describe, expect, it } from 'vitest';
import { installGuide } from './install.ts';

const UA = {
  iosSafari: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1',
  iosChrome: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
  iosInstagram: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22C152 Instagram 361.0.0.35.82',
  macSafari: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15',
  macChrome: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  windowsFirefox: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0',
  androidFirefox: 'Mozilla/5.0 (Android 15; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0',
};

describe('which manual install steps to show', () => {
  it('knows the iOS browsers', () => {
    expect(installGuide('ios', UA.iosSafari, false)).toBe('ios-safari');
    expect(installGuide('ios', UA.iosChrome, false)).toBe('ios-browser');
    expect(installGuide('ios', UA.iosInstagram, false)).toBe('ios-in-app');
  });

  it('knows Safari on a Mac from Chromium on a Mac', () => {
    expect(installGuide('macos', UA.macSafari, false)).toBe('macos-safari');
    expect(installGuide('macos', UA.macChrome, true)).toBe('browser-menu');
  });

  it('points to the browser menu where one can install, and says so where none can', () => {
    expect(installGuide('android', UA.androidFirefox, false)).toBe('browser-menu');
    expect(installGuide('windows', UA.windowsFirefox, false)).toBe('unsupported');
    expect(installGuide('linux', '', false)).toBe('unsupported');
  });
});
