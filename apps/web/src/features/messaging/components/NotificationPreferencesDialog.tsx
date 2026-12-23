import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BRAND } from '@guild/shared';
import {
  type NotificationPreferences,
  type NotificationType,
  NOTIFICATION_TYPES,
  NOTIFICATION_TYPE_INFO,
} from '@guild/shared/messaging';
import { type ApiError, api, errorMessage } from '@/lib/api.ts';
import { Button, Dialog, ErrorState, SkeletonGroup, SkeletonText, Switch, useToast } from '@/ui';
import { messagingApi, messagingKeys } from '../data.ts';
import { useSystemNotifications } from '../systemNotifications.ts';

/**
 * The one way a notification can show outside the app's own window, and the plain statement of what the
 * product does not do. The switch belongs to this device, because the browser's permission does.
 */
function DeviceNotifications() {
  const toast = useToast();
  const { permission, enabled, enable, disable } = useSystemNotifications();
  const [asking, setAsking] = useState(false);

  const change = async (on: boolean) => {
    if (!on) {
      disable();
      return;
    }
    setAsking(true);
    const result = await enable();
    setAsking(false);
    if (result === 'blocked') {
      toast.error('Notifications are blocked', 'Allow notifications for this site in your browser settings, then switch this on again.');
    } else if (result === 'unsupported') {
      toast.error('This device cannot show them', 'This browser does not let an open page show system notifications.');
    }
  };

  let description = `Show a notification from your computer or browser when something arrives while ${BRAND.name} is open in the background: in another tab or behind another window.`;
  if (permission === 'unsupported') description = 'This browser or app cannot show system notifications.';
  else if (permission === 'denied') description = 'Notifications from this site are blocked in your browser settings. Allow them there, then switch this on.';

  return (
    <section aria-labelledby="device-notifications-title" className="mb-5 rounded-lg bg-wash p-4">
      <h3 id="device-notifications-title" className="text-eyebrow text-muted">
        On this device
      </h3>
      <Switch
        trailing
        label="System notifications"
        description={description}
        checked={enabled}
        disabled={asking || permission === 'unsupported' || permission === 'denied'}
        onChange={(event) => void change(event.target.checked)}
      />
      <p className="mt-2 text-caption text-muted">
        {BRAND.name} does not send email or push notifications. While the app is closed nothing reaches you: everything you missed is waiting on the bell
        when you open it again.
      </p>
    </section>
  );
}

/** Which kinds of notification the member wants. Every switch saves immediately. Mount it only while it is open. */
export function NotificationPreferencesDialog({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const query = useQuery<NotificationPreferences, ApiError>({
    queryKey: messagingKeys.notificationPreferences,
    queryFn: ({ signal }) => messagingApi.notificationPreferences(signal),
  });

  const toggle = async (type: NotificationType, enabled: boolean) => {
    const previous = queryClient.getQueryData<NotificationPreferences>(messagingKeys.notificationPreferences);
    if (!previous) return;
    const muted = enabled ? previous.muted.filter((item) => item !== type) : [...new Set([...previous.muted, type])];
    queryClient.setQueryData<NotificationPreferences>(messagingKeys.notificationPreferences, { muted });
    try {
      const saved = await api.put<NotificationPreferences>('/messaging/notifications/preferences', { muted });
      queryClient.setQueryData(messagingKeys.notificationPreferences, saved);
    } catch (error) {
      queryClient.setQueryData(messagingKeys.notificationPreferences, previous);
      toast.error('Your preference was not saved', errorMessage(error));
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title="Notification preferences"
      description="Choose what you want to hear about in the app. Changes are saved as you make them."
      footer={<Button onClick={onClose}>Done</Button>}
    >
      <DeviceNotifications />
      {query.isPending ? (
        <SkeletonGroup label="Loading your preferences">
          <SkeletonText lines={6} />
        </SkeletonGroup>
      ) : query.isError ? (
        <ErrorState size="sm" error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {NOTIFICATION_TYPES.map((type) => {
            const info = NOTIFICATION_TYPE_INFO[type];
            return (
              <li key={type}>
                <Switch
                  trailing
                  label={info.label}
                  description={info.description}
                  checked={!info.mutable || !query.data.muted.includes(type)}
                  disabled={!info.mutable}
                  onChange={(event) => void toggle(type, event.target.checked)}
                />
              </li>
            );
          })}
        </ul>
      )}
    </Dialog>
  );
}
