import type { ComponentType } from 'react';
import { ChevronRight, Lock, LogOut, Monitor, Moon, Settings, Sun, UserRound, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { planFor, tierAtLeast } from '@guild/shared';
import { useMe } from '@/lib/auth.tsx';
import { useTheme, type ThemePreference } from '@/lib/theme.tsx';
import { Avatar, Badge, Button, Card, SegmentedControl } from '@/ui';
import { useNavSections } from '../registry.ts';
import { useSignOut } from './AvatarMenu.tsx';
import { SlotBoundary } from './SlotBoundary.tsx';

function HubLink({ to, label, icon: Icon, locked = false, badge: BadgeSlot }: { to: string; label: string; icon: LucideIcon; locked?: boolean; badge?: ComponentType }) {
  return (
    <Link to={to} className="flex min-h-13 items-center gap-3.5 px-4 text-[0.9375rem] font-medium text-fg transition-colors duration-(--duration-fast) hover:bg-fg/5">
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-text" aria-hidden="true">
        <Icon className="size-[1.125rem]" />
      </span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {locked ? <Lock className="size-4 shrink-0 text-faint" aria-label="Requires an upgrade" /> : null}
      {BadgeSlot ? (
        <SlotBoundary>
          <BadgeSlot />
        </SlotBoundary>
      ) : null}
      <ChevronRight className="size-4 shrink-0 text-faint" aria-hidden="true" />
    </Link>
  );
}

/**
 * /me — the fifth tab on phones. Everything that does not fit in the tab bar lives here:
 * the member's profile, every other destination, appearance and sign out.
 */
export default function MePage() {
  const user = useMe();
  const sections = useNavSections().filter((section) => section.id !== 'settings');
  const { preference, setPreference } = useTheme();
  const signOut = useSignOut();
  const plan = planFor(user.tier);

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <h1 className="sr-only">Me</h1>
      <Card padding="md" className="flex items-center gap-4">
        <Avatar name={user.name} src={user.avatarUrl} seed={user.id} size="lg" decorative />
        <div className="min-w-0 flex-1">
          <p className="truncate text-heading">{user.name}</p>
          <p className="truncate text-sm text-muted">@{user.handle}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Badge tone={user.tier === 'free' ? 'neutral' : 'gold'}>{plan.name}</Badge>
            <Badge tone="brand">Level {user.level}</Badge>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <Button to={`/u/${user.handle}`} variant="secondary" icon={UserRound}>
          View profile
        </Button>
        <Button to="/settings" variant="secondary" icon={Settings}>
          Settings
        </Button>
      </div>

      {user.tier === 'free' ? (
        <Card variant="inverse" to="/upgrade" padding="md">
          <p className="text-eyebrow text-on-inverse/70">{planFor('pro').name}</p>
          <p className="mt-1.5 font-display text-xl leading-snug font-semibold">{planFor('pro').tagline}</p>
          <p className="mt-2 text-sm font-semibold underline decoration-on-inverse/40 underline-offset-4">See plans</p>
        </Card>
      ) : null}

      {sections.map((section) => (
        <nav key={section.id} aria-label={section.label}>
          <h2 className="mb-2 px-1 text-eyebrow text-faint">{section.label}</h2>
          <Card padding="none" className="divide-y divide-line overflow-hidden">
            {section.items.map((item) => (
              <HubLink
                key={item.to}
                to={item.to}
                label={item.label}
                icon={item.icon}
                badge={item.badge}
                locked={item.minTier ? !tierAtLeast(user.tier, item.minTier) : false}
              />
            ))}
          </Card>
        </nav>
      ))}

      <section aria-labelledby="me-appearance">
        <h2 id="me-appearance" className="mb-2 px-1 text-eyebrow text-faint">
          Appearance
        </h2>
        <SegmentedControl<ThemePreference>
          label="Theme"
          fullWidth
          value={preference}
          onValueChange={setPreference}
          options={[
            { value: 'system', label: 'System', icon: Monitor },
            { value: 'light', label: 'Light', icon: Sun },
            { value: 'dark', label: 'Dark', icon: Moon },
          ]}
        />
      </section>

      <Button variant="ghost" icon={LogOut} onClick={() => void signOut()} className="self-center">
        Sign out
      </Button>
    </div>
  );
}
