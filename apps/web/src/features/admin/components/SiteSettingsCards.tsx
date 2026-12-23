import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ExternalLink } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BRAND, LEGAL_DOC_MAX_LENGTH, UpdateSiteSchema, type LegalDoc, type SiteSettings, type UpdateSiteInput } from '@guild/shared';
import { api, errorMessage, fieldErrors } from '@/lib/api.ts';
import { useConfig } from '@/lib/config.ts';
import { queryKeys } from '@/lib/query.ts';
import {
  Alert,
  Button,
  Card,
  CardHeader,
  ConfirmDialog,
  ErrorState,
  Field,
  Input,
  Markdown,
  SegmentedControl,
  Skeleton,
  SkeletonGroup,
  Textarea,
  formatDateTime,
  formatNumber,
  preloadMarkdown,
  useToast,
} from '@/ui';
import { adminKeys, useSiteSettings } from '../api.ts';

/** Saves part of the site settings (PUT /api/site, a core endpoint that writes the change to the audit log). */
function useSaveSite(): (patch: UpdateSiteInput) => Promise<SiteSettings> {
  const queryClient = useQueryClient();
  return async (patch) => {
    const updated = await api.put<SiteSettings>('/site', patch);
    queryClient.setQueryData(adminKeys.site, updated);
    // Public pages read the support address and which documents exist from the public configuration.
    void queryClient.invalidateQueries({ queryKey: queryKeys.config });
    void queryClient.invalidateQueries({ queryKey: adminKeys.audit });
    return updated;
  };
}

function SupportAddressCard({ site }: { site: SiteSettings }) {
  const toast = useToast();
  const save = useSaveSite();
  // The built-in address is a placeholder that reaches nobody, so it is shown as "not set" rather than as a value.
  const unset = site.supportEmail === BRAND.supportEmail;
  const saved = unset ? '' : site.supportEmail;
  const [email, setEmail] = useState(saved);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => setEmail(saved), [saved]);

  const submit = (): void => {
    const parsed = UpdateSiteSchema.safeParse({ supportEmail: email.trim() });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Enter a valid email address');
      return;
    }
    setError(null);
    setBusy(true);
    save({ supportEmail: parsed.data.supportEmail })
      .then((updated) =>
        toast.success(updated.supportEmail === BRAND.supportEmail ? 'The support address was removed' : `Members are now told to write to ${updated.supportEmail}`),
      )
      .catch((failure: unknown) => setError(fieldErrors(failure).supportEmail ?? errorMessage(failure)))
      .finally(() => setBusy(false));
  };

  return (
    <Card padding="lg">
      <CardHeader title="Support address" description="Where members are told to write when a payment fails, an account is suspended or they need help." />
      {unset ? (
        <Alert tone="warning" title="No support address is set" className="mb-4">
          Until you set one, members are told to write to {BRAND.supportEmail}, a placeholder that reaches nobody.
        </Alert>
      ) : null}
      <form
        noValidate
        className="flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <Field label="Email address" error={error} hint="An inbox your team reads. Leave it empty to remove the address." className="min-w-0 flex-1 basis-64">
          <Input type="email" autoComplete="off" autoCapitalize="none" placeholder="help@your-community.com" value={email} onChange={(event) => setEmail(event.target.value)} />
        </Field>
        <Button type="submit" loading={busy} disabled={email.trim() === saved} className="mb-0.5">
          Save address
        </Button>
      </form>
    </Card>
  );
}

const DOCS: Record<LegalDoc, { title: string; name: string; path: string; updatedAt: 'termsUpdatedAt' | 'privacyUpdatedAt' }> = {
  terms: { title: 'Terms', name: 'the Terms', path: '/terms', updatedAt: 'termsUpdatedAt' },
  privacy: { title: 'Privacy policy', name: 'the Privacy policy', path: '/privacy', updatedAt: 'privacyUpdatedAt' },
};

type EditorMode = 'write' | 'preview';

/**
 * The public page shows the document's name as the page title, so it renders every heading of the document one
 * level down ("# Refunds" is a second-level heading there). The preview does the same: it shows what visitors
 * get, and the admin page keeps its single top-level heading. Fenced code is left alone.
 */
