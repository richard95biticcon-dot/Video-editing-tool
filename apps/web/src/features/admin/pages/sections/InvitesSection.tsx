import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Ban, CircleCheck, Copy, Ellipsis, Link2, Plus, Search, Ticket, Trash2, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PLANS, planFor, type Tier } from '@guild/shared';
import { CODE_LIST_STATUSES, type CodeListStatus, type InviteCode } from '@guild/shared/billing';
import { api, errorMessage, fieldErrors } from '@/lib/api.ts';
import { shareUrl } from '@/lib/links.ts';
import {
  Alert,
  Badge,
  Button,
  ConfirmDialog,
  Dialog,
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuSeparator,
  EmptyState,
  ErrorState,
  Field,
  IconButton,
  Input,
  LoadMore,
  RelativeTime,
  Select,
  Skeleton,
  SkeletonGroup,
  SkeletonText,
  formatDate,
  formatNumber,
  useToast,
} from '@/ui';
import { adminKeys, flatten, useCodes, usePlatformSettings, useRedemptions } from '../../api.ts';
import { DataTable, type Column } from '../../components/DataTable.tsx';
import { CODE_STATUS_LABELS, CODE_STATUS_TONES, REGISTRATION_LABELS } from '../../labels.ts';

const STATUS_FILTER_LABELS: Record<CodeListStatus, string> = { all: 'All codes', ...CODE_STATUS_LABELS };

const describeGrant = (code: Pick<InviteCode, 'tier' | 'durationDays'>): string =>
  code.tier === 'free' ? 'Invitation only' : `${planFor(code.tier).name}${code.durationDays ? ` for ${code.durationDays} days` : ', no end date'}`;

// The sign-up address with the code filled in, for someone outside this window. Inside the desktop and mobile
// apps the page's own address is internal, so the link is built from the community's public address; without
// one there is no link worth copying (null), only the code itself.
const inviteLink = (code: string): string | null => {
  const link = shareUrl(`/register?invite=${encodeURIComponent(code)}`);
  return /^https?:\/\//.test(link) ? link : null;
};

interface CodeForm {
  code: string;
  tier: Tier;
  durationDays: string;
  maxUses: string;
  expiresOn: string;
  note: string;
}

const EMPTY_FORM: CodeForm = { code: '', tier: 'free', durationDays: '', maxUses: '', expiresOn: '', note: '' };

/** '' -> null (no limit); a whole number -> that number; anything else -> an error for the field. */
function optionalCount(value: string): number | null | 'invalid' {
  if (value.trim() === '') return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 'invalid';
}

function NewCodeDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (code: InviteCode) => void }) {
  const [form, setForm] = useState<CodeForm>(EMPTY_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const today = new Date().toISOString().slice(0, 10);

  useEffect(() => {
    if (!open) return;
    setForm(EMPTY_FORM);
    setErrors({});
    setFormError(null);
  }, [open]);

  const set = (key: keyof CodeForm) => (event: { target: { value: string } }) => setForm((current) => ({ ...current, [key]: event.target.value }));

  const submit = (): void => {
    const durationDays = form.tier === 'free' ? null : optionalCount(form.durationDays);
    const maxUses = optionalCount(form.maxUses);
    const expiresAt = form.expiresOn === '' ? null : new Date(`${form.expiresOn}T23:59:59`);
    const problems: Record<string, string> = {};
    if (durationDays === 'invalid') problems.durationDays = 'Enter a whole number of days, or leave it empty';
    if (maxUses === 'invalid') problems.maxUses = 'Enter a whole number, or leave it empty';
    if (expiresAt !== null && Number.isNaN(expiresAt.getTime())) problems.expiresAt = 'Use a valid date';
    setErrors(problems);
    setFormError(null);
    if (Object.keys(problems).length > 0) return;

    setBusy(true);
    api
      .post<InviteCode>('/billing/codes', {
        ...(form.code.trim() === '' ? {} : { code: form.code.trim().toUpperCase() }),
        tier: form.tier,
        durationDays,
        maxUses,
        expiresAt: expiresAt?.toISOString() ?? null,
        note: form.note.trim(),
      })
      .then((created) => {
        onCreated(created);
        onClose();
      })
      .catch((error: unknown) => {
        const reported = fieldErrors(error);
        if (Object.keys(reported).length > 0) setErrors(reported);
        else setFormError(errorMessage(error));
      })
      .finally(() => setBusy(false));
  };

  return (
    <Dialog
      open={open}
      onClose={busy ? () => undefined : onClose}
      title="New code"
      description="A code lets someone join when registration is invite only. It can also carry a plan."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button loading={busy} onClick={submit}>
            Create code
          </Button>
        </>
      }
    >
      <form
        className="grid gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        {formError ? <Alert tone="danger">{formError}</Alert> : null}
        <Field label="Code" optional hint="Leave empty to have one generated. Letters, numbers and dashes." error={errors.code}>
          <Input value={form.code} onChange={set('code')} maxLength={40} autoComplete="off" spellCheck={false} className="font-mono uppercase" data-autofocus="" />
        </Field>
        <Field label="What it gives" error={errors.tier}>
          <Select value={form.tier} onChange={(event) => setForm((current) => ({ ...current, tier: event.target.value as Tier }))}>
            <option value="free">An invitation to join (no plan)</option>
            {PLANS.filter((plan) => plan.tier !== 'free').map((plan) => (
              <option key={plan.tier} value={plan.tier}>
                The {plan.name} plan
              </option>
            ))}
          </Select>
        </Field>
        {form.tier === 'free' ? null : (
          <Field label="Plan lasts (days)" optional hint="Leave empty for a plan with no end date." error={errors.durationDays}>
            <Input type="number" inputMode="numeric" min={1} step={1} value={form.durationDays} onChange={set('durationDays')} />
          </Field>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Number of uses" optional hint="Empty means unlimited." error={errors.maxUses}>
            <Input type="number" inputMode="numeric" min={1} step={1} value={form.maxUses} onChange={set('maxUses')} />
          </Field>
          <Field label="Last day it works" optional hint="Empty means it never expires." error={errors.expiresAt}>
            <Input type="date" min={today} value={form.expiresOn} onChange={set('expiresOn')} />
          </Field>
        </div>
        <Field label="Note" optional hint="For the team: who the code is for." error={errors.note}>
          <Input value={form.note} onChange={set('note')} maxLength={200} />
        </Field>
        {/* Lets Enter in any field submit; the visible button lives in the dialog footer. */}
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}

function RedemptionsDialog({ code, onClose }: { code: InviteCode | null; onClose: () => void }) {
  const redemptions = useRedemptions(code?.id ?? null);
  return (
    <Dialog open={code !== null} onClose={onClose} title={code ? `Who used ${code.code}` : ''} size="sm">
      {redemptions.isPending ? (
        <SkeletonGroup label="Loading who used the code">
          <SkeletonText lines={3} />
        </SkeletonGroup>
      ) : redemptions.isError ? (
        <ErrorState error={redemptions.error} onRetry={() => void redemptions.refetch()} size="sm" />
      ) : redemptions.data.length === 0 ? (
        <p className="text-sm text-muted">Nobody has used this code yet.</p>
      ) : (
        <ul className="divide-y divide-line">
          {redemptions.data.map((entry) => (
            <li key={entry.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
              <span className="min-w-0">
                {entry.user ? (
                  <Link to={`/admin/members/${entry.user.id}`} className="font-semibold text-brand-text hover:underline">
                    {entry.user.name}
                  </Link>
                ) : (
                  <span className="text-muted">An account that no longer exists</span>
                )}
                <span className="block text-caption text-muted">{entry.context === 'registration' ? 'Used it to join' : 'Redeemed it in billing settings'}</span>
              </span>
              <RelativeTime date={entry.redeemedAt} className="shrink-0 text-caption text-muted" />
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}

export default function InvitesSection() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const settings = usePlatformSettings();
  const [status, setStatus] = useState<CodeListStatus>('all');
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setQ(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);
  const codes = useCodes({ status, q });

  const [creating, setCreating] = useState(false);
  const [viewing, setViewing] = useState<InviteCode | null>(null);
  const [deleting, setDeleting] = useState<InviteCode | null>(null);

  const refresh = (): void => {
    void queryClient.invalidateQueries({ queryKey: adminKeys.codes });
    void queryClient.invalidateQueries({ queryKey: adminKeys.audit });
  };

  const setDisabled = (code: InviteCode, disabled: boolean): void => {
    api
      .patch<InviteCode>(`/billing/codes/${encodeURIComponent(code.id)}`, { disabled })
      .then(() => {
        toast.success(disabled ? `${code.code} is disabled` : `${code.code} works again`);
        refresh();
      })
      .catch((error: unknown) => toast.error('The code was not changed', errorMessage(error)));
  };

  /** Copies text, or shows it so it can be copied by hand where the clipboard is not available. */
  const copy = (text: string, done: string, detail?: string): void => {
    const write = async (): Promise<void> => navigator.clipboard.writeText(text);
    write().then(
      () => toast.success(done, detail),
      () => toast.error('Could not copy it for you', `Copy it by hand: ${text}`),
    );
  };

  const rows = flatten(codes.data);
  const filtered = status !== 'all' || q !== '';
  const columns: Column<InviteCode>[] = [
    {
      key: 'code',
      header: 'Code',
      cell: (code) => (
        <span className="flex min-h-11 items-center">
          {/* Wide enough for a generated code on one line; longer ones wrap at their dashes. */}
          <span className="min-w-[8.5rem] font-mono text-[0.8125rem] font-semibold [overflow-wrap:anywhere] text-fg">{code.code}</span>
        </span>
      ),
    },
    { key: 'gives', header: 'Gives', cell: (code) => <span className="whitespace-nowrap">{describeGrant(code)}</span> },
    {
      key: 'uses',
      header: 'Used',
      cell: (code) => (
        <span className="whitespace-nowrap tabular-nums">
          {formatNumber(code.uses)}
          {code.maxUses === null ? '' : ` of ${formatNumber(code.maxUses)}`}
        </span>
      ),
    },
    { key: 'status', header: 'Status', cell: (code) => <Badge tone={CODE_STATUS_TONES[code.status]}>{CODE_STATUS_LABELS[code.status]}</Badge> },
    { key: 'expires', header: 'Expires', cell: (code) => <span className="whitespace-nowrap text-muted">{code.expiresAt ? formatDate(code.expiresAt) : 'Never'}</span> },
    { key: 'note', header: 'Note', className: 'min-w-64 text-muted', cell: (code) => code.note || <span className="text-faint">None</span> },
    {
      key: 'created',
      header: 'Created',
      cell: (code) => (
        <span className="whitespace-nowrap text-muted">
          {formatDate(code.createdAt)}
          {code.createdBy ? ` by ${code.createdBy.name}` : ''}
        </span>
      ),
    },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      cell: (code) => (
        <DropdownMenu trigger={<IconButton icon={Ellipsis} label={`Actions for ${code.code}`} />} align="end" minWidth={14}>
          <DropdownMenuItem icon={Copy} onSelect={() => copy(code.code, 'Code copied')}>
            Copy code
          </DropdownMenuItem>
          {inviteLink(code.code) ? (
            <DropdownMenuItem icon={Link2} onSelect={() => copy(inviteLink(code.code) ?? code.code, 'Invite link copied', 'Anyone who opens it finds the code already filled in.')}>
              Copy invite link
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem icon={Users} onSelect={() => setViewing(code)}>
            See who used it
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          {code.status === 'disabled' ? (
            <DropdownMenuItem icon={CircleCheck} onSelect={() => setDisabled(code, false)}>
              Enable
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem icon={Ban} onSelect={() => setDisabled(code, true)}>
              Disable
            </DropdownMenuItem>
          )}
          {code.uses === 0 ? (
            <DropdownMenuItem icon={Trash2} danger onSelect={() => setDeleting(code)}>
              Delete
            </DropdownMenuItem>
          ) : null}
        </DropdownMenu>
      ),
    },
  ];

  return (
    <>
      {settings.data ? (
        <Alert tone={settings.data.registration.mode === 'invite' ? 'info' : 'neutral'} className="mb-4">
          Registration is <strong className="font-semibold">{REGISTRATION_LABELS[settings.data.registration.mode].toLowerCase()}</strong>.{' '}
          {settings.data.registration.mode === 'invite'
            ? 'Nobody can join without one of these codes.'
            : settings.data.registration.mode === 'open'
              ? 'Codes are optional for joining, and still unlock the plan they carry.'
              : 'Nobody can join right now, with or without a code. Members can still redeem a code for a plan.'}{' '}
          <Link to="/admin/settings" className="font-semibold underline underline-offset-2">
            Change who can join
          </Link>
        </Alert>
      ) : null}

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-[minmax(0,1fr)_11rem_auto]">
        <Field label="Search codes" hideLabel className="col-span-2 sm:col-span-1">
          <Input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Code or note" leading={<Search aria-hidden="true" />} />
        </Field>
        <Field label="Status" hideLabel>
          <Select value={status} onChange={(event) => setStatus(event.target.value as CodeListStatus)}>
            {CODE_LIST_STATUSES.map((value) => (
              <option key={value} value={value}>
                {STATUS_FILTER_LABELS[value]}
              </option>
            ))}
          </Select>
        </Field>
        <Button icon={Plus} onClick={() => setCreating(true)}>
          New code
        </Button>
      </div>

      {codes.isPending ? (
        <SkeletonGroup label="Loading codes" className="grid gap-2">
          {[0, 1, 2, 3].map((index) => (
            <Skeleton key={index} className="h-14 w-full rounded-lg" />
          ))}
        </SkeletonGroup>
      ) : codes.isError ? (
        <ErrorState error={codes.error} onRetry={() => void codes.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={Ticket}
          title={filtered ? 'No codes match' : 'No codes yet'}
          description={filtered ? 'Try another search or status.' : 'Create a code to invite someone, or to give a plan to a partner, a guest or a contest winner.'}
          action={filtered ? undefined : { label: 'New code', onClick: () => setCreating(true), icon: Plus }}
        />
      ) : (
        <>
          <DataTable label="Invite and upgrade codes" columns={columns} rows={rows} rowKey={(code) => code.id} minWidth={62} />
          <LoadMore hasMore={codes.hasNextPage} loading={codes.isFetchingNextPage} onLoadMore={() => void codes.fetchNextPage()} label="Load more codes" />
        </>
      )}

      <NewCodeDialog
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={(code) => {
          toast.success(`Code ${code.code} created`, describeGrant(code));
          refresh();
        }}
      />
      <RedemptionsDialog code={viewing} onClose={() => setViewing(null)} />
      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        title={deleting ? `Delete ${deleting.code}?` : ''}
        description="Nobody has used this code, so it can be deleted for good. Anyone who still has it can no longer use it."
        confirmLabel="Delete code"
        tone="danger"
        onConfirm={async () => {
          if (!deleting) return;
          try {
            await api.delete(`/billing/codes/${encodeURIComponent(deleting.id)}`);
            toast.success(`${deleting.code} deleted`);
          } catch (error) {
            toast.error('The code was not deleted', errorMessage(error));
          }
          refresh();
        }}
      />
    </>
  );
}
