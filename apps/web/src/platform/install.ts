import { useSyncExternalStore } from 'react';
import type { OperatingSystem } from '@/lib/platform.ts';

/** Chromium's install event (not in lib.dom). */
export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: BeforeInstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();

function emit(): void {
  listeners.forEach((listener) => listener());
}

/** Starts listening for the browser's install offer. Must run before the event fires, so initPlatform() calls it at boot. */
export function captureInstallPrompt(): void {
  window.addEventListener('beforeinstallprompt', (event) => {
    // Keep the event: the browser's own banner is replaced by the button in Settings.
    event.preventDefault();
    deferred = event as BeforeInstallPromptEvent;
    emit();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    installed = true;
    emit();
  });
}

export type InstallState = 'available' | 'installed' | 'unavailable';

function getState(): InstallState {
  if (installed) return 'installed';
  return deferred ? 'available' : 'unavailable';
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Whether the browser currently offers to install the app, and a function that shows its prompt. */
export function useInstallPrompt(): { state: InstallState; install: () => Promise<boolean> } {
  const state = useSyncExternalStore(subscribe, getState, () => 'unavailable' as const);
  const install = async (): Promise<boolean> => {
    const event = deferred;
    if (!event) return false;
    await event.prompt();
    const choice = await event.userChoice;
    // The event can be used once; the browser fires a new one if the member dismissed the prompt.
    deferred = null;
    emit();
    return choice.outcome === 'accepted';
  };
  return { state, install };
}

/**
 * How to install by hand where the browser offers no button for a page to press:
 *
 *   ios-safari     Share, then "Add to Home Screen"
 *   ios-browser    another iOS browser (Chrome, Edge, Firefox): the same entry lives in its share menu
 *   ios-in-app     an app's built-in browser (a link opened from a social app): it cannot install anything
 *   macos-safari   File, then "Add to Dock"
 *   browser-menu   a Chromium browser that has not offered the prompt (yet), or Firefox for Android: its menu has "Install"
 *   unsupported    this browser cannot install web apps (desktop Firefox)
 */
export type InstallGuide = 'ios-safari' | 'ios-browser' | 'ios-in-app' | 'macos-safari' | 'browser-menu' | 'unsupported';

export function installGuide(os: OperatingSystem, userAgent: string, supportsPrompt: boolean): InstallGuide {
  if (os === 'ios') {
    if (/FBAN|FBAV|FB_IAB|Instagram|Line\/|LinkedInApp|Twitter|TikTok|musical_ly|GSA\//i.test(userAgent)) return 'ios-in-app';
    return /CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|DuckDuckGo|Brave/i.test(userAgent) ? 'ios-browser' : 'ios-safari';
  }
  if (supportsPrompt) return 'browser-menu';
  if (os === 'macos' && /Safari\//.test(userAgent) && !/Chrome\/|Chromium\/|Edg\//.test(userAgent)) return 'macos-safari';
  if (os === 'android' && /Firefox\//.test(userAgent)) return 'browser-menu';
  return 'unsupported';
}

/** True in browsers that fire `beforeinstallprompt` (Chromium). */
export function supportsInstallPrompt(): boolean {
  return typeof window !== 'undefined' && 'onbeforeinstallprompt' in window;
}
