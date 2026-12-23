import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import type { BlockedMember } from '@guild/shared/messaging';
import { type ApiError, api, errorMessage } from '@/lib/api.ts';
import { Avatar, Button, Dialog, EmptyState, ErrorState, RelativeTime, SkeletonGroup, SkeletonText, useToast } from '@/ui';
import { messagingApi, messagingKeys } from '../data.ts';

/** The members someone has blocked, with a way back. Mount it only while it is open. */
export function BlockedMembersDialog({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [pending, setPending] = useState<string | null>(null);
  const query = useQuery<BlockedMember[], ApiError>({
    queryKey: messagingKeys.blocks,
    queryFn: ({ signal }) => messagingApi.blocks(signal),
  });

  const unblock = async ({ member }: BlockedMember) => {
    setPending(member.id);
    try {
      await api.delete(`/messaging/blocks/${member.id}`);
      queryClient.setQueryData<BlockedMember[]>(messagingKeys.blocks, (current) => current?.filter((item) => item.member.id !== member.id));
      void queryClient.invalidateQueries({ queryKey: messagingKeys.all });
      toast.success(`You unblocked ${member.name}`);
    } catch (error) {
      toast.error('Could not unblock this member', errorMessage(error));
    } finally {
      setPending(null);
    }
  };

  return (
    <Dialog open onClose={onClose} title="Blocked members" description="Blocked members cannot message you, and you hear nothing about what they do." size="sm">
      {query.isPending ? (
        <SkeletonGroup label="Loading blocked members">
          <SkeletonText lines={3} />
        </SkeletonGroup>
      ) : query.isError ? (
        <ErrorState size="sm" error={query.error} onRetry={() => void query.refetch()} />
      ) : query.data.length === 0 ? (
        <EmptyState
          size="sm"
          headingLevel={3}
          icon={ShieldCheck}
          title="You have not blocked anyone"
          description="To block someone, open your conversation with them and choose Block from the menu."
        />
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {query.data.map((blocked) => (
            <li key={blocked.member.id} className="flex items-center gap-3 py-2.5">
              <Avatar name={blocked.member.name} src={blocked.member.avatarUrl} seed={blocked.member.id} size="sm" decorative />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-fg">{blocked.member.name}</p>
                <p className="truncate text-xs text-muted">
                  @{blocked.member.handle} · blocked <RelativeTime date={blocked.blockedAt} />
                </p>
              </div>
              <Button size="sm" variant="secondary" onClick={() => void unblock(blocked)} loading={pending === blocked.member.id}>
                Unblock
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
