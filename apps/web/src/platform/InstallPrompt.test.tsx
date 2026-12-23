import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { BRAND } from '@guild/shared';
import { makeConfig, makeUser, mockApi, ok, renderApp } from '@/test/utils.tsx';
import InstallPrompt from './InstallPrompt.tsx';
import { type BeforeInstallPromptEvent, captureInstallPrompt } from './install.ts';

const IOS_SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1';

function renderCard() {
  mockApi({ 'GET /api/auth/me': ok(makeUser()), 'GET /api/config': ok(makeConfig()) });
  return renderApp(<InstallPrompt />, { path: '/settings/account' });
}

function offerInstall(outcome: 'accepted' | 'dismissed'): { prompt: ReturnType<typeof vi.fn> } {
  const prompt = vi.fn(async () => undefined);
  const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt, userChoice: Promise.resolve({ outcome }) });
  window.dispatchEvent(event as BeforeInstallPromptEvent);
  expect(event.defaultPrevented).toBe(true);
  return { prompt };
}

beforeAll(() => {
  captureInstallPrompt();
});

describe('InstallPrompt', () => {
  it('explains honestly when the browser cannot install apps', () => {
    renderCard();
    expect(screen.getByRole('heading', { name: `Install ${BRAND.name}` })).toBeInTheDocument();
    expect(screen.getByText('This browser cannot install apps')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Install the app' })).not.toBeInTheDocument();
  });

  it('shows the Add to Home Screen steps on iOS Safari', () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(IOS_SAFARI);
    renderCard();
    const steps = within(screen.getByRole('list', { name: 'How to install on iPhone and iPad' })).getAllByRole('listitem');
    expect(steps).toHaveLength(3);
    expect(steps[0]).toHaveTextContent('Tap the Share button');
    expect(steps[1]).toHaveTextContent('Add to Home Screen');
  });

  it('opens the browser prompt where there is one and confirms the installation', async () => {
    const user = userEvent.setup();
    renderCard();
    const { prompt } = offerInstall('accepted');
    await user.click(await screen.findByRole('button', { name: 'Install the app' }));
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(await screen.findByText(`${BRAND.name} is installed`, { selector: 'p' })).toBeInTheDocument();
  });

  it('keeps offering the steps when the member dismisses the browser prompt', async () => {
    const user = userEvent.setup();
    renderCard();
    offerInstall('dismissed');
    await user.click(await screen.findByRole('button', { name: 'Install the app' }));
    expect(await screen.findByText('This browser cannot install apps')).toBeInTheDocument();
  });

  it('shows the installed state after the browser reports the installation', async () => {
    renderCard();
    window.dispatchEvent(new Event('appinstalled'));
    expect(await screen.findByRole('heading', { name: `${BRAND.name} is installed` })).toBeInTheDocument();
    expect(screen.getByText('Installed')).toBeInTheDocument();
  });

  it('shows the installed state inside the installed app', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(display-mode: standalone)',
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    renderCard();
    expect(screen.getByRole('heading', { name: `${BRAND.name} is installed` })).toBeInTheDocument();
    expect(screen.getByText('You are using the installed app on this device.')).toBeInTheDocument();
  });

  it('describes the desktop app and opens its connection settings', async () => {
    const user = userEvent.setup();
    const openConnectionSettings = vi.fn();
    window.guildDesktop = Object.assign({ version: '1.4.0' }, { mode: 'standalone', openConnectionSettings });
    renderCard();
    expect(screen.getByRole('heading', { name: `${BRAND.name} for desktop` })).toBeInTheDocument();
    expect(screen.getByText('Version 1.4.0')).toBeInTheDocument();
    expect(screen.getByText(/Running on this computer/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Connection settings' }));
    expect(openConnectionSettings).toHaveBeenCalledTimes(1);
  });

  it('names the community a desktop app is connected to', () => {
    window.guildDesktop = Object.assign({ version: '1.4.0' }, { mode: 'hosted', serverUrl: 'https://guild.example.com' });
    renderCard();
    expect(screen.getByText('guild.example.com')).toBeInTheDocument();
  });

  it('describes the mobile app', () => {
    window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android' };
    window.__GUILD_API_URL__ = 'https://guild.example.com';
    renderCard();
    expect(screen.getByRole('heading', { name: `${BRAND.name} for Android` })).toBeInTheDocument();
    expect(screen.getByText('guild.example.com')).toBeInTheDocument();
  });
});
