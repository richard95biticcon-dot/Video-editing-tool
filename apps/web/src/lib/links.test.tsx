import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { makeConfig, mockApi, ok, renderApp } from '@/test/utils.tsx';
import { useConfig, useSupportEmail } from './config.ts';
import { setPublicUrl, shareUrl } from './links.ts';

afterEach(() => setPublicUrl(null));

describe('shareUrl', () => {
  it('uses the community’s public address when the operator has set one', () => {
    setPublicUrl('https://guild.example.com/');
    expect(shareUrl('/community/post/p1')).toBe('https://guild.example.com/community/post/p1');
    expect(shareUrl('register?invite=GUILD-42')).toBe('https://guild.example.com/register?invite=GUILD-42');
  });

  it('falls back to the page’s own address in a browser', () => {
    expect(shareUrl('/u/ada')).toBe(`${window.location.origin}/u/ada`);
  });

  it('does not hand out a shell’s own loopback address', () => {
    // The Android shell serves the app from https://localhost: a link built from it would reach nobody.
    const shell = window as unknown as { Capacitor?: { isNativePlatform: () => boolean } };
    shell.Capacitor = { isNativePlatform: () => true };
    try {
      expect(shareUrl('/u/ada')).toBe('/u/ada');
      setPublicUrl('https://guild.example.com');
      expect(shareUrl('/u/ada')).toBe('https://guild.example.com/u/ada');
    } finally {
      delete shell.Capacitor;
    }
  });

  it('follows the server’s configuration as soon as it has loaded', async () => {
    function Probe() {
      const config = useConfig();
      const supportEmail = useSupportEmail();
      return config.data ? <p>write to {supportEmail}</p> : <p>loading</p>;
    }
    mockApi({
      'GET /api/auth/me': ok(null),
      'GET /api/config': ok(makeConfig({ publicUrl: 'https://guild.example.com', supportEmail: 'help@guild.example' })),
    });
    renderApp(<Probe />);
    expect(await screen.findByText('write to help@guild.example')).toBeInTheDocument();
    expect(shareUrl('/events/e1')).toBe('https://guild.example.com/events/e1');
  });
});
