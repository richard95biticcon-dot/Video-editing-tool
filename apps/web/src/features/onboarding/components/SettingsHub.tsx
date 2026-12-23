import { ChevronRight, CreditCard, KeyRound, type LucideIcon } from 'lucide-react';
import { planFor } from '@guild/shared';
import { SlotBoundary } from '@/app/shell/SlotBoundary.tsx';
import { useMe } from '@/lib/auth.tsx';
import InstallPrompt from '@/platform/InstallPrompt.tsx';
import { Card, formatNumber } from '@/ui';

function HubLink({ to, icon: Icon, title, description }: { to: string; icon: LucideIcon; title: string; description: string }) {
  return (
    <li>
      <Card to={to} padding="sm" className="flex h-full items-center gap-3.5">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-text" aria-hidden="true">
          <Icon className="size-5" strokeWidth={1.75} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-subheading text-fg">{title}</span>
          <span className="block text-caption text-muted">{description}</span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-faint" aria-hidden="true" />
      </Card>
    </li>
  );
}

/**
 * The part of settings that belongs to other teams, reachable from the first settings screen:
 * the AI connection and billing pages, and the platform's offer to install the app.
 */
export function SettingsHub() {
  const user = useMe();
  const plan = planFor(user.tier);
  return (
    <section aria-labelledby="settings-hub-title" className="flex flex-col gap-3">
      <h2 id="settings-hub-title" className="text-heading text-fg">
        More settings
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        <HubLink
          to="/settings/ai"
          icon={KeyRound}
          title="AI coach"
          description={`${formatNumber(user.aiCredits)} ${user.aiCredits === 1 ? 'credit' : 'credits'} left. Connect your own API key for unlimited coaching.`}
        />
        <HubLink to="/settings/billing" icon={CreditCard} title="Plan and billing" description={`You are on the ${plan.name} plan.`} />
      </ul>
      <SlotBoundary>
        <InstallPrompt />
      </SlotBoundary>
    </section>
  );
}
