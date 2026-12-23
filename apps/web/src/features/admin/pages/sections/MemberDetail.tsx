import { useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ChevronDown, Gift, KeyRound, MonitorSmartphone, ShieldBan, ShieldCheck, UserRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PLANS, ROLES, planFor, type Role, type Tier } from '@guild/shared';
import type { AdminMemberDetail } from '@guild/shared/admin';
import { PAID_TIERS, type AdminMembership, type MembershipSource, type PaidTier } from '@guild/shared/billing';
import { api, errorMessage, fieldErrors } from '@/lib/api.ts';
import { useMe } from '@/lib/auth.tsx';
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  CardHeader,
  ConfirmDialog,
  CopyButton,
  Dialog,
  DropdownMenu,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  EmptyState,
  ErrorState,
  Field,
  Input,
  RelativeTime,
  Select,
  Skeleton,
  SkeletonGroup,
  SkeletonText,
  Textarea,
  formatDate,
  formatDateTime,
  formatNumber,
  useToast,
} from '@/ui';
import { adminKeys, invalidateMember, useMember, useMemberMembership } from '../../api.ts';
import { AccountAccessCard, ClosingExplained } from '../../components/AccountAccessCard.tsx';
import { RoleBadge, StatusBadge, TierBadge } from '../../components/Badges.tsx';
import { MemberActionDialogs, type MemberAction } from '../../components/MemberActions.tsx';
import { ROLE_LABELS, humanize } from '../../labels.ts';

const SOURCE_LABELS: Record<MembershipSource, string> = {
  free: 'No paid plan',
  subscription: 'Paid subscription',
  grant: 'Granted by the team',
  code: 'Unlocked with a code',
  included: 'Set on the account itself',
};

const GRANT_SOURCE_LABELS = { admin: 'Granted by the team', code: 'From a code', external: 'Held before billing kept records' } as const;

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2">
      <dt className="shrink-0 text-sm text-muted">{label}</dt>
      <dd className="min-w-0 text-right text-sm font-medium break-words text-fg">{children}</dd>
    </div>
  );
}

/** "Chrome on macOS" from a user-agent string, falling back to the start of the raw text. */
function describeDevice(userAgent: string): string {
  if (userAgent === '') return 'Unknown device';
  const browser = /Edg\//.test(userAgent) ? 'Edge' : /Firefox\//.test(userAgent) ? 'Firefox' : /Chrome\//.test(userAgent) ? 'Chrome' : /Safari\//.test(userAgent) ? 'Safari' : null;
  const system = /Android/.test(userAgent)
    ? 'Android'
    : /iPhone|iPad|iOS/.test(userAgent)
      ? 'iOS'
      : /Mac OS X|Macintosh/.test(userAgent)
        ? 'macOS'
        : /Windows/.test(userAgent)
          ? 'Windows'
          : /Linux/.test(userAgent)
            ? 'Linux'
            : null;
  const app = /Electron\//.test(userAgent) ? 'Desktop app' : browser;
  if (app && system) return `${app} on ${system}`;
  return app ?? system ?? userAgent.slice(0, 60);
}

interface GrantForm {
  tier: PaidTier;
  endsOn: string;
  note: string;
}

