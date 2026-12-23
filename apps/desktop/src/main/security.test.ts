import { describe, expect, it } from 'vitest';
import { APP_ORIGIN, SHELL_ORIGIN, decideNavigation, isAppPath, isExternalUrl, isPermissionGranted, originOf } from './security.ts';

const STANDALONE = [SHELL_ORIGIN, APP_ORIGIN];
const HOSTED = [SHELL_ORIGIN, 'https://guild.example.com'];

describe('originOf', () => {
  it('works for web and app URLs', () => {
    expect(originOf('app://guild/learn/offers?x=1')).toBe('app://guild');
    expect(originOf('https://guild.example.com:8443/login')).toBe('https://guild.example.com:8443');
    expect(originOf('file:///etc/passwd')).toBeNull();
    expect(originOf('about:blank')).toBeNull();
    expect(originOf('nonsense')).toBeNull();
  });
});

describe('decideNavigation', () => {
  it('keeps the window on the product', () => {
    expect(decideNavigation('app://guild/home', STANDALONE)).toBe('allow');
    expect(decideNavigation('app://shell/error.html?kind=hosted', STANDALONE)).toBe('allow');
    expect(decideNavigation('https://guild.example.com/learn', HOSTED)).toBe('allow');
  });

  it('sends every other web link to the system browser', () => {
    expect(decideNavigation('https://example.com/article', STANDALONE)).toBe('external');
    expect(decideNavigation('mailto:support@example.com', STANDALONE)).toBe('external');
    // In hosted mode the bundled app is not reachable, and neither is a look-alike of the community.
    expect(decideNavigation('app://guild/home', HOSTED)).toBe('deny');
    expect(decideNavigation('https://guild.example.com.evil.test/login', HOSTED)).toBe('external');
    expect(decideNavigation('http://guild.example.com/login', HOSTED)).toBe('external');
    expect(decideNavigation('https://guild.example.com:8443/login', HOSTED)).toBe('external');
  });

  it('refuses everything that is neither', () => {
    for (const target of ['file:///etc/passwd', 'javascript:alert(1)', 'data:text/html,<script>1</script>', 'chrome://settings', 'app://other/home', 'smb://server/share', '']) {
      expect(decideNavigation(target, STANDALONE), target).toBe('deny');
    }
  });
});

describe('isExternalUrl', () => {
  it('allows only http, https and mailto', () => {
    expect(isExternalUrl('https://example.com')).toBe(true);
    expect(isExternalUrl('http://example.com')).toBe(true);
    expect(isExternalUrl('mailto:a@example.com')).toBe(true);
    expect(isExternalUrl('file:///Applications/Calculator.app')).toBe(false);
    expect(isExternalUrl('ms-msdt:/id')).toBe(false);
    expect(isExternalUrl('not a url')).toBe(false);
  });
});

describe('isPermissionGranted', () => {
  it('grants copy, full screen and system notifications to the product, nothing else and nobody else', () => {
    expect(isPermissionGranted('clipboard-sanitized-write', 'app://guild/learn', STANDALONE)).toBe(true);
    expect(isPermissionGranted('fullscreen', 'https://guild.example.com/learn', HOSTED)).toBe(true);
    // The member's opt-in "System notifications" switch (notification preferences) needs the Notification API.
    expect(isPermissionGranted('notifications', 'app://guild/notifications', STANDALONE)).toBe(true);
    expect(isPermissionGranted('notifications', 'https://guild.example.com/notifications', HOSTED)).toBe(true);
    for (const permission of ['media', 'geolocation', 'clipboard-read', 'openExternal', 'midi', 'pointerLock']) {
      expect(isPermissionGranted(permission, 'app://guild/learn', STANDALONE), permission).toBe(false);
    }
    expect(isPermissionGranted('notifications', 'https://video.example.com/embed', STANDALONE)).toBe(false);
    expect(isPermissionGranted('fullscreen', 'https://video.example.com/embed', STANDALONE)).toBe(false);
    expect(isPermissionGranted('fullscreen', '', STANDALONE)).toBe(false);
  });
});

describe('isAppPath', () => {
  it('accepts absolute in-app paths only', () => {
    expect(isAppPath('/learn')).toBe(true);
    expect(isAppPath('/search?q=offer#top')).toBe(true);
    expect(isAppPath('//evil.test/learn')).toBe(false);
    expect(isAppPath('/\\evil.test')).toBe(false);
    expect(isAppPath('https://evil.test')).toBe(false);
    expect(isAppPath('learn')).toBe(false);
  });
});
