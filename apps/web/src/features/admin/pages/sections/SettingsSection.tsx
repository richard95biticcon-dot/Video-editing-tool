import { useEffect, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Megaphone, Send } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BRAND, PLANS, planFor, type Tier } from '@guild/shared';
import {
  ANNOUNCEMENT_BODY_MAX,
  ANNOUNCEMENT_TITLE_MAX,
  CreateAnnouncementSchema,
  type Announcement,
  type PlatformSettings,
  type RegistrationModeName,
} from '@guild/shared/admin';
import { api, errorMessage, fieldErrors } from '@/lib/api.ts';
import { queryKeys } from '@/lib/query.ts';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHeader,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Field,
  Input,
  LoadMore,
  RadioGroup,
  RelativeTime,
  Section,
  Select,
  Skeleton,
  SkeletonGroup,
  SkeletonText,
  Textarea,
  formatNumber,
  pluralize,
  useToast,
} from '@/ui';
import { adminKeys, flatten, useAnnouncements, usePlatformSettings } from '../../api.ts';
import { PricesCard } from '../../components/PricesCard.tsx';
import { SiteSettingsCards } from '../../components/SiteSettingsCards.tsx';
import { REGISTRATION_LABELS } from '../../labels.ts';

const REGISTRATION_OPTIONS: { value: RegistrationModeName; label: string; description: string }[] = [
  { value: 'open', label: REGISTRATION_LABELS.open, description: 'Anyone can create an account.' },
  { value: 'invite', label: REGISTRATION_LABELS.invite, description: 'Joining needs a code from the Invites page.' },
  { value: 'closed', label: REGISTRATION_LABELS.closed, description: 'Nobody new can join. Members keep signing in as usual.' },
];

function RegistrationCard({ settings }: { settings: PlatformSettings }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const current = settings.registration.mode;
  const [mode, setMode] = useState<RegistrationModeName>(current);
  const [busy, setBusy] = useState(false);
  useEffect(() => setMode(current), [current]);

  const save = (next: RegistrationModeName | null): void => {
    setBusy(true);
    api
      .put<PlatformSettings>('/admin/settings/registration', { mode: next })
      .then((updated) => {
        queryClient.setQueryData(adminKeys.settings, updated);
        // The sign-up page reads the public configuration; make it follow at once.
        void queryClient.invalidateQueries({ queryKey: queryKeys.config });
        void queryClient.invalidateQueries({ queryKey: adminKeys.audit });
        toast.success(`Registration is now ${REGISTRATION_LABELS[updated.registration.mode].toLowerCase()}`);
      })
      .catch((error: unknown) => toast.error('Registration was not changed', errorMessage(error)))
      .finally(() => setBusy(false));
  };

  return (
    <Card padding="lg">
      <CardHeader title="Who can join" description="Takes effect immediately, for everyone who opens the sign-up page." />
      <RadioGroup<RegistrationModeName> label="Registration" hideLabel variant="cards" columns={3} value={mode} onValueChange={setMode} options={REGISTRATION_OPTIONS} disabled={busy} />
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button loading={busy} disabled={mode === current} onClick={() => save(mode)}>
          Save
        </Button>
        {settings.registration.overridden ? (
          <Button variant="ghost" disabled={busy} onClick={() => save(null)}>
            Use the server default ({REGISTRATION_LABELS[settings.registration.configured].toLowerCase()})
          </Button>
        ) : null}
      </div>
      <p className="mt-3 text-caption text-muted">
        The server is configured to start as “{REGISTRATION_LABELS[settings.registration.configured].toLowerCase()}” (the REGISTRATION variable).
        {settings.registration.overridden ? ' Your choice here replaces that until you switch back.' : ''}
      </p>
    </Card>
  );
}

interface AnnouncementForm {
  title: string;
  body: string;
  link: string;
  minTier: Tier;
}

const EMPTY_ANNOUNCEMENT: AnnouncementForm = { title: '', body: '', link: '', minTier: 'free' };

const audienceOf = (tier: Tier): string => (tier === 'free' ? 'every member' : tier === 'elite' ? `${planFor('elite').name} members` : `${planFor(tier).name} members and above`);

