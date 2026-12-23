import { afterEach, describe, expect, it, vi } from 'vitest';
import { handleBackButton, navigateInApp, pathFromAppUrl } from './native.ts';

afterEach(() => {
  document.body.innerHTML = '';
});

describe('the Android back button', () => {
  it('closes the open dialog first', () => {
    document.body.innerHTML = '<div id="layer"><div role="dialog"><button id="inside">Save</button></div></div>';
    const keys: string[] = [];
    document.getElementById('layer')?.addEventListener('keydown', (event) => keys.push(event.key));
    document.getElementById('inside')?.focus();
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => undefined);

    expect(handleBackButton(true)).toBe('close-overlay');
    expect(keys).toEqual(['Escape']);
    expect(back).not.toHaveBeenCalled();
  });

  it('closes the innermost overlay when several are open, even without focus inside', () => {
    document.body.innerHTML = '<div role="dialog" id="outer"></div><div role="menu" id="menu"></div>';
    const closed: string[] = [];
    for (const id of ['outer', 'menu']) document.getElementById(id)?.addEventListener('keydown', () => closed.push(id));
    expect(handleBackButton(false)).toBe('close-overlay');
    expect(closed).toEqual(['menu']);
  });

  it('goes back in history when there is somewhere to go', () => {
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => undefined);
    expect(handleBackButton(true)).toBe('history-back');
    expect(back).toHaveBeenCalledTimes(1);
  });

  it('leaves the app from the first screen', () => {
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => undefined);
    expect(handleBackButton(false)).toBe('leave-app');
    expect(back).not.toHaveBeenCalled();
  });
});

describe('links that open the app', () => {
  const API = 'https://guild.example.com';

  it('maps a link to this community onto the same in-app route', () => {
    expect(pathFromAppUrl('https://guild.example.com/learn/offers/the-grand-slam-offer?tab=quiz#notes', API)).toBe(
      '/learn/offers/the-grand-slam-offer?tab=quiz#notes',
    );
    expect(pathFromAppUrl('https://guild.example.com/', API)).toBe('/');
  });

  it('maps a custom-scheme link', () => {
    expect(pathFromAppUrl('marketersguild://learn/offers', API)).toBe('/learn/offers');
    expect(pathFromAppUrl('marketersguild://community', API)).toBe('/community');
  });

  it('refuses links to other sites, to the API, and garbage', () => {
    expect(pathFromAppUrl('https://evil.example.org/learn', API)).toBeNull();
    expect(pathFromAppUrl('https://guild.example.com/api/auth/logout', API)).toBeNull();
    expect(pathFromAppUrl('https://guild.example.com/learn', '')).toBeNull();
    expect(pathFromAppUrl('not a link', API)).toBeNull();
  });

  it('navigates without reloading the page', () => {
    const seen: string[] = [];
    const onPop = (): void => void seen.push(window.location.pathname + window.location.search);
    window.addEventListener('popstate', onPop);
    navigateInApp('/learn/offers?from=link');
    window.removeEventListener('popstate', onPop);
    expect(seen).toEqual(['/learn/offers?from=link']);
    window.history.replaceState(null, '', '/');
  });
});
