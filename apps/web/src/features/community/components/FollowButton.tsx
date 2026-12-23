import { UserCheck, UserPlus } from 'lucide-react';
import { errorMessage } from '@/lib/api.ts';
import { Button, type ButtonSize, useToast } from '@/ui';
import { useFollow } from '../api.ts';

export interface FollowButtonProps {
  member: { id: string; handle: string; name: string };
  following: boolean;
  size?: ButtonSize;
  fullWidth?: boolean;
  className?: string;
}

/** Follow or unfollow a member. The button flips at once and flips back if the server refuses. */
export function FollowButton({ member, following, size = 'md', fullWidth = false, className }: FollowButtonProps) {
  const follow = useFollow(member);
  const toast = useToast();
  return (
    <Button
      variant={following ? 'secondary' : 'primary'}
      size={size}
      fullWidth={fullWidth}
      className={className}
      icon={following ? UserCheck : UserPlus}
      aria-pressed={following}
      aria-label={following ? `Following ${member.name}. Press to unfollow` : `Follow ${member.name}`}
      onClick={() =>
        follow.mutate(!following, {
          onError: (error) => toast.error(following ? 'Could not unfollow' : 'Could not follow', errorMessage(error)),
        })
      }
    >
      {following ? 'Following' : 'Follow'}
    </Button>
  );
}