function AnnouncementCard() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<AnnouncementForm>(EMPTY_ANNOUNCEMENT);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  const review = (): void => {
    // The same schema the server uses, so problems show before anything is sent.
    const parsed = CreateAnnouncementSchema.safeParse(form);
    setFormError(null);
    if (!parsed.success) {
      const problems: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const field = String(issue.path[0] ?? '');
        if (field && !problems[field]) problems[field] = issue.message;
      }
      setErrors(problems);
      return;
    }
    setErrors({});
    setConfirming(true);
  };

  const send = async (): Promise<void> => {
    try {
      const sent = await api.post<Announcement>('/admin/announcements', { ...form, title: form.title.trim(), body: form.body.trim(), link: form.link.trim() || null });
      toast.success('Announcement sent', `It went to ${pluralize(sent.audience, 'member')}.`);
      setForm(EMPTY_ANNOUNCEMENT);
      void queryClient.invalidateQueries({ queryKey: adminKeys.announcements });
      void queryClient.invalidateQueries({ queryKey: adminKeys.audit });
    } catch (error) {
      const reported = fieldErrors(error);
      if (Object.keys(reported).length > 0) setErrors(reported);
      else setFormError(errorMessage(error));
    }
  };

  return (
    <Card padding="lg">
      <CardHeader title="Send an announcement" description="Reaches members as a notification. An announcement cannot be edited or recalled once it is sent." />
      <form
        noValidate
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          review();
        }}
      >
        {formError ? <Alert tone="danger">{formError}</Alert> : null}
        <Field label="Title" error={errors.title} labelAction={`${form.title.length}/${ANNOUNCEMENT_TITLE_MAX}`}>
          <Input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} maxLength={ANNOUNCEMENT_TITLE_MAX} />
        </Field>
        <Field label="Message" error={errors.body} labelAction={`${formatNumber(form.body.length)}/${formatNumber(ANNOUNCEMENT_BODY_MAX)}`}>
          <Textarea rows={4} value={form.body} onChange={(event) => setForm({ ...form, body: event.target.value })} maxLength={ANNOUNCEMENT_BODY_MAX} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Link" optional hint="A page in the app such as /events, or a full https:// address." error={errors.link}>
            <Input value={form.link} onChange={(event) => setForm({ ...form, link: event.target.value })} placeholder="/events" maxLength={500} inputMode="url" autoCapitalize="none" />
          </Field>
          <Field label="Who receives it" error={errors.minTier}>
            <Select value={form.minTier} onChange={(event) => setForm({ ...form, minTier: event.target.value as Tier })}>
              {PLANS.map((plan) => (
                <option key={plan.tier} value={plan.tier}>
                  {plan.tier === 'free' ? 'Every member' : audienceOf(plan.tier).replace(/^./, (letter) => letter.toUpperCase())}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <div>
          <Button type="submit" icon={Send}>
            Review and send
          </Button>
        </div>
      </form>
      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title="Send this announcement?"
        description={
          <>
            “{form.title.trim()}” goes to {audienceOf(form.minTier)} right away. It cannot be taken back.
          </>
        }
        confirmLabel="Send announcement"
        onConfirm={send}
      />
    </Card>
  );
}

function AnnouncementHistory() {
  const announcements = useAnnouncements();
  const items = flatten(announcements.data);

  if (announcements.isPending) {
    return (
      <SkeletonGroup label="Loading announcements">
        <SkeletonText lines={3} />
      </SkeletonGroup>
    );
  }
  if (announcements.isError) return <ErrorState error={announcements.error} onRetry={() => void announcements.refetch()} size="sm" />;
  if (items.length === 0) {
    return (
      <Card padding="none">
        <EmptyState icon={Megaphone} size="sm" title="No announcements yet" description="The ones you send are listed here." headingLevel={3} />
      </Card>
    );
  }
  return (
    <>
      <Card padding="none">
        <ul className="divide-y divide-line">
          {items.map((announcement) => (
            <li key={announcement.id} className="px-4 py-3.5 sm:px-5">
              <p className="flex flex-wrap items-center gap-2 text-subheading text-fg">
                {announcement.title}
                {announcement.minTier === 'free' ? null : <Badge tone="gold">{audienceOf(announcement.minTier)}</Badge>}
              </p>
              <p className="mt-1 text-sm whitespace-pre-line text-muted">{announcement.body}</p>
              <p className="mt-1.5 text-caption text-muted">
                Sent to {pluralize(announcement.audience, 'member')}
                {announcement.createdBy ? ` by ${announcement.createdBy.name}` : ''} <RelativeTime date={announcement.createdAt} />
                {announcement.link ? ` · links to ${announcement.link}` : ''}
              </p>
            </li>
          ))}
        </ul>
      </Card>
      <LoadMore hasMore={announcements.hasNextPage} loading={announcements.isFetchingNextPage} onLoadMore={() => void announcements.fetchNextPage()} label="Load older announcements" />
    </>
  );
}

function ServerCard({ settings }: { settings: PlatformSettings }) {
  const { server, features } = settings;
  const rows: { label: string; value: string; note?: ReactNode }[] = [
    { label: 'Version', value: server.version },
    { label: 'Environment', value: server.standalone ? `${server.environment}, single-user install` : server.environment },
    {
      label: 'Public address',
      value: server.publicUrl,
      note: server.publicUrlConfigured ? undefined : 'PUBLIC_URL is not set, so this is only the local default. Set it to the address members use before going live.',
    },
    { label: 'Owner email', value: server.adminEmail ?? 'Not set', note: server.adminEmail ? 'The account registered with this email becomes an admin.' : undefined },
    {
      label: 'Card payments',
      value: features.billing ? 'Switched on' : 'Not set up',
      note: features.billing ? undefined : 'Set the STRIPE_… variables on the server to sell plans. Codes and grants work without them.',
    },
    {
      label: 'Platform AI connection',
      value: features.ai ? 'Connected' : 'Not connected',
      // The key is connected in the app, not in this console: say where, so nobody goes looking in the environment.
      note: (
        <>
          {features.ai
            ? 'The API key, the model and credit grants are managed in the “Community connection” card under your own Settings, AI.'
            : 'Members can still connect their own AI key. To give every member AI credits, connect the community’s API key in the “Community connection” card under your own Settings, AI.'}{' '}
          <Link to="/settings/ai" className="font-semibold text-brand-text underline underline-offset-2">
            {features.ai ? 'Open AI settings' : 'Connect an API key'}
          </Link>
        </>
      ),
    },
  ];
  return (
    <Card padding="lg">
      <CardHeader
        title="This server"
        description={`How this installation of ${BRAND.name} is configured. The address, the owner email and card payments come from the server's environment; the AI connection is set in the app.`}
      />
      <dl className="divide-y divide-line">
        {rows.map((row) => (
          <div key={row.label} className="py-2.5">
            <div className="flex items-baseline justify-between gap-4">
              <dt className="shrink-0 text-sm text-muted">{row.label}</dt>
              <dd className="min-w-0 text-right text-sm font-medium break-all text-fg">{row.value}</dd>
            </div>
            {row.note ? <p className="mt-1 text-caption text-muted">{row.note}</p> : null}
          </div>
        ))}
      </dl>
    </Card>
  );
}

export default function SettingsSection() {
  const settings = usePlatformSettings();

  if (settings.isPending) {
    return (
      <SkeletonGroup label="Loading settings">
        <Skeleton className="h-48 w-full rounded-xl" />
        <Skeleton className="mt-4 h-72 w-full rounded-xl" />
      </SkeletonGroup>
    );
  }
  if (settings.isError) return <ErrorState error={settings.error} onRetry={() => void settings.refetch()} />;

  return (
    <div className="max-w-4xl">
      <RegistrationCard settings={settings.data} />
      <Section title="Announcements">
        <AnnouncementCard />
        <h3 className="mt-6 mb-3 text-subheading text-fg">Sent announcements</h3>
        <AnnouncementHistory />
      </Section>
      <Section title="Site" description="What visitors and members are told about your community: where to ask for help, and your legal documents.">
        <SiteSettingsCards />
      </Section>
      <Section title="Installation">
        <div className="grid gap-4">
          <ServerCard settings={settings.data} />
          <PricesCard />
        </div>
      </Section>
    </div>
  );
}
