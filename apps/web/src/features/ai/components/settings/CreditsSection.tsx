import { Coins, KeyRound, PlugZap } from 'lucide-react';
import { BRAND, planFor } from '@guild/shared';
import { type AiStatus, type CreditLedgerEntry, AI_CREDITS_RULE, aiModel } from '@guild/shared/ai';
import { useMe } from '@/lib/auth.tsx';
import { Badge, Button, Card, ErrorState, LoadMore, ProgressBar, Section, Skeleton, SkeletonGroup, cn, formatDate, formatDateTime, formatNumber } from '@/ui';
import { useCreditLedger } from '../../api.ts';
import { AiNotice } from '../AiNotice.tsx';

const KIND_LABELS: Record<CreditLedgerEntry['kind'], string> = {
  usage: 'Used',
  monthly_topup: 'Monthly top-up',
  plan_change: 'Plan change',
  admin_grant: 'Grant',
};

/** The balance, what feeds it and which connection is in use right now. */
export function CreditsSection({ status }: { status: AiStatus }) {
  const me = useMe();
  const plan = planFor(me.tier);
  const balance = me.aiCredits;
  const { monthlyAllowance, nextTopUpAt } = status.credits;
  const ownKeyActive = status.ownKey?.status === 'active';

  return (
    <Section title="AI credits" description="Credits pay for the coach and the tools when you use the community's AI connection.">
      <Card className="flex flex-col gap-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-caption text-muted">Balance</p>
            <p className="flex items-baseline gap-2">
              <span className="font-display text-display text-fg tabular-nums">{formatNumber(balance)}</span>
              <span className="text-body text-muted">credits</span>
            </p>
          </div>
          {status.connection === 'own' ? (
            <Badge tone={ownKeyActive ? 'success' : 'danger'} icon={KeyRound}>
              {ownKeyActive ? 'Using your own key: credits are not spent' : 'Your key was rejected'}
            </Badge>
          ) : status.connection === 'platform' ? (
            <Badge tone="brand" icon={Coins}>
              Using the community connection · {aiModel(status.model).name}
            </Badge>
          ) : (
            <Badge tone="warning" icon={PlugZap}>
              No AI connection yet
            </Badge>
          )}
        </div>
        <ProgressBar
          value={Math.min(balance, monthlyAllowance)}
          max={Math.max(1, monthlyAllowance)}
          label="Credits left this month"
          valueText={balance > monthlyAllowance ? `${formatNumber(balance)}, including extra credits` : `${formatNumber(balance)} of ${formatNumber(monthlyAllowance)}`}
          tone="gold"
        />
        <p className="text-[0.9375rem] text-muted">
          Your {plan.name} plan includes {formatNumber(monthlyAllowance)} credits a month. Next top-up: {formatDate(nextTopUpAt)}.
        </p>
        <AiNotice status={status} />
        {me.tier === 'elite' ? null : (
          <div>
            <Button to={`/upgrade?plan=${me.tier === 'free' ? 'pro' : 'elite'}`} variant="secondary" size="sm">
              Get a larger monthly allowance
            </Button>
          </div>
        )}
      </Card>

      <Card variant="sunken" className="mt-4">
        <h3 className="text-subheading text-fg">How credits and keys work</h3>
        <dl className="mt-3 flex flex-col gap-3 text-[0.9375rem] text-fg">
          <div>
            <dt className="font-semibold">What a credit is</dt>
            <dd className="text-muted">
              One credit is one US cent of what the AI provider charges at its list price. The cost of each reply is worked out from the amount of text that went in and came out, and rounded up to a whole credit. Longer questions and longer answers cost more;
              every reply shows what it cost.
            </dd>
          </div>
          <div>
            <dt className="font-semibold">When credits arrive</dt>
            <dd className="text-muted">
              {AI_CREDITS_RULE} Credits you did not use are not added on top, and moving to a lower plan takes none away.
            </dd>
          </div>
          <div>
            <dt className="font-semibold">Using your own key instead</dt>
            <dd className="text-muted">
              If you have an Anthropic account, you can connect its API key below. The coach and the tools then run on your account: {BRAND.name} spends none of your credits and sets no limit, and Anthropic bills you directly. Your key is encrypted on our
              server, never shown again and never sent back to your browser. Remove it whenever you like.
            </dd>
          </div>
          <div>
            <dt className="font-semibold">If you run out</dt>
            <dd className="text-muted">Nothing is charged beyond your balance. A reply that would not fit is refused before it starts, and a long reply may be cut short to stay within what you have.</dd>
          </div>
          <div>
            <dt className="font-semibold">While a reply is being written</dt>
            <dd className="text-muted">
              The most the reply can cost is set aside until it is finished, then you are charged what it really cost. With a low balance, a second request may have to wait for the first. If you stop a reply or cancel a tool, you pay for what was
              sent to the model and for an estimate of what it had produced by then, including the thinking it did before writing.
            </dd>
          </div>
        </dl>
      </Card>
    </Section>
  );
}

/** Every change to the balance, newest first. */
export function LedgerSection() {
  const ledger = useCreditLedger();
  return (
    <Section title="Credit history" description="Every top-up, grant and charge.">
      <Card padding="none">
        {ledger.isPending ? (
          <SkeletonGroup label="Loading your credit history" className="flex flex-col gap-3 p-5">
            {[0, 1, 2].map((row) => (
              <Skeleton key={row} className="h-10" />
            ))}
          </SkeletonGroup>
        ) : ledger.isError ? (
          <ErrorState size="sm" error={ledger.error} onRetry={() => void ledger.refetch()} />
        ) : ledger.data.pages[0]?.items.length === 0 ? (
          <p className="p-5 text-[0.9375rem] text-muted">No changes yet. Charges and top-ups will be listed here as they happen.</p>
        ) : (
          <>
            <ul className="divide-y divide-line">
              {ledger.data.pages
                .flatMap((page) => page.items)
                .map((entry) => (
                  <li key={entry.id} className="flex items-center gap-3 px-5 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[0.9375rem] font-medium text-fg">{entry.note || KIND_LABELS[entry.kind]}</p>
                      <p className="text-caption text-muted">
                        <time dateTime={entry.createdAt}>{formatDateTime(entry.createdAt)}</time> · {KIND_LABELS[entry.kind]}
                      </p>
                    </div>
                    <div className="shrink-0 text-right tabular-nums">
                      <p className={cn('text-[0.9375rem] font-semibold', entry.delta > 0 ? 'text-success-text' : 'text-fg')}>
                        {entry.delta > 0 ? '+' : '−'}
                        {formatNumber(Math.abs(entry.delta))}
                      </p>
                      <p className="text-caption text-faint">Balance {formatNumber(entry.balanceAfter)}</p>
                    </div>
                  </li>
                ))}
            </ul>
            <LoadMore hasMore={ledger.hasNextPage} loading={ledger.isFetchingNextPage} onLoadMore={() => void ledger.fetchNextPage()} label="Show older entries" />
          </>
        )}
      </Card>
    </Section>
  );
}
