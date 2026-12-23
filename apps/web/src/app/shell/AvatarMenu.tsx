import { LogOut, Monitor, Moon, Settings, ShieldCheck, Sun, UserRound } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { planFor, roleAtLeast } from '@guild/shared';
import { useAuth, useMe } from '@/lib/auth.tsx';
import { useTheme, type ThemePreference } from '@/lib/theme.tsx';
import {
  Avatar,
  Badge,
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
} from '@/ui';

/** Sign out, then land on the sign-in screen. Shared by the avatar menu and the "Me" hub. */
export function useSignOut(): () => Promise<void> {
  const { logout } = useAuth();
  const navigate = useNavigate();
  return async () => {
    await logout();
    navigate('/login', { replace: true });
  };
}

export function AvatarMenu() {
  const user = useMe();
  const { preference, setPreference } = useTheme();
  const signOut = useSignOut();
  const plan = planFor(user.tier);

  return (
    <DropdownMenu
      align="end"
      label="Account"
      minWidth={15}
      trigger={
        <button
          type="button"
          aria-label={`Account menu for ${user.name}`}
          className="touch-target rounded-full transition-transform duration-(--duration-fast) hover:scale-105 active:scale-95"
        >
          <Avatar name={user.name} src={user.avatarUrl} seed={user.id} size="sm" decorative />
        </button>
      }
    >
      <div className="flex items-center gap-3 px-2.5 py-2">
        <Avatar name={user.name} src={user.avatarUrl} seed={user.id} decorative />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{user.name}</p>
          <p className="truncate text-xs text-muted">@{user.handle}</p>
        </div>
        <Badge tone={user.tier === 'free' ? 'neutral' : 'gold'} size="sm">
          {plan.name}
        </Badge>
      </div>
      <DropdownMenuSeparator />
      <DropdownMenuItem icon={UserRound} to={`/u/${user.handle}`}>
        Profile
      </DropdownMenuItem>
      <DropdownMenuItem icon={Settings} to="/settings">
        Settings
      </DropdownMenuItem>
      {roleAtLeast(user.role, 'moderator') ? (
        <DropdownMenuItem icon={ShieldCheck} to="/admin">
          Admin
        </DropdownMenuItem>
      ) : null}
      <DropdownMenuSeparator />
      <DropdownMenuRadioGroup<ThemePreference> label="Theme" value={preference} onValueChange={setPreference}>
        <DropdownMenuRadioItem value="system" icon={Monitor}>
          System
        </DropdownMenuRadioItem>
        <DropdownMenuRadioItem value="light" icon={Sun}>
          Light
        </DropdownMenuRadioItem>
        <DropdownMenuRadioItem value="dark" icon={Moon}>
          Dark
        </DropdownMenuRadioItem>
      </DropdownMenuRadioGroup>
      <DropdownMenuSeparator />
      <DropdownMenuItem icon={LogOut} onSelect={() => void signOut()}>
        Sign out
      </DropdownMenuItem>
    </DropdownMenu>
  );
}
