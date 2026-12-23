import { useCallback, useState } from 'react';
import { BRAND } from '@guild/shared';
import { storage, useStoredState } from '@/lib/storage.ts';

/**
 * System notifications: the operating system's own notification, shown through the browser's Notification API
 * while the app is open but not in front (another tab, a minimised window, the desktop app behind other windows).
 *
 * This is everything the product can do outside its own window. There is no push service and no email, so
 * nothing reaches a member whose app is closed; the copy next to the switch says exactly that.
 *
 * The choice is kept per device: the permission belongs to this browser, so the switch does too.
 */

const STORAGE_KEY = 'messaging.systemNotifications';
const ICON = `${import.meta.env.BASE_URL}icon-192.png`;

/** `unsupported` when this browser or shell has no Notification API (the mobile shells, some in-app browsers). */
export type SystemNotificationPermission = 'unsupported' | NotificationPermission;

const notificationApi = (): typeof Notification | null =>
  typeof window !== 'undefined' && typeof window.Notification === 'function' ? window.Notification : null;

export function systemNotificationPermission(): SystemNotificationPermission {
  return notificationApi()?.permission ?? 'unsupported';
}

/** Switched on for this device, and the browser still allows it. */
export function systemNotificationsOn(): boolean {
  return storage.get<boolean>(STORAGE_KEY, false) === true && systemNotificationPermission() === 'granted';
}

/** True while the member is not looking at the app: the tab is hidden, or the window is behind another one. */
const inBackground = (): boolean => document.visibilityState !== 'visible' || !document.hasFocus();

function raise(title: string, body: string | undefined, tag: string, onOpen?: () => void): boolean {
  const Api = notificationApi();
  if (!Api) return false;
  try {
    // The tag makes several open tabs replace one another's copy instead of stacking the same notification.
    const shown = new Api(title, { body, tag, icon: ICON });
    shown.onclick = () => {
      window.focus();
      shown.close();
      onOpen?.();
    };
    return true;
  } catch {
    // Chrome on Android has the API but only lets a service worker show notifications: the constructor throws.
    return false;
  }
}

export interface SystemNotification {
  title: string;
  body?: string;
  /** Identifies what it is about, so a repeat replaces the earlier one. */
  tag: string;
  /** Runs when the member clicks the notification, after the window came to the front. */
  onOpen: () => void;
}

/**
 * Shows a system notification when the member switched them on and the app is in the background.
 * Returns whether one was shown, so the caller can skip its in-app announcement.
 */
export function showSystemNotification(notification: SystemNotification): boolean {
  if (!systemNotificationsOn() || !inBackground()) return false;
  return raise(notification.title, notification.body, `guild.${notification.tag}`, notification.onOpen);
}

export type EnableResult = 'on' | 'blocked' | 'unsupported';

/** Older Safari takes a callback instead of returning a promise. */
function requestPermission(Api: typeof Notification): Promise<NotificationPermission> {
  return new Promise((resolve) => {
    const pending = Api.requestPermission(resolve) as Promise<NotificationPermission> | undefined;
    pending?.then(resolve, () => resolve(Api.permission));
  });
}

/**
 * Asks the browser for permission (the browser shows its own prompt the first time) and switches system
 * notifications on for this device. A first notification confirms it, and proves that this browser can
 * really show one from an open page.
 */
export async function enableSystemNotifications(): Promise<EnableResult> {
  const Api = notificationApi();
  if (!Api) return 'unsupported';
  const permission = Api.permission === 'default' ? await requestPermission(Api) : Api.permission;
  if (permission !== 'granted') return 'blocked';
  const confirmed = raise(`${BRAND.name} notifications are on`, `You will see them here while ${BRAND.name} is open in the background.`, 'guild.enabled');
  if (!confirmed) return 'unsupported';
  storage.set(STORAGE_KEY, true);
  return 'on';
}

export function disableSystemNotifications(): void {
  storage.set(STORAGE_KEY, false);
}

export interface SystemNotificationsControl {
  permission: SystemNotificationPermission;
  /** Switched on and allowed by the browser. */
  enabled: boolean;
  enable: () => Promise<EnableResult>;
  disable: () => void;
}

/** The switch in the notification preferences. */
export function useSystemNotifications(): SystemNotificationsControl {
  const [stored] = useStoredState<boolean>(STORAGE_KEY, false);
  const [permission, setPermission] = useState<SystemNotificationPermission>(systemNotificationPermission);

  const enable = useCallback(async () => {
    const result = await enableSystemNotifications();
    setPermission(result === 'unsupported' ? 'unsupported' : systemNotificationPermission());
    return result;
  }, []);

  return { permission, enabled: stored === true && permission === 'granted', enable, disable: disableSystemNotifications };
}
