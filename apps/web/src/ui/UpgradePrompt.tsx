import { Check, Sparkles } from 'lucide-react';
import { planFor, type Tier } from '@guild/shared';
import { cn } from '@/lib/cn.ts';
import { Button } from './Button.tsx';

export interface UpgradePromptProps {
  /** The lowest tier that unlocks the feature. */
  tier: Tier;
  /** What is locked, in the member's words: "Live events", "This lesson". */
  feature?: string;
  /** A tighter layout for cards, lists and lesson gates. */
  compact?: boolean;
  className?: string;
}

/**
 * Shown wherever a member meets something their plan does not include. It names the plan,
 * lists what that plan really contains (from PLANS in @guild/shared) and links to /upgrade.
 */
export function UpgradePrompt({ tier, feature, compact = false, className }: UpgradePromptProps) {
  const plan = planFor(tier);
  const title = feature ? `${feature} ${feature.endsWith('s') && !feature.endsWith('ss') ? 'are' : 'is'} part of ${plan.name}` : `Unlock this with ${plan.name}`;
  const href = `/upgrade?plan=${plan.tier}`;

  if (compact) {
    return (
      <div className={cn('flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border border-gold/40 bg-gold-soft p-4', className)}>
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-gold text-black" aria-hidden="true">
          <Sparkles className="size-[1.125rem]" />
        </span>
        <div className="min-w-0 flex-1 basis-48">
          <p className="text-subheading text-fg">{title}</p>
          <p className="text-caption text-muted">{plan.tagline}</p>
        </div>
        <Button to={href} size="sm" variant="inverse">
          See plans
        </Button>
      </div>
    );
  }

  return (
    <section
      aria-label={`Upgrade to ${plan.name}`}
      className={cn('relative mx-auto max-w-xl overflow-hidden rounded-2xl border border-line bg-surface p-6 shadow-md sm:p-8', className)}
    >
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-[linear-gradient(90deg,var(--brand),var(--accent),var(--gold))]" />
      <p className="flex items-center gap-2 text-eyebrow text-gold-text">
        <Sparkles className="size-3.5" aria-hidden="true" />
        {plan.name} membership
      </p>
      <h2 className="mt-3 text-title">{title}</h2>
      <p className="mt-2 text-body text-muted">{plan.tagline}</p>
      <ul className="mt-5 grid gap-2.5">
        {plan.features.slice(0, 4).map((item) => (
          <li key={item} className="flex items-start gap-2.5 text-[0.9375rem] text-fg">
            <Check className="mt-0.5 size-4 shrink-0 text-success-text" aria-hidden="true" />
            {item}
          </li>
        ))}
      </ul>
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Button to={href} size="lg">
          See plans
        </Button>
        <Button to="/home" variant="ghost">
          Not now
        </Button>
      </div>
    </section>
  );
}