function asPublished(markdown: string): string {
  const lines = markdown.split('\n');
  let fence: string | null = null;
  return lines
    .map((line, index) => {
      const marker = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
      if (marker) {
        if (fence === null) fence = marker.charAt(0);
        else if (marker.charAt(0) === fence) fence = null;
        return line;
      }
      if (fence !== null) return line;
      if (/^ {0,3}#{1,5}(?:\s|$)/.test(line)) return line.replace('#', '##');
      // A line underlined with "===" is a top-level heading too; underlined with "---" it is one level down.
      if (/^ {0,3}=+\s*$/.test(line) && (lines[index - 1] ?? '').trim() !== '') return line.replace(/=/g, '-');
      return line;
    })
    .join('\n');
}

function LegalDocumentCard({ doc, site, sellingPlans }: { doc: LegalDoc; site: SiteSettings; sellingPlans: boolean }) {
  const { title, name, path, updatedAt } = DOCS[doc];
  const toast = useToast();
  const save = useSaveSite();
  const saved = site[doc];
  const published = saved !== '';
  const changedAt = site[updatedAt];
  const [text, setText] = useState(saved);
  const [mode, setMode] = useState<EditorMode>('write');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [unpublishing, setUnpublishing] = useState(false);
  useEffect(() => setText(saved), [saved]);

  const publish = (): void => {
    if (text.trim() === '') {
      setError(`Write ${name} first. To take a published document down, use “Unpublish”.`);
      return;
    }
    const parsed = UpdateSiteSchema.safeParse({ [doc]: text });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'This text cannot be saved');
      return;
    }
    setError(null);
    setBusy(true);
    save({ [doc]: text })
      .then(() => toast.success(published ? `${title} updated` : `${title} published`, `Anyone can read it at ${path}.`))
      .catch((failure: unknown) => setError(fieldErrors(failure)[doc] ?? errorMessage(failure)))
      .finally(() => setBusy(false));
  };

  const unpublish = async (): Promise<void> => {
    try {
      await save({ [doc]: '' });
      setMode('write');
      toast.success(`${title} unpublished`);
    } catch (failure) {
      toast.error(`${title} was not unpublished`, errorMessage(failure));
    }
  };

  return (
    <Card padding="lg">
      <CardHeader
        title={title}
        description={published && changedAt ? `Published. Last changed ${formatDateTime(changedAt)}.` : 'Not published yet.'}
        className="flex-col sm:flex-row"
        action={
          published ? (
            <Link to={path} target="_blank" rel="noreferrer" className="touch-target inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-brand-text hover:underline">
              Open the public page <ExternalLink className="size-3.5" aria-hidden="true" />
            </Link>
          ) : undefined
        }
      />
      {!published && sellingPlans ? (
        <Alert tone="warning" className="mb-4">
          Card payments are switched on. Publish {name} before you take payments.
        </Alert>
      ) : null}

      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl<EditorMode>
          label={`${title}: write or preview`}
          size="sm"
          value={mode}
          onValueChange={setMode}
          options={[
            { value: 'write', label: 'Write' },
            { value: 'preview', label: 'Preview' },
          ]}
        />
        <p className="text-caption text-muted tabular-nums">
          {formatNumber(text.length)}/{formatNumber(LEGAL_DOC_MAX_LENGTH)}
        </p>
      </div>

      {mode === 'write' ? (
        <Field label={`${title} in Markdown`} hideLabel error={error} hint="Markdown: # for a heading, an empty line between paragraphs, - for a list item, [text](https://…) for a link. The public page shows the document’s name as its title, above your text.">
          <Textarea rows={14} value={text} onChange={(event) => setText(event.target.value)} maxLength={LEGAL_DOC_MAX_LENGTH} className="font-mono text-[0.8125rem]" spellCheck />
        </Field>
      ) : (
        <div className="max-h-[32rem] min-h-40 overflow-y-auto rounded-lg border border-line bg-canvas p-4 sm:p-5" tabIndex={0} role="group" aria-label={`Preview of ${name}`}>
          {text.trim() === '' ? <p className="text-sm text-muted">Nothing to preview yet.</p> : <Markdown>{asPublished(text)}</Markdown>}
        </div>
      )}
      {mode === 'preview' && error ? (
        <Alert tone="danger" className="mt-3">
          {error}
        </Alert>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button loading={busy} disabled={text === saved} onClick={publish}>
          {published ? 'Save changes' : `Publish ${title.toLowerCase()}`}
        </Button>
        {published ? (
          <Button variant="ghost" disabled={busy} onClick={() => setUnpublishing(true)}>
            Unpublish
          </Button>
        ) : null}
        {text !== saved ? <p className="text-caption text-muted">You have changes that are not saved.</p> : null}
      </div>

      <ConfirmDialog
        open={unpublishing}
        onClose={() => setUnpublishing(false)}
        title={`Unpublish ${name}?`}
        description={`The text is removed from ${path} and deleted from the server. Keep a copy if you want to publish it again.`}
        confirmLabel="Unpublish"
        tone="danger"
        onConfirm={unpublish}
      />
    </Card>
  );
}

/**
 * The parts of the site only the operator can write: where members ask for help, and the two legal documents.
 * The product ships no legal text of its own and does not check what is written here.
 */
export function SiteSettingsCards() {
  const site = useSiteSettings();
  const sellingPlans = useConfig().data?.features.billing === true;
  useEffect(() => {
    preloadMarkdown();
  }, []);

  if (site.isPending) {
    return (
      <SkeletonGroup label="Loading the site settings">
        <Skeleton className="h-40 w-full rounded-xl" />
        <Skeleton className="mt-4 h-80 w-full rounded-xl" />
      </SkeletonGroup>
    );
  }
  if (site.isError) return <ErrorState error={site.error} onRetry={() => void site.refetch()} size="sm" />;

  return (
    <div className="grid gap-4">
      <SupportAddressCard site={site.data} />
      <p className="text-sm text-muted">
        The Terms and the Privacy policy are yours to write or paste: {BRAND.name} comes with no legal text and does not check what you publish. Until a
        document is published, its public page says that it has not been published yet.
      </p>
      <LegalDocumentCard doc="terms" site={site.data} sellingPlans={sellingPlans} />
      <LegalDocumentCard doc="privacy" site={site.data} sellingPlans={sellingPlans} />
    </div>
  );
}
