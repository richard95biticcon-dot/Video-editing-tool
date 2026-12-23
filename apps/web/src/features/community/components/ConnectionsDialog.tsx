import { UsersRound } from 'lucide-react';
import { Dialog, EmptyState, ErrorState, LoadMore, Skeleton, SkeletonGroup } from '@/ui';
import { useConnections } from '../api.ts';
import { MemberCard } from './MemberCard.tsx';

export interface ConnectionsDialogProps {
  open: boolean;
  onClose: () => void;
  member: { handle: string; name: string };
  direction: 'followers' | 'following';
  isMe: boolean;
}

/** Who follows a member, or whom they follow, most recent first. */
export function ConnectionsDialog({ open, onClose, member, direction, isMe }: ConnectionsDialogProps) {
  const query = useConnections(member.handle, direction, open);
  const members = query.data?.pages.flatMap((page) => page.items) ?? [];
  const who = isMe ? 'You' : member.name;

  return (
    <Dialog open={open} onClose={onClose} title={direction === 'followers' ? 'Followers' : 'Following'} description={`${isMe ? 'Your' : `${member.name}'s`} ${direction}`}>
      {query.isPending ? (
        <SkeletonGroup label="Loading members" className="flex flex-col gap-4 py-2">
          {[0, 1, 2].map((index) => (
            <div key={index} className="flex items-center gap-3">
              <Skeleton circle className="size-10" />
              <Skeleton className="h-4 w-40" />
            </div>
          ))}
        </SkeletonGroup>
      ) : query.isError ? (
        <ErrorState size="sm" error={query.error} onRetry={() => void query.refetch()} />
      ) : members.length === 0 ? (
        <EmptyState
          size="sm"
          headingLevel={3}
          icon={UsersRound}
          title={direction === 'followers' ? 'No followers yet' : 'Not following anyone yet'}
          description={direction === 'followers' ? `${who} ${isMe ? 'have' : 'has'} no followers so far.` : `${who} ${isMe ? 'do' : 'does'} not follow anyone so far.`}
        />
      ) : (
        <>
          <ul className="divide-y divide-line">
            {members.map((item) => (
              <li key={item.id}>
                <MemberCard member={item} compact />
              </li>
            ))}
          </ul>
          <LoadMore hasMore={query.hasNextPage} loading={query.isFetchingNextPage} onLoadMore={() => void query.fetchNextPage()} />
        </>
      )}
    </Dialog>
  );
}