/** `closed` is an account its owner closed: the record is shown, nothing can be granted to it any more. */
function MembershipCard({ member, closed }: { member: AdminMemberDetail; closed: boolean }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const membership = useMemberMembership(member.id);
  const [granting, setGranting] = useState(false);
  const [form, setForm] = useState<GrantForm>({ tier: 'pro', endsOn: '', note: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [revoking, setRevoking] = useState<string | null>(null);

  const applied = (result: AdminMembership): void => {
    queryClient.setQueryData(adminKeys.membership(member.id), result);
    invalidateMember(queryClient);
  };

  const openGrant = (): void => {
    setForm({ tier: 'pro', endsOn: '', note: '' });
    setErrors({});
    setFormError(null);
    setGranting(true);
  };

  const submitGrant = (): void => {
    // The plan lasts through the chosen day, in the admin's own time zone.
    const endsAt = form.endsOn === '' ? null : new Date(`${form.endsOn}T23:59:59`);
    if (endsAt !== null && Number.isNaN(endsAt.getTime())) {
      setErrors({ endsAt: 'Use a valid date' });
      return;
    }
    setErrors({});
    setFormError(null);
    setBusy(true);
    api
      .post<AdminMembership>('/billing/grants', { userId: member.id, tier: form.tier, endsAt: endsAt?.toISOString() ?? null, note: form.note.trim() })
      .then((result) => {
        applied(result);
        toast.success(`${member.name} now has ${planFor(form.tier).name}`, endsAt ? `Until ${formatDate(endsAt, 'long')}.` : 'With no end date.');
        setGranting(false);
      })
      .catch((error: unknown) => {
        const reported = fieldErrors(error);
        if (Object.keys(reported).length > 0) setErrors(reported);
        else setFormError(errorMessage(error));
      })
      .finally(() => setBusy(false));
  };

  const revoke = async (grantId: string): Promise<void> => {
    try {
      applied(await api.delete<AdminMembership>(`/billing/grants/${encodeURIComponent(grantId)}`));
      toast.success('Grant revoked');
    } catch (error) {
      toast.error('The grant was not revoked', errorMessage(error));
    }
  };

  const data = membership.data;
  const today = new Date().toISOString().slice(0, 10);

  return (
    <Card padding="lg">
      <CardHeader
        title="Membership"
        description="What the member's plan rests on. Time-limited grants end by themselves."
        className="flex-col sm:flex-row"
        action={
          closed ? undefined : (
            <Button size="sm" variant="secondary" icon={Gift} onClick={openGrant}>
              Grant a plan
            </Button>
          )
        }
      />
      {membership.isPending ? (
        <SkeletonGroup label="Loading membership">
          <SkeletonText lines={3} />
        </SkeletonGroup>
      ) : membership.isError || !data ? (
        <ErrorState error={membership.error} onRetry={() => void membership.refetch()} size="sm" />
      ) : (
        <>
          <dl className="divide-y divide-line">
            <Fact label="Plan">{planFor(data.membership.tier).name}</Fact>
            <Fact label="Comes from">{SOURCE_LABELS[data.membership.source]}</Fact>
            {data.membership.renewsAt ? <Fact label="Renews on">{formatDate(data.membership.renewsAt, 'long')}</Fact> : null}
            {data.membership.endsAt ? (
              <Fact label="Ends on">
                {formatDate(data.membership.endsAt, 'long')}
                {data.membership.tierAfterEnd ? `, then ${planFor(data.membership.tierAfterEnd).name}` : ''}
              </Fact>
            ) : null}
          </dl>
          {data.membership.paymentIssue ? (
            <Alert tone="danger" className="mt-4">
              The latest subscription payment failed. The payment provider is retrying.
            </Alert>
          ) : null}

          <h4 className="mt-5 text-eyebrow text-faint">Grants</h4>
          {data.grants.length === 0 ? (
            <p className="mt-2 text-sm text-muted">No plan has been granted to this member.</p>
          ) : (
            <ul className="mt-2 divide-y divide-line">
              {data.grants.map((grant) => (
                <li key={grant.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2.5">
                  <div className="min-w-0 flex-1 basis-48">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-fg">
                      {planFor(grant.tier).name}
                      <Badge tone={grant.active ? 'success' : 'neutral'} size="sm">
                        {grant.active ? 'In force' : grant.revokedAt ? 'Revoked' : 'Ended'}
                      </Badge>
                    </p>
                    <p className="text-caption text-muted">
                      {GRANT_SOURCE_LABELS[grant.source]}
                      {grant.code ? ` (${grant.code})` : ''}
                      {grant.grantedBy ? ` by ${grant.grantedBy.name}` : ''} on {formatDate(grant.createdAt)} ·{' '}
                      {grant.endsAt ? `${grant.active ? 'ends' : 'ended'} ${formatDate(grant.endsAt)}` : 'no end date'}
                    </p>
                    {grant.note ? <p className="mt-0.5 text-caption text-muted">“{grant.note}”</p> : null}
                  </div>
                  {grant.active && !closed ? (
                    <Button size="sm" variant="ghost" onClick={() => setRevoking(grant.id)}>
                      Revoke
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}

          {data.subscriptions.length > 0 ? (
            <>
              <h4 className="mt-5 text-eyebrow text-faint">Subscriptions</h4>
              <ul className="mt-2 divide-y divide-line">
                {data.subscriptions.map((subscription) => (
                  <li key={subscription.id} className="py-2.5 text-sm">
                    <p className="font-medium text-fg">
                      {planFor(subscription.tier).name}, {subscription.interval === 'year' ? 'yearly' : 'monthly'} · {humanize(subscription.status)}
                      {subscription.cancelAtPeriodEnd ? ' · will not renew' : ''}
                    </p>
                    <p className="text-caption text-muted">
                      Started {formatDate(subscription.startedAt)}
                      {subscription.endedAt ? ` · ended ${formatDate(subscription.endedAt)}` : subscription.currentPeriodEnd ? ` · paid until ${formatDate(subscription.currentPeriodEnd)}` : ''}
                    </p>
                    <p className="mt-1 flex flex-wrap items-center gap-2 font-mono text-xs text-muted">
                      <span className="break-all">{subscription.stripeSubscriptionId}</span>
                      <CopyButton text={subscription.stripeSubscriptionId} label="Copy subscription id" />
                    </p>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </>
      )}

      <Dialog
        open={granting}
        onClose={busy ? () => undefined : () => setGranting(false)}
        title={`Grant a plan to ${member.name}`}
        description="The member gets the plan at once and is not charged. With an end date, they move back to what they had when it passes."
        footer={
          <>
            <Button variant="secondary" onClick={() => setGranting(false)} disabled={busy}>
              Cancel
            </Button>
            <Button loading={busy} onClick={submitGrant}>
              Grant plan
            </Button>
          </>
        }
      >
        <div className="grid gap-4">
          {formError ? <Alert tone="danger">{formError}</Alert> : null}
          <Field label="Plan" error={errors.tier}>
            <Select value={form.tier} onChange={(event) => setForm({ ...form, tier: event.target.value as PaidTier })}>
              {PAID_TIERS.map((tier) => (
                <option key={tier} value={tier}>
                  {planFor(tier).name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Last day" optional hint="Leave empty for a grant with no end date." error={errors.endsAt}>
            <Input type="date" min={today} value={form.endsOn} onChange={(event) => setForm({ ...form, endsOn: event.target.value })} />
          </Field>
          <Field label="Note" optional hint="For the team only, for example why the plan was granted." error={errors.note}>
            <Textarea rows={2} maxLength={300} value={form.note} onChange={(event) => setForm({ ...form, note: event.target.value })} />
          </Field>
        </div>
      </Dialog>
      <ConfirmDialog
        open={revoking !== null}
        onClose={() => setRevoking(null)}
        title="Revoke this grant?"
        description={`${member.name} moves to the highest plan they still have a right to: a subscription, another grant, or the free plan.`}
        confirmLabel="Revoke grant"
        tone="danger"
        onConfirm={async () => {
          if (revoking) await revoke(revoking);
        }}
      />
    </Card>
  );
}

export default function MemberDetail({ id }: { id: string }) {
  const me = useMe();
  const member = useMember(id);
  const [action, setAction] = useState<MemberAction | null>(null);

  const back = (
    <Link to="/admin/members" className="touch-target -ml-1 mb-4 inline-flex min-h-9 items-center gap-1.5 rounded-full px-1 text-sm font-medium text-muted hover:text-fg">
      <ArrowLeft className="size-4" aria-hidden="true" />
      All members
    </Link>
  );

  if (member.isPending) {
    return (
      <>
        {back}
        <SkeletonGroup label="Loading the member">
          <Card padding="lg" className="flex items-center gap-4">
            <Skeleton circle className="size-14" />
            <div className="flex-1">
              <Skeleton className="h-6 w-48" />
              <Skeleton className="mt-2 h-4 w-32" />
            </div>
          </Card>
          <Card padding="lg" className="mt-4">
            <SkeletonText lines={5} />
          </Card>
        </SkeletonGroup>
      </>
    );
  }
  if (member.isError) {
    return (
      <>
        {back}
        {member.error.code === 'not_found' ? (
          <EmptyState icon={UserRound} title="There is no member with this id" description="The account may have been removed, or the link is wrong." action={{ label: 'All members', to: '/admin/members' }} />
        ) : (
          <ErrorState error={member.error} onRetry={() => void member.refetch()} />
        )}
      </>
    );
  }

  const data = member.data;
  const self = data.id === me.id;
  // An account its owner closed: an anonymised record that can be read but not changed.
  const closed = data.status === 'deleted';
  const business = Object.entries(data.business).filter(([, value]) => value !== '');

  return (
    <>
      {back}
      <Card padding="lg">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <Avatar name={data.name} src={data.avatarUrl} seed={data.id} size="lg" decorative />
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-heading text-fg">{data.name}</h2>
            <p className="truncate text-sm text-muted">{closed ? 'The name, handle and email address were erased' : `@${data.handle} · ${data.email}`}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <TierBadge tier={data.tier} />
              <RoleBadge role={data.role} />
              <StatusBadge status={data.status} />
              {self ? <Badge tone="info">This is you</Badge> : null}
            </div>
          </div>
        </div>
        {data.headline ? <p className="mt-4 text-[0.9375rem] text-fg">{data.headline}</p> : null}
        {closed ? (
          <Alert tone="neutral" title="The owner closed this account" className="mt-5">
            <p>It is kept only as a record. Nothing about it can be changed, and it cannot be reopened.</p>
            <ClosingExplained />
          </Alert>
        ) : (
          <div className="mt-5 flex flex-wrap gap-2.5">
            <Button to={`/u/${data.handle}`} variant="secondary" size="sm" icon={UserRound}>
              View profile
            </Button>
            <DropdownMenu
              trigger={
                <Button variant="secondary" size="sm" iconRight={ChevronDown}>
                  Change plan
                </Button>
              }
            >
              <DropdownMenuRadioGroup<Tier> label="Plan, with no end date" value={data.tier} onValueChange={(tier) => tier !== data.tier && setAction({ kind: 'tier', member: data, tier })}>
                {PLANS.map((plan) => (
                  <DropdownMenuRadioItem key={plan.tier} value={plan.tier}>
                    {plan.name}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenu>
            {self ? null : (
              <DropdownMenu
                trigger={
                  <Button variant="secondary" size="sm" iconRight={ChevronDown}>
                    Change role
                  </Button>
                }
              >
                <DropdownMenuRadioGroup<Role> label="Role" value={data.role} onValueChange={(role) => role !== data.role && setAction({ kind: 'role', member: data, role })}>
                  {ROLES.map((role) => (
                    <DropdownMenuRadioItem key={role} value={role}>
                      {ROLE_LABELS[role]}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenu>
            )}
            {self ? null : data.status === 'active' ? (
              <Button variant="secondary" size="sm" icon={ShieldBan} onClick={() => setAction({ kind: 'suspend', member: data })}>
                Suspend
              </Button>
            ) : (
              <Button size="sm" icon={ShieldCheck} onClick={() => setAction({ kind: 'reinstate', member: data })}>
                Reinstate
              </Button>
            )}
          </div>
        )}
        {self ? <p className="mt-3 text-caption text-muted">You cannot change your own role or suspend yourself. Another admin can.</p> : null}
      </Card>

      {/* grid-cols-1 gives the single column a zero minimum, so a long device name is cut off inside its card
          instead of widening every card past the window. */}
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
        <MembershipCard member={data} closed={closed} />
        {closed ? null : <AccountAccessCard member={data} />}

        <Card padding="lg">
          <CardHeader title="Account" />
          <dl className="divide-y divide-line">
            <Fact label="Joined">{formatDateTime(data.createdAt)}</Fact>
            <Fact label="Last seen">{data.lastSeenAt ? <RelativeTime date={data.lastSeenAt} /> : 'Never'}</Fact>
            <Fact label="Setup">{data.onboarded ? 'Finished' : 'Not finished'}</Fact>
            <Fact label="Level">
              {formatNumber(data.level)} · {formatNumber(data.xp)} XP
            </Fact>
            <Fact label="Streak">{data.streak === 1 ? '1 day' : `${formatNumber(data.streak)} days`}</Fact>
            <Fact label="AI credits">
              <span className="inline-flex items-center gap-2">
                {formatNumber(data.aiCredits)}
                {closed ? null : (
                  <Button variant="link" size="sm" onClick={() => setAction({ kind: 'credits', member: data })}>
                    Change
                  </Button>
                )}
              </span>
            </Fact>
            <Fact label="Reports about them">
              {formatNumber(data.reports.against)}
              {data.reports.openAgainst > 0 ? (
                <>
                  {' · '}
                  <Link to="/admin/moderation" className="font-semibold text-brand-text underline underline-offset-2">
                    {data.reports.openAgainst} open
                  </Link>
                </>
              ) : null}
            </Fact>
            <Fact label="Reports they sent">{formatNumber(data.reports.filed)}</Fact>
          </dl>
        </Card>

        <Card padding="lg">
          <CardHeader
            title="Signed-in devices"
            description={data.sessions.length === 0 ? undefined : 'Sessions that are still valid, most recently used first.'}
            className="flex-col sm:flex-row"
            action={
              data.sessions.length > 0 ? (
                <Button size="sm" variant="secondary" icon={KeyRound} onClick={() => setAction({ kind: 'revoke', member: data })}>
                  Sign out everywhere
                </Button>
              ) : undefined
            }
          />
          {data.sessions.length === 0 ? (
            <p className="text-sm text-muted">This member is not signed in anywhere.</p>
          ) : (
            <ul className="divide-y divide-line">
              {data.sessions.map((session) => (
                <li key={session.id} className="flex items-center gap-3 py-2.5">
                  <MonitorSmartphone className="size-5 shrink-0 text-muted" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-fg">
                      {describeDevice(session.userAgent)}
                      {session.current ? <span className="ml-2 font-normal text-muted">(this session)</span> : null}
                    </p>
                    <p className="text-caption text-muted">
                      Signed in {formatDate(session.createdAt)} · last active <RelativeTime date={session.lastUsedAt} />
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {business.length > 0 || data.bio ? (
          <Card padding="lg">
            <CardHeader title="What they told us" description="From their profile and onboarding answers." />
            {data.bio ? <p className="mb-3 text-sm whitespace-pre-line text-fg">{data.bio}</p> : null}
            <dl className="divide-y divide-line">
              {business.map(([key, value]) => (
                <Fact key={key} label={humanize(key)}>
                  {key === 'stage' ? humanize(value) : value}
                </Fact>
              ))}
            </dl>
          </Card>
        ) : null}

        <Card padding="lg" className="lg:col-span-2">
          <CardHeader title="History" description="What the team has done with this account." />
          {data.history.length === 0 ? (
            <p className="text-sm text-muted">Nothing yet. Changes made in this console are listed here.</p>
          ) : (
            <ol className="divide-y divide-line">
              {data.history.map((entry) => (
                <li key={entry.id} className="py-2.5">
                  <p className="text-sm text-fg">{entry.summary}</p>
                  <p className="text-caption text-muted">
                    {entry.actor?.name ?? entry.actorName} · <RelativeTime date={entry.createdAt} />
                  </p>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>

      <MemberActionDialogs action={action} onClose={() => setAction(null)} />
    </>
  );
}
