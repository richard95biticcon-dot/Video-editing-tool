import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  type NotificationPreferences,
  type NotificationType,
  NOTIFICATION_TYPES,
  NOTIFICATION_TYPE_INFO,
} from '@guild/shared/messaging';
import { type ApiError, api, errorMessage } from '@/lib/api.ts';
import { Button, Dialog, ErrorState, SkeletonGroup, SkeletonText, Switch, useToast } from '@/ui';
import { messagingApi, messagingKeys } from '../data.ts';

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
      description="Choose what you want to hear about. Changes are saved as you make them."
      footer={<Button onClick={onClose}>Done</Button>}
    >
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
